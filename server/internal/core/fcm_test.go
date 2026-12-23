package core

import (
	"context"
	"crypto/rand"
	"crypto/rsa"
	"crypto/x509"
	"encoding/json"
	"encoding/pem"
	"errors"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/golang-jwt/jwt/v5"
)

func testServiceAccount(t *testing.T, tokenURL string) (*rsa.PrivateKey, string) {
	t.Helper()
	key, err := rsa.GenerateKey(rand.Reader, 2048)
	if err != nil {
		t.Fatal(err)
	}
	der, err := x509.MarshalPKCS8PrivateKey(key)
	if err != nil {
		t.Fatal(err)
	}
	raw, err := json.Marshal(map[string]string{
		"type":           "service_account",
		"project_id":     "tod-test",
		"private_key_id": "KEY1",
		"private_key":    string(pem.EncodeToMemory(&pem.Block{Type: "PRIVATE KEY", Bytes: der})),
		"client_email":   "push@tod-test.iam.gserviceaccount.com",
		"token_uri":      tokenURL,
	})
	if err != nil {
		t.Fatal(err)
	}
	return key, string(raw)
}

func TestNewFCMClient(t *testing.T) {
	if c, err := NewFCMClient(""); c != nil || err != nil {
		t.Fatalf("값이 비면 알림을 끈다: %v %v", c, err)
	}
	for _, bad := range []string{"not json", "{}", `{"project_id":"p","client_email":"e","token_uri":"u","private_key":"secret-value"}`} {
		_, err := NewFCMClient(bad)
		if err == nil {
			t.Fatalf("읽을 수 없는 키는 오류여야 한다: %s", bad)
		}
		if strings.Contains(err.Error(), "secret-value") {
			t.Fatalf("키 내용이 로그에 남으면 안 된다: %v", err)
		}
	}
}

func TestFCMSend(t *testing.T) {
	var key *rsa.PrivateKey
	issued := 0
	status, reply := http.StatusOK, "{}"
	var gotPath, gotAuth string
	var got struct {
		Message struct {
			FID          string            `json:"fid"`
			Notification map[string]string `json:"notification"`
			Data         map[string]string `json:"data"`
			Android      struct {
				Priority     string            `json:"priority"`
				Notification map[string]string `json:"notification"`
			} `json:"android"`
		} `json:"message"`
	}
	var srv *httptest.Server
	srv = httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Path == "/token" {
			var claims jwt.MapClaims
			token, err := jwt.ParseWithClaims(r.PostFormValue("assertion"), &claims, func(*jwt.Token) (any, error) { return &key.PublicKey, nil },
				jwt.WithValidMethods([]string{"RS256"}), jwt.WithAudience(srv.URL+"/token"), jwt.WithIssuer("push@tod-test.iam.gserviceaccount.com"))
			if err != nil || token.Header["kid"] != "KEY1" || claims["scope"] != fcmScope {
				t.Errorf("서비스 계정 토큰이 맞지 않다: %v %v", err, claims)
			}
			issued++
			_, _ = w.Write([]byte(`{"access_token":"at-1","expires_in":3600}`))
			return
		}
		gotPath, gotAuth = r.URL.Path, r.Header.Get("Authorization")
		_ = json.NewDecoder(r.Body).Decode(&got)
		w.WriteHeader(status)
		_, _ = w.Write([]byte(reply))
	}))
	defer srv.Close()

	key, account := testServiceAccount(t, srv.URL+"/token")
	c, err := NewFCMClient(account)
	if err != nil {
		t.Fatal(err)
	}
	now := time.Now()
	c.base, c.now = srv.URL, func() time.Time { return now }
	ctx := context.Background()
	note := PushNote{Title: "민지", Body: "콕 찔렀어요", Path: "/decide/1", Present: PresentBanner, Replaces: "chat-1"}

	if err := c.send(ctx, "fid-1", note); err != nil {
		t.Fatal(err)
	}
	if gotPath != "/v1/projects/tod-test/messages:send" || gotAuth != "Bearer at-1" || got.Message.FID != "fid-1" {
		t.Fatalf("주소나 인증, 받는 기기가 다르다: %s %s %s", gotPath, gotAuth, got.Message.FID)
	}
	if got.Message.Notification["title"] != "민지" || got.Message.Data["path"] != "/decide/1" || got.Message.Data["present"] != `["banner","sound","list"]` {
		t.Fatalf("알림 내용이 다르다: %+v", got.Message)
	}
	if got.Message.Android.Notification["channel_id"] != fcmChannel || got.Message.Android.Notification["tag"] != "chat-1" || got.Message.Android.Priority != "high" {
		t.Fatalf("Android 설정이 다르다: %+v", got.Message.Android)
	}

	gone := func(code string) string {
		return `{"error":{"status":"NOT_FOUND","details":[{"@type":"type.googleapis.com/google.firebase.fcm.v1.FcmError","errorCode":"` + code + `"}]}}`
	}
	for _, code := range []string{"UNREGISTERED", "SENDER_ID_MISMATCH"} {
		status, reply = http.StatusNotFound, gone(code)
		if err := c.send(ctx, "fid-1", note); !errors.Is(err, ErrDeviceGone) {
			t.Fatalf("%s면 기기를 지워야 한다: %v", code, err)
		}
	}
	status, reply = http.StatusServiceUnavailable, gone("UNAVAILABLE")
	if err := c.send(ctx, "fid-1", note); err == nil || errors.Is(err, ErrDeviceGone) {
		t.Fatalf("FCM 장애로 기기를 지우면 안 된다: %v", err)
	}
	if issued != 1 {
		t.Fatalf("끝나지 않은 액세스 토큰은 다시 쓴다: %d번 받음", issued)
	}

	status, reply = http.StatusUnauthorized, "{}"
	_ = c.send(ctx, "fid-1", note)
	status = http.StatusOK
	if err := c.send(ctx, "fid-1", note); err != nil || issued != 2 {
		t.Fatalf("토큰을 거절당하면 새로 받는다: %v, %d번 받음", err, issued)
	}
	now = now.Add(56 * time.Minute)
	// 가짜 서버는 서명한 시각이 아직 오지 않은 토큰을 받지 않아서, 다시 받으려 했는지만 본다.
	if _, _ = c.accessToken(ctx); issued != 3 {
		t.Fatalf("끝나 가는 토큰은 새로 받는다: %d번 받음", issued)
	}
}

func TestPushEnvironments(t *testing.T) {
	if got := (&App{}).PushEnvironments(); got == nil || len(got) != 0 {
		t.Fatalf("키가 없으면 빈 목록이어야 any()에 null이 들어가지 않는다: %v", got)
	}
	if got := (&App{APNS: &apnsClient{}}).PushEnvironments(); strings.Join(got, ",") != "production,sandbox" {
		t.Fatalf("got %v", got)
	}
	if got := (&App{FCM: &fcmClient{}}).PushEnvironments(); strings.Join(got, ",") != "fcm" {
		t.Fatalf("got %v", got)
	}
}
