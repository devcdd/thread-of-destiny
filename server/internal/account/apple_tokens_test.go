package account

import (
	"context"
	"crypto/ecdsa"
	"crypto/elliptic"
	"crypto/rand"
	"crypto/x509"
	"encoding/json"
	"encoding/pem"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/golang-jwt/jwt/v5"

	"thread-of-destiny/server/internal/core"
)

func testAppleTokenClient(t *testing.T, handler http.HandlerFunc) *appleTokenClient {
	t.Helper()
	key, err := ecdsa.GenerateKey(elliptic.P256(), rand.Reader)
	if err != nil {
		t.Fatal(err)
	}
	der, err := x509.MarshalPKCS8PrivateKey(key)
	if err != nil {
		t.Fatal(err)
	}
	// .env처럼 줄바꿈을 \n으로 적은 키도 읽혀야 한다.
	raw := strings.ReplaceAll(string(pem.EncodeToMemory(&pem.Block{Type: "PRIVATE KEY", Bytes: der})), "\n", `\n`)
	c, err := NewAppleTokenClient("TEAM123", "KEY456", raw)
	if err != nil || c == nil {
		t.Fatalf("client: %v", err)
	}
	server := httptest.NewServer(handler)
	t.Cleanup(server.Close)
	c.base = server.URL
	c.http = server.Client()
	return c
}

// 애플은 client_secret의 sub가 code를 발급받은 client_id와 같아야 받아 준다.
func checkClientSecret(t *testing.T, c *appleTokenClient, r *http.Request) {
	t.Helper()
	clientID := r.PostFormValue("client_id")
	var claims jwt.RegisteredClaims
	token, err := jwt.ParseWithClaims(r.PostFormValue("client_secret"), &claims, func(*jwt.Token) (any, error) { return &c.key.PublicKey, nil },
		jwt.WithValidMethods([]string{jwt.SigningMethodES256.Alg()}), jwt.WithAudience(appleIssuer), jwt.WithIssuer("TEAM123"))
	if err != nil {
		t.Errorf("client_secret: %v", err)
		return
	}
	if token.Header["kid"] != "KEY456" || claims.Subject != clientID {
		t.Errorf("kid=%v sub=%q client_id=%q", token.Header["kid"], claims.Subject, clientID)
	}
}

func unsignedIDToken(t *testing.T, sub string) string {
	t.Helper()
	signed, err := jwt.NewWithClaims(jwt.SigningMethodHS256, jwt.RegisteredClaims{Subject: sub}).SignedString([]byte("x"))
	if err != nil {
		t.Fatal(err)
	}
	return signed
}

func TestAppleExchangeCode(t *testing.T) {
	var c *appleTokenClient
	redirectURIs := []string{}
	c = testAppleTokenClient(t, func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Path != "/auth/token" || r.PostFormValue("grant_type") != "authorization_code" || r.PostFormValue("code") != "good-code" {
			w.WriteHeader(http.StatusBadRequest)
			_, _ = w.Write([]byte(`{"error":"invalid_grant"}`))
			return
		}
		checkClientSecret(t, c, r)
		redirectURIs = append(redirectURIs, r.PostForm["redirect_uri"]...)
		_ = json.NewEncoder(w).Encode(map[string]string{"refresh_token": "rt-1", "id_token": unsignedIDToken(t, "apple-user")})
	})

	refreshToken, sub, err := c.exchangeCode(context.Background(), "kr.co.cdd.threadofdestiny", "good-code", "")
	if err != nil || refreshToken != "rt-1" || sub != "apple-user" {
		t.Fatalf("got %q %q %v", refreshToken, sub, err)
	}
	if len(redirectURIs) != 0 {
		t.Fatalf("iOS 앱의 code에는 redirect_uri를 보내지 않는다: %v", redirectURIs)
	}
	const androidRedirect = "https://tod.example/api/auth/apple/android"
	if _, _, err := c.exchangeCode(context.Background(), "kr.co.cdd.threadofdestiny.web", "good-code", androidRedirect); err != nil {
		t.Fatal(err)
	}
	if len(redirectURIs) != 1 || redirectURIs[0] != androidRedirect {
		t.Fatalf("code를 받을 때 쓴 redirect_uri를 그대로 보내야 한다: %v", redirectURIs)
	}
	if _, _, err := c.exchangeCode(context.Background(), "kr.co.cdd.threadofdestiny", "used-code", ""); err == nil || !strings.Contains(err.Error(), "invalid_grant") {
		t.Fatalf("거절한 code는 애플의 오류를 담아 실패해야 한다: %v", err)
	}
}

func TestAppleRevoke(t *testing.T) {
	var c *appleTokenClient
	revoked := map[string]string{}
	c = testAppleTokenClient(t, func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Path != "/auth/revoke" || r.PostFormValue("token_type_hint") != "refresh_token" {
			w.WriteHeader(http.StatusBadRequest)
			return
		}
		checkClientSecret(t, c, r)
		revoked[r.PostFormValue("client_id")] = r.PostFormValue("token")
	})

	a := &Service{App: &core.App{}, AppleTokens: c}
	a.revokeAppleGrants(context.Background(), []appleGrant{
		{clientID: "kr.co.cdd.threadofdestiny", refreshToken: "rt-app"},
		{clientID: "kr.co.cdd.threadofdestiny.web", refreshToken: "rt-web"},
	})
	if revoked["kr.co.cdd.threadofdestiny"] != "rt-app" || revoked["kr.co.cdd.threadofdestiny.web"] != "rt-web" {
		t.Fatalf("revoked: %v", revoked)
	}
}

func TestAppleTokenClientOffWithoutKey(t *testing.T) {
	c, err := NewAppleTokenClient("TEAM123", "", "")
	if c != nil || err != nil {
		t.Fatalf("키가 없으면 꺼져야 한다: %v %v", c, err)
	}
	if _, err := NewAppleTokenClient("TEAM123", "KEY456", "not a key"); err == nil {
		t.Fatal("읽을 수 없는 키는 오류여야 한다")
	}
	// 꺼진 상태에서는 아무것도 하지 않는다.
	(&Service{App: &core.App{}}).revokeAppleGrants(context.Background(), []appleGrant{{clientID: "x", refreshToken: "y"}})
	(&Service{App: &core.App{}}).saveAppleRefreshToken(context.Background(), "sub", "x", "code", "")
}
