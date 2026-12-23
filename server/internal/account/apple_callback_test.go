package account

import (
	"net/http"
	"net/http/httptest"
	"net/url"
	"strings"
	"testing"

	"thread-of-destiny/server/internal/core"
	"thread-of-destiny/server/internal/httpx"
)

func postAppleAndroid(t *testing.T, form url.Values) *httptest.ResponseRecorder {
	t.Helper()
	a := &Service{App: &core.App{}}
	req := httptest.NewRequest(http.MethodPost, "/api/auth/apple/android", strings.NewReader(form.Encode()))
	req.Header.Set("Content-Type", "application/x-www-form-urlencoded")
	rec := httptest.NewRecorder()
	httpx.Handler(a.HandleAppleAndroidCallback).ServeHTTP(rec, req)
	return rec
}

func TestAppleAndroidCallback(t *testing.T) {
	// 값에 든 #이나 ;가 intent 주소의 뒷부분을 바꾸면 다른 앱이 열릴 수 있다.
	rec := postAppleAndroid(t, url.Values{
		"state": {"s1#Intent;package=evil;end"}, "code": {"c 1"}, "id_token": {"a.b.c"}, "user": {`{"email":"x"}`},
	})
	if rec.Code != http.StatusSeeOther {
		t.Fatalf("code = %d", rec.Code)
	}
	query, fragment, _ := strings.Cut(strings.TrimPrefix(rec.Header().Get("Location"), "intent://apple-signin?"), "#")
	if fragment != "Intent;scheme=threadofdestiny;package=kr.co.cdd.threadofdestiny;end" {
		t.Fatalf("우리 앱만 열어야 한다: %q", fragment)
	}
	got, err := url.ParseQuery(query)
	if err != nil {
		t.Fatal(err)
	}
	if got.Get("state") != "s1#Intent;package=evil;end" || got.Get("code") != "c 1" || got.Get("id_token") != "a.b.c" || got.Has("user") {
		t.Fatalf("앱이 쓰는 값만 그대로 넘겨야 한다: %v", got)
	}

	canceled := postAppleAndroid(t, url.Values{"state": {"s1"}, "error": {"user_cancelled_authorize"}}).Header().Get("Location")
	if !strings.HasPrefix(canceled, "intent://apple-signin?error=user_cancelled_authorize&state=s1#") {
		t.Fatalf("그만둔 것도 앱에 알려야 한다: %s", canceled)
	}
}
