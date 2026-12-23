package account

// 애플 로그인 계정을 지울 때는 애플이 발급한 토큰도 철회해야 한다(App Store 가이드라인 5.1.1(v)).
// 철회에는 refresh token이 필요해서, 로그인할 때 받은 authorization code를 refresh token으로 바꿔 둔다.

import (
	"context"
	"crypto/ecdsa"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"log"
	"net/http"
	"net/url"
	"strings"
	"time"

	"github.com/golang-jwt/jwt/v5"

	"thread-of-destiny/server/internal/core"
)

// 애플은 client secret의 유효 기간을 6개월까지 받는다. 요청마다 새로 만들어서 짧게 둔다.
const appleClientSecretTTL = 5 * time.Minute

type appleTokenClient struct {
	teamID string
	keyID  string
	key    *ecdsa.PrivateKey
	// 테스트가 가짜 애플 주소로 바꿔 끼운다.
	base string
	http *http.Client
	now  func() time.Time
}

// NewAppleTokenClient는 값이 하나라도 비어 있으면 nil을 돌려준다. 그때는 토큰을 받아 두지도, 철회하지도 않는다.
func NewAppleTokenClient(teamID, keyID, rawKey string) (*appleTokenClient, error) {
	if teamID == "" || keyID == "" || rawKey == "" {
		return nil, nil
	}
	key, err := core.ParseP8Key("APPLE_SIGN_IN_KEY", rawKey)
	if err != nil {
		return nil, err
	}
	return &appleTokenClient{
		teamID: teamID,
		keyID:  keyID,
		key:    key,
		base:   appleIssuer,
		http:   &http.Client{Timeout: 10 * time.Second},
		now:    time.Now,
	}, nil
}

// clientSecret의 sub는 code나 토큰을 발급받은 client_id(앱 번들 ID 또는 웹 Services ID)와 같아야 한다.
func (c *appleTokenClient) clientSecret(clientID string) (string, error) {
	now := c.now()
	t := jwt.NewWithClaims(jwt.SigningMethodES256, jwt.MapClaims{
		"iss": c.teamID,
		"iat": now.Unix(),
		"exp": now.Add(appleClientSecretTTL).Unix(),
		"aud": appleIssuer,
		"sub": clientID,
	})
	t.Header["kid"] = c.keyID
	return t.SignedString(c.key)
}

func (c *appleTokenClient) post(ctx context.Context, path, clientID string, form url.Values) ([]byte, error) {
	secret, err := c.clientSecret(clientID)
	if err != nil {
		return nil, err
	}
	form.Set("client_id", clientID)
	form.Set("client_secret", secret)
	req, err := http.NewRequestWithContext(ctx, http.MethodPost, c.base+path, strings.NewReader(form.Encode()))
	if err != nil {
		return nil, err
	}
	req.Header.Set("Content-Type", "application/x-www-form-urlencoded")
	res, err := c.http.Do(req)
	if err != nil {
		return nil, err
	}
	defer res.Body.Close()
	body, err := io.ReadAll(io.LimitReader(res.Body, 64<<10))
	if err != nil {
		return nil, err
	}
	if res.StatusCode != http.StatusOK {
		var failure struct {
			Error string `json:"error"`
		}
		_ = json.Unmarshal(body, &failure)
		return nil, fmt.Errorf("apple %s: %d %s", path, res.StatusCode, failure.Error)
	}
	return body, nil
}

// exchangeCode는 authorization code를 refresh token으로 바꾸고, 그 토큰이 누구 것인지(sub)도 돌려준다.
// redirectURI는 code를 받을 때 넘긴 값과 같아야 하고, 넘기지 않았으면 비워 둔다.
func (c *appleTokenClient) exchangeCode(ctx context.Context, clientID, code, redirectURI string) (refreshToken, sub string, err error) {
	form := url.Values{"grant_type": {"authorization_code"}, "code": {code}}
	if redirectURI != "" {
		form.Set("redirect_uri", redirectURI)
	}
	body, err := c.post(ctx, "/auth/token", clientID, form)
	if err != nil {
		return "", "", err
	}
	var tokens struct {
		RefreshToken string `json:"refresh_token"`
		IDToken      string `json:"id_token"`
	}
	if err := json.Unmarshal(body, &tokens); err != nil {
		return "", "", err
	}
	if tokens.RefreshToken == "" || tokens.IDToken == "" {
		return "", "", errors.New("apple /auth/token: 토큰이 비어 있습니다")
	}
	// 애플에 TLS로 직접 받아 온 토큰이라 서명은 다시 확인하지 않고 sub만 읽는다.
	var claims jwt.RegisteredClaims
	if _, _, err := jwt.NewParser().ParseUnverified(tokens.IDToken, &claims); err != nil {
		return "", "", err
	}
	return tokens.RefreshToken, claims.Subject, nil
}

func (c *appleTokenClient) revoke(ctx context.Context, clientID, refreshToken string) error {
	_, err := c.post(ctx, "/auth/revoke", clientID, url.Values{"token": {refreshToken}, "token_type_hint": {"refresh_token"}})
	return err
}

// saveAppleRefreshToken은 로그인을 막지 않는다. 실패하면 로그만 남기고, 다음 로그인 때 다시 받는다.
func (a *Service) saveAppleRefreshToken(ctx context.Context, sub, clientID, code, redirectURI string) {
	if a.AppleTokens == nil || code == "" {
		return
	}
	refreshToken, tokenSub, err := a.AppleTokens.exchangeCode(ctx, clientID, code, redirectURI)
	if err == nil && tokenSub != sub {
		err = errors.New("authorization code의 사용자가 id_token과 다릅니다")
	}
	if err == nil {
		_, err = a.DB.Exec(ctx, `update identities set apple_refresh_token = $3, apple_client_id = $2
			where provider = 'apple' and provider_user_id = $1`, sub, clientID, refreshToken)
	}
	if err != nil {
		log.Printf("apple refresh token: %v", err)
	}
}

type appleGrant struct {
	clientID     string
	refreshToken string
}

// revokeAppleGrants는 계정을 다 지운 뒤에 부른다. 철회에 실패해도 지운 계정은 되돌리지 않는다.
func (a *Service) revokeAppleGrants(ctx context.Context, grants []appleGrant) {
	if a.AppleTokens == nil {
		return
	}
	for _, g := range grants {
		if err := a.AppleTokens.revoke(ctx, g.clientID, g.refreshToken); err != nil {
			log.Printf("apple revoke: %v", err)
		}
	}
}
