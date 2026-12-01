package main

import (
	"bytes"
	"errors"
	"log"
	"net/http"
	"net/http/httptest"
	"os"
	"strings"
	"testing"
)

func TestRedactPath(t *testing.T) {
	cases := map[string]string{
		"/api/photos/0b8f7c1e-1111-2222-3333-444455556666.jpg": "/api/photos/…",
		"/api/feed/secret-token.ics":                           "/api/feed/…",
		"/api/ics/abc.def":                                     "/api/ics/…",
		"/api/days/2026-12-01":                                 "/api/days/2026-12-01",
	}
	for in, want := range cases {
		if got := redactPath(in); got != want {
			t.Errorf("redactPath(%q) = %q, want %q", in, got, want)
		}
	}
}

func TestInternalErrorHidesDetail(t *testing.T) {
	var logs bytes.Buffer
	log.SetOutput(&logs)
	defer log.SetOutput(os.Stderr)

	a := &app{}
	rec := httptest.NewRecorder()
	a.internalError(rec, httptest.NewRequest(http.MethodGet, "/api/me", nil), errors.New(`relation "users" does not exist`))
	if rec.Code != http.StatusInternalServerError || strings.Contains(rec.Body.String(), "relation") || !strings.Contains(rec.Body.String(), internalErrorMessage) {
		t.Fatalf("화면에는 고정 문구만 가야 한다: %d %s", rec.Code, rec.Body.String())
	}
	if !strings.Contains(logs.String(), `relation "users" does not exist`) {
		t.Fatalf("원문은 로그에 남아야 한다: %s", logs.String())
	}

	rec = httptest.NewRecorder()
	a.statusError(rec, httptest.NewRequest(http.MethodGet, "/", nil), http.StatusForbidden, errors.New("내 글이 아닙니다"))
	if rec.Code != http.StatusForbidden || !strings.Contains(rec.Body.String(), "내 글이 아닙니다") {
		t.Fatalf("4xx는 문구를 그대로 보여 준다: %d %s", rec.Code, rec.Body.String())
	}
}

func TestLogMiddlewareRecordsStatus(t *testing.T) {
	var logs bytes.Buffer
	log.SetOutput(&logs)
	defer log.SetOutput(os.Stderr)

	h := logMiddleware(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		writeError(w, http.StatusTeapot, "x")
	}))
	h.ServeHTTP(httptest.NewRecorder(), httptest.NewRequest(http.MethodGet, "/api/photos/secret.jpg", nil))
	if line := logs.String(); !strings.Contains(line, " 418 ") || strings.Contains(line, "secret") {
		t.Fatalf("상태 코드를 남기고 비밀 경로는 가려야 한다: %s", line)
	}
}
