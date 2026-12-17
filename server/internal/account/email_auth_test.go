package account

import (
	"strings"
	"testing"
)

func TestHashPassword(t *testing.T) {
	hash, err := HashPassword("#thread-test")
	if err != nil {
		t.Fatal(err)
	}
	if strings.Contains(hash, "#thread-test") || !strings.HasPrefix(hash, "pbkdf2-sha256$600000$") {
		t.Fatalf("원문 없이 알고리즘과 반복 수를 앞에 둬야 한다: %s", hash)
	}
	if !verifyPassword("#thread-test", hash) {
		t.Fatal("맞는 비밀번호를 받아들여야 한다")
	}
	if verifyPassword("#thread-tesT", hash) {
		t.Fatal("다른 비밀번호는 거절해야 한다")
	}
	other, _ := HashPassword("#thread-test")
	if other == hash {
		t.Fatal("같은 비밀번호도 소금이 달라 해시가 달라야 한다")
	}
}

func TestVerifyPasswordRejectsBrokenHash(t *testing.T) {
	for _, stored := range []string{"", "plain", "bcrypt$1$a$b", "pbkdf2-sha256$x$a$b", "pbkdf2-sha256$0$YQ$YQ", "pbkdf2-sha256$1$!!$YQ"} {
		if verifyPassword("anything", stored) {
			t.Errorf("깨진 해시 %q는 거절해야 한다", stored)
		}
	}
}

func TestEmailRules(t *testing.T) {
	if got := NormalizeEmail("  Thread01@Destiny.COM "); got != "thread01@destiny.com" {
		t.Fatalf("앞뒤 공백을 지우고 소문자로 맞춰야 한다: %q", got)
	}
	for email, want := range map[string]bool{
		"thread01@destiny.com":  true,
		"thread01@destiny":      false,
		"@destiny.com":          false,
		"thread 01@destiny.com": false,
		"thread01":              false,
	} {
		if got := ValidEmail(email); got != want {
			t.Errorf("validEmail(%q) = %v, want %v", email, got, want)
		}
	}
}
