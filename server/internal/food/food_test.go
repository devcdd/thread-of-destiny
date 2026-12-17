package food

import (
	"slices"
	"strings"
	"testing"
	"time"

	"thread-of-destiny/server/internal/core"
)

func TestCleanFoodName(t *testing.T) {
	if got, err := CleanFoodName("  한강   라면 \n"); err != nil || got != "한강 라면" {
		t.Fatalf("cleanFoodName = %q, %v", got, err)
	}
	if _, err := CleanFoodName("   "); err == nil {
		t.Fatal("빈 이름을 받아들였습니다")
	}
	if _, err := CleanFoodName(strings.Repeat("가", foodNameMaxRunes+1)); err == nil {
		t.Fatal("너무 긴 이름을 받아들였습니다")
	}
}

func TestCleanFoodMemo(t *testing.T) {
	if got, err := cleanFoodMemo(""); err != nil || got != "" {
		t.Fatalf("빈 메모는 그대로 받아야 합니다: %q, %v", got, err)
	}
	if _, err := cleanFoodMemo(strings.Repeat("가", foodMemoMaxRunes+1)); err == nil {
		t.Fatal("너무 긴 메모를 받아들였습니다")
	}
}

func TestCleanPickedPlace(t *testing.T) {
	for _, raw := range []string{"", "null", " null "} {
		if p, err := core.CleanPickedPlace([]byte(raw)); err != nil || p != nil {
			t.Fatalf("cleanPickedPlace(%q) = %v, %v; 장소 없음이어야 합니다", raw, p, err)
		}
	}
	p, err := core.CleanPickedPlace([]byte(`{"label":" 을지면옥 ","address":"서울 중구","lat":37.566712345,"lng":126.99123456}`))
	if err != nil || p.Label != "을지면옥" || p.Lat != 37.5667 || p.Lng != 126.9912 {
		t.Fatalf("cleanPickedPlace = %+v, %v", p, err)
	}
	for _, raw := range []string{`{"label":"","lat":37.5,"lng":127}`, `{"label":"어딘가","lat":91,"lng":127}`, `{"label":"어딘가","lat":"37"}`, `[]`} {
		if _, err := core.CleanPickedPlace([]byte(raw)); err == nil {
			t.Fatalf("cleanPickedPlace(%s)가 잘못된 장소를 받아들였습니다", raw)
		}
	}
}

func TestParseEatenOn(t *testing.T) {
	today := time.Date(2026, 12, 8, 0, 0, 0, 0, time.UTC)
	if got, err := parseEatenOn(nil, today); err != nil || got != nil {
		t.Fatalf("안 먹은 음식은 nil이어야 합니다: %v, %v", got, err)
	}
	for _, s := range []string{"2026-12-08", "2025-01-01"} {
		if got, err := parseEatenOn(&s, today); err != nil || got == nil || core.FormatDay(*got) != s {
			t.Fatalf("parseEatenOn(%s) = %v, %v", s, got, err)
		}
	}
	for _, s := range []string{"2026-12-09", "12월 8일"} {
		if _, err := parseEatenOn(&s, today); err == nil {
			t.Fatalf("parseEatenOn(%s)를 받아들였습니다", s)
		}
	}
}

func TestPushKindsIncludeFood(t *testing.T) {
	if !slices.Contains(core.PushKinds, core.PushFood) {
		t.Fatal("pushKinds에 food가 없습니다")
	}
}
