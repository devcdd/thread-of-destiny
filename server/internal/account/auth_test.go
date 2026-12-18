package account

import (
	"crypto/sha256"
	"encoding/base64"
	"net/http"
	"net/http/httptest"
	"net/url"
	"strings"
	"testing"
	"time"

	"thread-of-destiny/server/internal/core"
	"thread-of-destiny/server/internal/httpx"
)

// 네이티브 카카오 로그인은 DB까지 가기 전에 토큰을 발급한 앱이 우리 앱인지부터 막는다.
func TestKakaoNativeRejectsOtherApps(t *testing.T) {
	kakao := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.Header.Get("Authorization") != "Bearer good-token" {
			w.WriteHeader(http.StatusUnauthorized)
			return
		}
		if r.URL.Path == "/v1/user/access_token_info" {
			_, _ = w.Write([]byte(`{"id": 42, "app_id": 999}`))
			return
		}
		w.WriteHeader(http.StatusNotFound)
	}))
	defer kakao.Close()

	a := &Service{App: &core.App{Cfg: core.Config{KakaoAppID: "123"}, HTTPClient: kakao.Client()}, KakaoAPIBase: kakao.URL}
	cases := []struct {
		name, body string
		want       int
	}{
		{"토큰 없음", `{}`, http.StatusBadRequest},
		{"카카오가 거절한 토큰", `{"accessToken":"bad"}`, http.StatusUnauthorized},
		{"다른 앱의 토큰", `{"accessToken":"good-token"}`, http.StatusUnauthorized},
	}
	for _, c := range cases {
		rec := httptest.NewRecorder()
		httpx.Handler(a.HandleKakaoNative).ServeHTTP(rec, httptest.NewRequest(http.MethodPost, "/api/auth/kakao/native", strings.NewReader(c.body)))
		if rec.Code != c.want {
			t.Errorf("%s: got %d, want %d (%s)", c.name, rec.Code, c.want, rec.Body.String())
		}
	}

	off := &Service{App: &core.App{Cfg: core.Config{}}}
	rec := httptest.NewRecorder()
	httpx.Handler(off.HandleKakaoNative).ServeHTTP(rec, httptest.NewRequest(http.MethodPost, "/", strings.NewReader(`{"accessToken":"x"}`)))
	if rec.Code != http.StatusServiceUnavailable {
		t.Errorf("앱 ID가 없으면 503이어야 한다: %d", rec.Code)
	}
}

func kakaoWebApp(t *testing.T) *Service {
	t.Helper()
	kauth := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.WriteHeader(http.StatusBadRequest)
	}))
	t.Cleanup(kauth.Close)
	return &Service{
		App: &core.App{
			Cfg: core.Config{
				JWTSecret:        []byte("test-secret-test-secret-test-secret"),
				KakaoRESTAPIKey:  "REST",
				KakaoRedirectURI: "https://tod.example/api/auth/kakao/callback",
				AppRedirectURLs:  []string{"https://tod.example/auth/kakao"},
				PublicOrigin:     "https://tod.example",
			},
			HTTPClient: kauth.Client(),
			Now:        time.Now,
		},
		KakaoAuthBase: kauth.URL,
	}
}

func startKakao(t *testing.T, a *Service, host string) (*http.Cookie, string) {
	t.Helper()
	q := url.Values{"redirect_to": {"https://tod.example/auth/kakao"}, "code_challenge": {strings.Repeat("c", 43)}}
	req := httptest.NewRequest(http.MethodGet, "/api/auth/kakao/start?"+q.Encode(), nil)
	req.Host = host
	rec := httptest.NewRecorder()
	httpx.Handler(a.HandleKakaoStart).ServeHTTP(rec, req)
	if rec.Code != http.StatusFound {
		t.Fatalf("start: %d %s", rec.Code, rec.Body.String())
	}
	location, _ := url.Parse(rec.Header().Get("Location"))
	var cookie *http.Cookie
	for _, c := range rec.Result().Cookies() {
		if c.Name == kakaoStateCookie {
			cookie = c
		}
	}
	return cookie, location.Query().Get("state")
}

func callbackKakao(a *Service, state string, cookie *http.Cookie) *url.URL {
	req := httptest.NewRequest(http.MethodGet, "/api/auth/kakao/callback?"+url.Values{"state": {state}, "code": {"kakao-code"}}.Encode(), nil)
	if cookie != nil {
		req.AddCookie(&http.Cookie{Name: cookie.Name, Value: cookie.Value})
	}
	rec := httptest.NewRecorder()
	httpx.Handler(a.HandleKakaoCallback).ServeHTTP(rec, req)
	location, _ := url.Parse(rec.Header().Get("Location"))
	return location
}

// 카카오 웹 로그인 state는 시작한 브라우저의 쿠키가 있어야 콜백을 지난다.
func TestKakaoStateBoundToBrowser(t *testing.T) {
	a := kakaoWebApp(t)
	cookie, state := startKakao(t, a, "tod.example")
	if cookie == nil || !cookie.HttpOnly || !cookie.Secure || cookie.SameSite != http.SameSiteLaxMode || cookie.Path != "/api/auth/kakao" {
		t.Fatalf("쿠키 속성이 다르다: %+v", cookie)
	}
	claims, err := a.ParseServerToken(state, "kakao_state")
	if err != nil || claims.StateBinding != core.S256(cookie.Value) || strings.Contains(state, cookie.Value) {
		t.Fatalf("state에는 쿠키 값이 아니라 그 해시가 들어가야 한다: %v", err)
	}

	if got := callbackKakao(a, state, nil).Query().Get("error"); got != "state_mismatch" {
		t.Fatalf("쿠키가 없으면 막아야 한다: %q", got)
	}
	other, _ := startKakao(t, a, "tod.example")
	if got := callbackKakao(a, state, other).Query().Get("error"); got != "state_mismatch" {
		t.Fatalf("다른 브라우저의 쿠키면 막아야 한다: %q", got)
	}
	// 쿠키가 맞으면 카카오 토큰 교환까지 간다. 가짜 카카오가 거절해서 kakao_failed로 돌아온다.
	if got := callbackKakao(a, state, cookie).Query().Get("error"); got != "kakao_failed" {
		t.Fatalf("맞는 쿠키면 state 검사를 지나야 한다: %q", got)
	}
}

// 콜백 주소와 호스트가 다르면 쿠키가 돌아오지 않으니 묶지 않고 예전처럼 동작한다.
func TestKakaoStateSkipsBindingOnOtherHost(t *testing.T) {
	a := kakaoWebApp(t)
	cookie, state := startKakao(t, a, "other.example")
	if cookie != nil {
		t.Fatal("다른 호스트에서는 쿠키를 심지 않는다")
	}
	if got := callbackKakao(a, state, nil).Query().Get("error"); got != "kakao_failed" {
		t.Fatalf("묶지 않은 state는 쿠키 없이 지나야 한다: %q", got)
	}
}

// 카카오 화면에서 시간을 넘겨 state가 만료되면 오류 JSON 대신 시작한 화면으로 돌려보낸다.
func TestKakaoExpiredStateGoesBack(t *testing.T) {
	a := kakaoWebApp(t)
	a.Now = func() time.Time { return time.Now().Add(-kakaoStateTTL - time.Minute) }
	cookie, state := startKakao(t, a, "tod.example")
	a.Now = time.Now
	if got := callbackKakao(a, state, cookie); got.Path != "/auth/kakao" || got.Query().Get("error") != "state_expired" {
		t.Fatalf("만료된 state는 로그인 화면으로 돌려보내야 한다: %v", got)
	}

	other := kakaoWebApp(t)
	other.Cfg.JWTSecret = []byte("other-secret-other-secret-other-secret")
	other.Now = a.Now
	_, forged := startKakao(t, other, "tod.example")
	rec := httptest.NewRecorder()
	httpx.Handler(a.HandleKakaoCallback).ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/api/auth/kakao/callback?"+url.Values{"state": {forged}}.Encode(), nil))
	if rec.Code != http.StatusBadRequest || rec.Header().Get("Location") != "" {
		t.Fatalf("서명이 다른 state는 돌려보내지 않아야 한다: %d %q", rec.Code, rec.Header().Get("Location"))
	}
}

func TestAuthCodeUsedOnce(t *testing.T) {
	a := kakaoWebApp(t)
	verifier := strings.Repeat("v", 50)
	sum := sha256.Sum256([]byte(verifier))
	challenge := base64.RawURLEncoding.EncodeToString(sum[:])
	code, err := a.SignServerToken("auth_code", "user-1", authCodeTTL, core.ServerClaims{CodeChallenge: challenge, ID: "jti-1"})
	if err != nil {
		t.Fatal(err)
	}
	if _, err := a.consumeAuthCode(code, "wrong-verifier"); err == nil {
		t.Fatal("verifier가 다르면 막아야 한다")
	}
	if sub, err := a.consumeAuthCode(code, verifier); err != nil || sub != "user-1" {
		t.Fatalf("처음에는 바꿔 줘야 한다: %q %v", sub, err)
	}
	if _, err := a.consumeAuthCode(code, verifier); err == nil {
		t.Fatal("같은 code를 두 번 쓰면 막아야 한다")
	}
	noID, _ := a.SignServerToken("auth_code", "user-1", authCodeTTL, core.ServerClaims{CodeChallenge: challenge})
	if _, err := a.consumeAuthCode(noID, verifier); err == nil {
		t.Fatal("jti가 없는 code는 막아야 한다")
	}
}
