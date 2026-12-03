package main

import (
	"testing"
	"time"
)

func TestGiftCatalog(t *testing.T) {
	seen := map[string]bool{}
	for _, item := range giftCatalog {
		if seen[item.Kind] {
			t.Fatalf("선물 종류가 겹칩니다: %s", item.Kind)
		}
		seen[item.Kind] = true
		if item.Price < 300 || item.Price > 500 {
			t.Errorf("%s 가격 %d가 300~500 밖입니다", item.Kind, item.Price)
		}
		if item.Price%50 != 0 {
			t.Errorf("%s 가격 %d는 50 단위여야 합니다", item.Kind, item.Price)
		}
		if item.Name == "" {
			t.Errorf("%s 이름이 비어 있습니다", item.Kind)
		}
	}
	if len(giftCatalog) != 8 {
		t.Fatalf("선물은 8종이어야 합니다: %d", len(giftCatalog))
	}
}

func TestFindGift(t *testing.T) {
	item, ok := findGift("macaron")
	if !ok || item.Price != 450 || item.Name != "마카롱" {
		t.Fatalf("findGift(macaron) = %+v, %v", item, ok)
	}
	if _, ok := findGift("diamond"); ok {
		t.Fatal("없는 선물을 찾았습니다")
	}
}

func TestGiftMessage(t *testing.T) {
	if got := giftMessage("도윤", "막대사탕"); got != "도윤님이 막대사탕 선물을 보냈어요" {
		t.Fatalf("giftMessage = %q", got)
	}
}

func TestPushKindsIncludeGift(t *testing.T) {
	muted, err := cleanPushKinds([]string{"gift", "poke"})
	if err != nil || len(muted) != 2 || muted[0] != "poke" || muted[1] != "gift" {
		t.Fatalf("cleanPushKinds = %v, %v", muted, err)
	}
}

func TestFeverOf(t *testing.T) {
	started := time.Date(2026, 3, 1, 0, 0, 0, 0, time.UTC)
	birthdays := []birthdayOf{{UserID: "a", Nickname: "도윤", Birthday: time.Date(1998, 7, 14, 0, 0, 0, 0, time.UTC)}}
	cases := []struct {
		day  time.Time
		want string
	}{
		{time.Date(2026, 6, 8, 0, 0, 0, 0, time.UTC), "100일"},
		{time.Date(2027, 3, 1, 0, 0, 0, 0, time.UTC), "1주년"},
		{time.Date(2026, 7, 14, 0, 0, 0, 0, time.UTC), "도윤 생일"},
		{time.Date(2026, 6, 9, 0, 0, 0, 0, time.UTC), ""},
	}
	for _, c := range cases {
		got := feverOf(started, birthdays, c.day)
		title := ""
		if got != nil {
			title = got.Title
		}
		if title != c.want {
			t.Errorf("feverOf(%s) = %q, want %q", formatDay(c.day), title, c.want)
		}
		points := entryPoints(got)
		if (c.want == "") != (points == pointsPerEntry) || (c.want != "" && points != pointsPerFeverEntry) {
			t.Errorf("entryPoints(%s) = %d", formatDay(c.day), points)
		}
	}
}

func TestCheckPointGrant(t *testing.T) {
	if _, err := checkPointGrant(0, "사유"); err == nil {
		t.Error("0개를 받았습니다")
	}
	if _, err := checkPointGrant(maxPointGrant+1, "사유"); err == nil {
		t.Error("너무 많이 줬습니다")
	}
	if reason, err := checkPointGrant(-300, " 이벤트 보상 "); err != nil || reason != "이벤트 보상" {
		t.Errorf("checkPointGrant = %q, %v", reason, err)
	}
}

func TestExchangeValue(t *testing.T) {
	for _, item := range giftCatalog {
		if got := exchangeValueOf(item.Price); got != item.Price-100 || got <= 0 {
			t.Errorf("%s 교환 값 = %d", item.Kind, got)
		}
	}
	if exchangeValueOf(50) != 0 {
		t.Error("수수료보다 싼 선물은 0이어야 합니다")
	}
}
