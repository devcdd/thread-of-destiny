package core

import (
	"bytes"
	"context"
	"crypto/rsa"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"strings"
	"sync"
	"time"

	"github.com/golang-jwt/jwt/v5"
)

const (
	// device_tokens.environment에 적는 값. APNs 토큰(production, sandbox)과 달리 Firebase 설치 ID로 보낸다.
	fcmEnvironment = "fcm"
	fcmBase        = "https://fcm.googleapis.com"
	fcmScope       = "https://www.googleapis.com/auth/firebase.messaging"
	// 앱이 만드는 알림 채널. apps/android의 strings.xml channel_id와 같아야 한다.
	fcmChannel = "news"
	// 구글이 준 토큰은 한 시간 동안 쓸 수 있다. 보내는 도중에 끝나지 않게 이만큼 먼저 새로 받는다.
	fcmTokenMargin = 5 * time.Minute
)

// fcmClient는 서비스 계정 키로 받은 토큰을 붙여 Firebase Cloud Messaging(HTTP v1)에 알림을 보낸다.
type fcmClient struct {
	projectID string
	email     string
	keyID     string
	tokenURL  string
	key       *rsa.PrivateKey
	http      *http.Client
	// 테스트가 가짜 FCM 주소로 바꿔 끼운다.
	base string
	now  func() time.Time

	mu        sync.Mutex
	token     string
	expiresAt time.Time
}

// NewFCMClient는 Firebase 콘솔에서 받은 서비스 계정 키(JSON)를 읽는다. 비어 있으면 nil을 돌려주고, 그때는 Android로 알림을 보내지 않는다.
func NewFCMClient(serviceAccount string) (*fcmClient, error) {
	if serviceAccount == "" {
		return nil, nil
	}
	var account struct {
		ProjectID    string `json:"project_id"`
		ClientEmail  string `json:"client_email"`
		PrivateKeyID string `json:"private_key_id"`
		PrivateKey   string `json:"private_key"`
		TokenURI     string `json:"token_uri"`
	}
	// 오류에 키 내용이 섞여 로그에 남지 않게, JSON 오류는 그대로 내보내지 않는다.
	if err := json.Unmarshal([]byte(serviceAccount), &account); err != nil {
		return nil, errors.New("FCM_SERVICE_ACCOUNT를 JSON으로 읽지 못했습니다")
	}
	if account.ProjectID == "" || account.ClientEmail == "" || account.TokenURI == "" {
		return nil, errors.New("FCM_SERVICE_ACCOUNT에 project_id, client_email, token_uri가 있어야 합니다")
	}
	key, err := jwt.ParseRSAPrivateKeyFromPEM([]byte(account.PrivateKey))
	if err != nil {
		return nil, fmt.Errorf("FCM_SERVICE_ACCOUNT의 private_key: %w", err)
	}
	return &fcmClient{
		projectID: account.ProjectID,
		email:     account.ClientEmail,
		keyID:     account.PrivateKeyID,
		tokenURL:  account.TokenURI,
		key:       key,
		http:      &http.Client{Timeout: 10 * time.Second},
		base:      fcmBase,
		now:       time.Now,
	}, nil
}

// accessToken은 서명한 JWT를 구글 액세스 토큰으로 바꾸고, 끝나기 전까지 다시 쓴다.
func (c *fcmClient) accessToken(ctx context.Context) (string, error) {
	c.mu.Lock()
	defer c.mu.Unlock()
	now := c.now()
	if c.token != "" && now.Before(c.expiresAt.Add(-fcmTokenMargin)) {
		return c.token, nil
	}
	t := jwt.NewWithClaims(jwt.SigningMethodRS256, jwt.MapClaims{
		"iss":   c.email,
		"scope": fcmScope,
		"aud":   c.tokenURL,
		"iat":   now.Unix(),
		"exp":   now.Add(time.Hour).Unix(),
	})
	t.Header["kid"] = c.keyID
	assertion, err := t.SignedString(c.key)
	if err != nil {
		return "", err
	}
	form := url.Values{"grant_type": {"urn:ietf:params:oauth:grant-type:jwt-bearer"}, "assertion": {assertion}}
	req, err := http.NewRequestWithContext(ctx, http.MethodPost, c.tokenURL, strings.NewReader(form.Encode()))
	if err != nil {
		return "", err
	}
	req.Header.Set("Content-Type", "application/x-www-form-urlencoded")
	res, err := c.http.Do(req)
	if err != nil {
		return "", err
	}
	defer res.Body.Close()
	var body struct {
		AccessToken string `json:"access_token"`
		ExpiresIn   int    `json:"expires_in"`
		Error       string `json:"error"`
	}
	_ = json.NewDecoder(io.LimitReader(res.Body, 64<<10)).Decode(&body)
	if res.StatusCode != http.StatusOK || body.AccessToken == "" {
		return "", fmt.Errorf("FCM 토큰 %d %s", res.StatusCode, body.Error)
	}
	c.token, c.expiresAt = body.AccessToken, now.Add(time.Duration(body.ExpiresIn)*time.Second)
	return c.token, nil
}

func (c *fcmClient) forgetToken() {
	c.mu.Lock()
	defer c.mu.Unlock()
	c.token = ""
}

// send는 기기 하나에 알림을 보낸다. 앱을 지웠거나 다른 Firebase 프로젝트의 기기면 ErrDeviceGone을 돌려준다.
func (c *fcmClient) send(ctx context.Context, installationID string, note PushNote) error {
	token, err := c.accessToken(ctx)
	if err != nil {
		return err
	}
	req, err := http.NewRequestWithContext(ctx, http.MethodPost, c.base+"/v1/projects/"+url.PathEscape(c.projectID)+"/messages:send", bytes.NewReader(note.fcmMessage(installationID)))
	if err != nil {
		return err
	}
	req.Header.Set("Authorization", "Bearer "+token)
	req.Header.Set("Content-Type", "application/json")
	res, err := c.http.Do(req)
	if err != nil {
		return err
	}
	defer res.Body.Close()
	if res.StatusCode == http.StatusOK {
		return nil
	}
	if res.StatusCode == http.StatusUnauthorized {
		c.forgetToken()
	}
	var body struct {
		Error struct {
			Status  string `json:"status"`
			Details []struct {
				ErrorCode string `json:"errorCode"`
			} `json:"details"`
		} `json:"error"`
	}
	_ = json.NewDecoder(io.LimitReader(res.Body, 64<<10)).Decode(&body)
	for _, detail := range body.Error.Details {
		if detail.ErrorCode == "UNREGISTERED" || detail.ErrorCode == "SENDER_ID_MISMATCH" {
			return ErrDeviceGone
		}
	}
	return fmt.Errorf("FCM %d %s", res.StatusCode, body.Error.Status)
}

// fcmMessage의 data는 글자만 담을 수 있어서 present를 JSON 배열 글자로 넣는다. 앱(PushNotifications.kt)이 path와 present를 읽는다.
func (n PushNote) fcmMessage(installationID string) []byte {
	data := map[string]string{"path": n.Path}
	if len(n.Present) > 0 {
		present, _ := json.Marshal(n.Present)
		data["present"] = string(present)
	}
	notification := map[string]string{"channel_id": fcmChannel}
	if n.Replaces != "" {
		notification["tag"] = n.Replaces
	}
	body, _ := json.Marshal(map[string]any{
		"message": map[string]any{
			"fid":          installationID,
			"notification": n.alert(),
			"data":         data,
			"android": map[string]any{
				"priority":     "high",
				"notification": notification,
			},
		},
	})
	return body
}
