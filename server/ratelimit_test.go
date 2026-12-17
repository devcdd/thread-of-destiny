package main

import (
	"net/http"
	"net/http/httptest"
	"testing"
	"time"
)

func TestRateLimiter(t *testing.T) {
	l := newRateLimiter(2, time.Minute)
	start := time.Date(2026, 12, 1, 12, 0, 0, 0, kst)
	for i := range 2 {
		if _, ok := l.allow("me", start.Add(time.Duration(i)*time.Second)); !ok {
			t.Fatalf("%d번째는 허락해야 한다", i+1)
		}
	}
	wait, ok := l.allow("me", start.Add(2*time.Second))
	if ok || wait != 58*time.Second {
		t.Fatalf("세 번째는 막고 첫 요청이 빠질 때까지 기다리게 한다: %v %v", wait, ok)
	}
	if _, ok := l.allow("partner", start.Add(2*time.Second)); !ok {
		t.Fatal("다른 사람은 따로 센다")
	}
	if _, ok := l.allow("me", start.Add(time.Minute+time.Second)); !ok {
		t.Fatal("창이 지나면 다시 허락한다")
	}
	var off *rateLimiter
	if _, ok := off.allow("me", start); !ok {
		t.Fatal("제한기가 없으면 막지 않는다")
	}
}

func TestTooManyRequests(t *testing.T) {
	rec := httptest.NewRecorder()
	respondError(rec, httptest.NewRequest(http.MethodGet, "/", nil), tooManyRequests(1500*time.Millisecond, "잠시 뒤에"))
	if rec.Code != http.StatusTooManyRequests || rec.Header().Get("Retry-After") != "2" {
		t.Fatalf("%d %q", rec.Code, rec.Header().Get("Retry-After"))
	}
}
