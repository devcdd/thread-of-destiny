package server

import (
	"bytes"
	"context"
	"errors"
	"log"
	"net"
	"net/http"
	"net/http/httptest"
	"net/url"
	"os"
	"strings"
	"testing"
	"time"

	"thread-of-destiny/server/internal/core"
	"thread-of-destiny/server/internal/httpx"
)

func TestRedactPath(t *testing.T) {
	cases := map[string]string{
		"/api/photos/0b8f7c1e-1111-2222-3333-444455556666.jpg": "/api/photos/…",
		"/api/feed/secret-token.ics":                           "/api/feed/…",
		"/api/ics/abc.def":                                     "/api/ics/…",
		"/api/days/2026-12-01":                                 "/api/days/2026-12-01",
	}
	for in, want := range cases {
		if got := httpx.RedactPath(in); got != want {
			t.Errorf("redactPath(%q) = %q, want %q", in, got, want)
		}
	}
}

func TestInternalErrorHidesDetail(t *testing.T) {
	var logs bytes.Buffer
	log.SetOutput(&logs)
	defer log.SetOutput(os.Stderr)

	rec := httptest.NewRecorder()
	httpx.RespondError(rec, httptest.NewRequest(http.MethodGet, "/api/me", nil), errors.New(`relation "users" does not exist`))
	if rec.Code != http.StatusInternalServerError || strings.Contains(rec.Body.String(), "relation") || !strings.Contains(rec.Body.String(), httpx.InternalErrorMessage) {
		t.Fatalf("화면에는 고정 문구만 가야 한다: %d %s", rec.Code, rec.Body.String())
	}
	if !strings.Contains(logs.String(), `relation "users" does not exist`) {
		t.Fatalf("원문은 로그에 남아야 한다: %s", logs.String())
	}

	rec = httptest.NewRecorder()
	httpx.RespondError(rec, httptest.NewRequest(http.MethodGet, "/", nil), httpx.Error(http.StatusForbidden, "내 글이 아닙니다"))
	if rec.Code != http.StatusForbidden || !strings.Contains(rec.Body.String(), "내 글이 아닙니다") {
		t.Fatalf("상태가 정해진 오류는 문구를 그대로 보여 준다: %d %s", rec.Code, rec.Body.String())
	}
}

func TestLogMiddlewareRecordsStatus(t *testing.T) {
	var logs bytes.Buffer
	log.SetOutput(&logs)
	defer log.SetOutput(os.Stderr)

	h := httpx.LogMiddleware(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		httpx.WriteError(w, http.StatusTeapot, "x")
	}))
	h.ServeHTTP(httptest.NewRecorder(), httptest.NewRequest(http.MethodGet, "/api/photos/secret.jpg", nil))
	if line := logs.String(); !strings.Contains(line, " 418 ") || strings.Contains(line, "secret") {
		t.Fatalf("상태 코드를 남기고 비밀 경로는 가려야 한다: %s", line)
	}
}

func TestLoadConfigRefusesDevLoginOnHTTPS(t *testing.T) {
	t.Setenv("DEV_LOGIN", "true")
	t.Setenv("JWT_SECRET", "")
	t.Setenv("PUBLIC_ORIGIN", "https://tod.example")
	if _, err := core.LoadConfig(); err == nil {
		t.Fatal("https 공개 주소에서는 개발용 로그인을 켤 수 없어야 한다")
	}
	t.Setenv("PUBLIC_ORIGIN", "http://localhost:5173")
	if _, err := core.LoadConfig(); err != nil {
		t.Fatalf("로컬에서는 켤 수 있어야 한다: %v", err)
	}
}

func TestLoadConfigWarnsShortSecret(t *testing.T) {
	var logs bytes.Buffer
	log.SetOutput(&logs)
	defer log.SetOutput(os.Stderr)
	t.Setenv("DEV_LOGIN", "false")
	t.Setenv("PUBLIC_ORIGIN", "")
	t.Setenv("JWT_SECRET", "short")
	if _, err := core.LoadConfig(); err != nil {
		t.Fatalf("짧아도 켜지기는 해야 한다: %v", err)
	}
	if !strings.Contains(logs.String(), "JWT_SECRET") {
		t.Fatal("짧은 키는 경고를 남겨야 한다")
	}
}

func TestRunServesUntilCanceled(t *testing.T) {
	a := newDBApp(t)
	var schema string
	if err := a.DB.QueryRow(context.Background(), `select current_schema()`).Scan(&schema); err != nil {
		t.Fatal(err)
	}
	dsn, err := url.Parse(os.Getenv("TEST_DATABASE_URL"))
	if err != nil {
		t.Fatal(err)
	}
	q := dsn.Query()
	q.Set("search_path", schema)
	dsn.RawQuery = q.Encode()
	listener, err := net.Listen("tcp", "127.0.0.1:0")
	if err != nil {
		t.Fatal(err)
	}
	addr := listener.Addr().String()
	listener.Close()
	for key, value := range map[string]string{
		"DATABASE_URL": dsn.String(), "ADDR": addr, "PHOTO_DIR": t.TempDir(), "DEV_LOGIN": "false", "PUBLIC_ORIGIN": "",
		"JWT_SECRET": "test-secret-test-secret-test-secret", "APNS_KEY": "", "APPLE_SIGN_IN_KEY": "", "HOLIDAY_API_KEY": "", "KAKAO_REST_API_KEY": "",
	} {
		t.Setenv(key, value)
	}

	ctx, cancel := context.WithCancel(context.Background())
	defer cancel()
	stopped := make(chan error, 1)
	go func() { stopped <- Run(ctx, nil, strings.NewReader("")) }()

	deadline := time.Now().Add(10 * time.Second)
	for {
		res, err := http.Get("http://" + addr + "/api/health")
		if err == nil {
			res.Body.Close()
			if res.StatusCode != http.StatusOK {
				t.Fatalf("health: %d", res.StatusCode)
			}
			break
		}
		select {
		case err := <-stopped:
			t.Fatalf("서버가 켜지지 못했습니다: %v", err)
		default:
		}
		if time.Now().After(deadline) {
			t.Fatalf("서버가 켜지지 않았습니다: %v", err)
		}
		time.Sleep(20 * time.Millisecond)
	}

	cancel()
	select {
	case err := <-stopped:
		if err != nil {
			t.Fatalf("끄는 신호를 받으면 오류 없이 끝나야 합니다: %v", err)
		}
	case <-time.After(shutdownTimeout):
		t.Fatal("끄는 신호를 받고도 끝나지 않았습니다")
	}
	if _, err := http.Get("http://" + addr + "/api/health"); err == nil {
		t.Fatal("끈 뒤에는 요청을 받지 않아야 합니다")
	}
}

func TestTooManyRequests(t *testing.T) {
	rec := httptest.NewRecorder()
	httpx.RespondError(rec, httptest.NewRequest(http.MethodGet, "/", nil), httpx.TooManyRequests(1500*time.Millisecond, "잠시 뒤에"))
	if rec.Code != http.StatusTooManyRequests || rec.Header().Get("Retry-After") != "2" {
		t.Fatalf("%d %q", rec.Code, rec.Header().Get("Retry-After"))
	}
}
