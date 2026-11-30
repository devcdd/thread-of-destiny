package main

import (
	"strings"
	"testing"
	"time"
)

func TestNewInviteCode(t *testing.T) {
	seen := map[string]bool{}
	for i := 0; i < 200; i++ {
		code, err := newInviteCode()
		if err != nil {
			t.Fatal(err)
		}
		if len(code) != 10 || strings.Trim(code, inviteAlphabet) != "" {
			t.Fatalf("이상한 코드 %q", code)
		}
		if seen[code] {
			t.Fatalf("코드가 겹쳤다 %q", code)
		}
		seen[code] = true
	}
	if normalizeInviteCode(" ab3x ") != "AB3X" {
		t.Fatal("받은 코드는 대문자로 맞춰야 한다")
	}
}

func TestInviteStatusOf(t *testing.T) {
	now := time.Date(2026, 11, 30, 12, 0, 0, 0, kst)
	if got := inviteStatusOf(now.Add(time.Minute), nil, now); got != inviteValid {
		t.Fatalf("got %s", got)
	}
	if got := inviteStatusOf(now, nil, now); got != inviteExpired {
		t.Fatalf("만료 시각이 되면 만료다: %s", got)
	}
	used := now.Add(-time.Minute)
	if got := inviteStatusOf(now.Add(time.Hour), &used, now); got != inviteUsed {
		t.Fatalf("got %s", got)
	}
}
