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
		if item.Name == "" {
			t.Errorf("%s 이름이 비어 있습니다", item.Kind)
		}
		if item.Keepsake {
			continue
		}
		if item.Price < 300 || item.Price > 500 {
			t.Errorf("%s 가격 %d가 300~500 밖입니다", item.Kind, item.Price)
		}
		if item.Price%50 != 0 {
			t.Errorf("%s 가격 %d는 50 단위여야 합니다", item.Kind, item.Price)
		}
	}
	if len(giftCatalog) != 10 {
		t.Fatalf("선물은 10종이어야 합니다: %d", len(giftCatalog))
	}
	if star, ok := findGift("star"); !ok || star.Price != 99999 || !star.Keepsake {
		t.Fatalf("작은 별 = %+v, %v", star, ok)
	}
	if pepero, ok := findGift("pepero"); !ok || pepero.Price != 300 || pepero.Keepsake {
		t.Fatalf("빼빼로 = %+v, %v", pepero, ok)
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

func TestGiftUseXP(t *testing.T) {
	for _, item := range giftCatalog {
		want := item.Price * 2
		if item.Keepsake {
			want = 0
		}
		if got := giftUseXP(item.Kind, item.Price); got != want || item.XP != want {
			t.Errorf("%s 경험치 = %d, 상점 %d, want %d", item.Kind, got, item.XP, want)
		}
	}
	if giftUseXP("diamond", 700) != 1400 {
		t.Error("상점에서 뺀 선물도 산 값의 두 배여야 합니다")
	}
}
