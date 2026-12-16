package main

import (
	"bytes"
	"image"
	"image/jpeg"
	"slices"
	"strings"
	"testing"
	"time"
)

func TestCleanFoodName(t *testing.T) {
	if got, err := cleanFoodName("  한강   라면 \n"); err != nil || got != "한강 라면" {
		t.Fatalf("cleanFoodName = %q, %v", got, err)
	}
	if _, err := cleanFoodName("   "); err == nil {
		t.Fatal("빈 이름을 받아들였습니다")
	}
	if _, err := cleanFoodName(strings.Repeat("가", foodNameMaxRunes+1)); err == nil {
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
		if p, err := cleanPickedPlace([]byte(raw)); err != nil || p != nil {
			t.Fatalf("cleanPickedPlace(%q) = %v, %v; 장소 없음이어야 합니다", raw, p, err)
		}
	}
	p, err := cleanPickedPlace([]byte(`{"label":" 을지면옥 ","address":"서울 중구","lat":37.566712345,"lng":126.99123456}`))
	if err != nil || p.Label != "을지면옥" || p.Lat != 37.5667 || p.Lng != 126.9912 {
		t.Fatalf("cleanPickedPlace = %+v, %v", p, err)
	}
	for _, raw := range []string{`{"label":"","lat":37.5,"lng":127}`, `{"label":"어딘가","lat":91,"lng":127}`, `{"label":"어딘가","lat":"37"}`, `[]`} {
		if _, err := cleanPickedPlace([]byte(raw)); err == nil {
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
		if got, err := parseEatenOn(&s, today); err != nil || got == nil || formatDay(*got) != s {
			t.Fatalf("parseEatenOn(%s) = %v, %v", s, got, err)
		}
	}
	for _, s := range []string{"2026-12-09", "12월 8일"} {
		if _, err := parseEatenOn(&s, today); err == nil {
			t.Fatalf("parseEatenOn(%s)를 받아들였습니다", s)
		}
	}
}

func TestSeedFoodNamesAreUnique(t *testing.T) {
	seen := map[string]bool{}
	for _, f := range seedFoodList {
		name, err := cleanFoodName(f.name)
		if err != nil || name != f.name {
			t.Fatalf("시드 음식 이름 %q가 규칙에 맞지 않습니다: %v", f.name, err)
		}
		key := strings.ToLower(strings.ReplaceAll(name, " ", ""))
		if seen[key] {
			t.Fatalf("시드 음식 %q가 두 번 나옵니다", f.name)
		}
		seen[key] = true
		if got, err := cleanCategories(seedFoodCategories[f.name], foodCategories); err != nil || len(got) != len(seedFoodCategories[f.name]) {
			t.Fatalf("시드 음식 %q의 카테고리가 올바르지 않습니다: %v", f.name, err)
		}
		if f.eatenDaysAgo > f.daysAgo {
			t.Fatalf("시드 음식 %q를 담기도 전에 먹었습니다", f.name)
		}
	}
}

func TestSeedFoodCategoriesNameSeedFoods(t *testing.T) {
	for name := range seedFoodCategories {
		if !slices.ContainsFunc(seedFoodList, func(f seedFood) bool { return f.name == name }) {
			t.Fatalf("seedFoodCategories의 %q가 시드 음식에 없습니다", name)
		}
	}
}

func TestPushKindsIncludeFood(t *testing.T) {
	if !slices.Contains(pushKinds, pushFood) {
		t.Fatal("pushKinds에 food가 없습니다")
	}
}

func TestFoodPhotoIsHalfSize(t *testing.T) {
	jpg := encode(t, image.NewRGBA(image.Rect(0, 0, 4000, 3000)), func(b *bytes.Buffer, m image.Image) error { return jpeg.Encode(b, m, nil) })
	got, err := processPhoto(jpg, foodPhotoSide)
	if err != nil || got.width != 800 || got.height != 600 {
		t.Fatalf("먹도감 사진 크기 %dx%d, %v", got.width, got.height, err)
	}
	thumb, _, err := image.DecodeConfig(bytes.NewReader(got.thumb))
	if err != nil || thumb.Width != 480 || thumb.Height != 360 {
		t.Fatalf("썸네일 %v %v", thumb, err)
	}
}
