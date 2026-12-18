package account

import (
	"context"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"thread-of-destiny/server/internal/httpx"
)

func TestDevSignInKeepsTierSetByAdmin(t *testing.T) {
	a := newDBApp(t)
	a.Cfg.DevLogin = true
	ctx := context.Background()
	if _, err := a.DB.Exec(ctx, `insert into users (nickname, dev_key, premium_tier, premium_since) values ('여자', 'female', 'super', now())`); err != nil {
		t.Fatal(err)
	}
	rec := httptest.NewRecorder()
	httpx.Handler(a.HandleDevSignIn).ServeHTTP(rec, httptest.NewRequest(http.MethodPost, "/api/auth/dev", strings.NewReader(`{"key":"female"}`)))
	if rec.Code != http.StatusOK {
		t.Fatalf("로그인 %d %s", rec.Code, rec.Body)
	}
	var tier *string
	if err := a.DB.QueryRow(ctx, `select premium_tier from users where dev_key = 'female'`).Scan(&tier); err != nil {
		t.Fatal(err)
	}
	if tier == nil || *tier != "super" {
		t.Fatalf("어드민이 준 등급을 개발 로그인이 덮어쓰면 안 된다: %v", tier)
	}
}
