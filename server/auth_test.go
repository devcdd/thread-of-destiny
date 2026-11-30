package main

import (
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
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

	a := &app{cfg: config{KakaoAppID: "123"}, httpClient: kakao.Client(), kakaoAPIBase: kakao.URL}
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
		a.handleKakaoNative(rec, httptest.NewRequest(http.MethodPost, "/api/auth/kakao/native", strings.NewReader(c.body)))
		if rec.Code != c.want {
			t.Errorf("%s: got %d, want %d (%s)", c.name, rec.Code, c.want, rec.Body.String())
		}
	}

	off := &app{cfg: config{}}
	rec := httptest.NewRecorder()
	off.handleKakaoNative(rec, httptest.NewRequest(http.MethodPost, "/", strings.NewReader(`{"accessToken":"x"}`)))
	if rec.Code != http.StatusServiceUnavailable {
		t.Errorf("앱 ID가 없으면 503이어야 한다: %d", rec.Code)
	}
}
