package seed

import (
	"context"
	"testing"
)

func TestSeedStartsMaleAsSuperPremium(t *testing.T) {
	a := newSeededApp(t)
	ctx := context.Background()
	levelOf := func(key string) string {
		var level string
		if err := a.DB.QueryRow(ctx, `select premium_level from users where dev_key = $1`, key).Scan(&level); err != nil {
			t.Fatal(err)
		}
		return level
	}
	if level := levelOf("male"); level != "super" {
		t.Fatalf("도윤은 슈퍼 프리미엄으로 시작해야 한다: %v", level)
	}
	if level := levelOf("female"); level != "general" {
		t.Fatalf("서연은 일반 등급으로 시작해야 한다: %v", level)
	}
}
