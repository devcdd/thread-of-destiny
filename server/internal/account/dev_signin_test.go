package account

import (
	"context"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"thread-of-destiny/server/internal/httpx"
)

func TestDevSignInKeepsLevelSetByAdmin(t *testing.T) {
	a := newDBApp(t)
	a.Cfg.DevLogin = true
	ctx := context.Background()
	if _, err := a.DB.Exec(ctx, `insert into users (nickname, dev_key, premium_level, premium_since) values ('여자', 'female', 'super', now())`); err != nil {
		t.Fatal(err)
	}
	rec := httptest.NewRecorder()
	httpx.Handler(a.HandleDevSignIn).ServeHTTP(rec, httptest.NewRequest(http.MethodPost, "/api/auth/dev", strings.NewReader(`{"key":"female"}`)))
	if rec.Code != http.StatusOK {
		t.Fatalf("로그인 %d %s", rec.Code, rec.Body)
	}
	var level string
	if err := a.DB.QueryRow(ctx, `select premium_level from users where dev_key = 'female'`).Scan(&level); err != nil {
		t.Fatal(err)
	}
	if level != "super" {
		t.Fatalf("어드민이 준 등급을 개발 로그인이 덮어쓰면 안 된다: %v", level)
	}
}
