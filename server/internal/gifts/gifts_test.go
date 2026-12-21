package gifts

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strings"
	"testing"
	"time"

	"thread-of-destiny/server/internal/core"
	"thread-of-destiny/server/internal/httpx"
)

func TestGiftCatalog(t *testing.T) {
	seen := map[string]bool{}
	closed := map[string]bool{}
	group := ""
	for _, item := range giftCatalog {
		if seen[item.Kind] {
			t.Fatalf("선물 종류가 겹칩니다: %s", item.Kind)
		}
		seen[item.Kind] = true
		if item.Name == "" || item.Group == "" {
			t.Errorf("%s 이름이나 갈래가 비어 있습니다", item.Kind)
		}
		if item.Price < 300 {
			t.Errorf("%s 가격 %d가 300보다 쌉니다", item.Kind, item.Price)
		}
		// 화면은 목록 순서대로 갈래를 끊어 그려서, 같은 갈래가 떨어져 있으면 제목이 두 번 나온다.
		if item.Group != group {
			if closed[item.Group] {
				t.Errorf("%s의 갈래 %q가 목록에서 떨어져 있습니다", item.Kind, item.Group)
			}
			closed[group] = true
			group = item.Group
		}
		for _, file := range []string{item.Kind + ".svg", item.Kind + "-sm.svg", "still/" + item.Kind + ".svg"} {
			if _, err := os.Stat(filepath.Join("..", "..", "..", "apps", "web", "src", "assets", "gifts", file)); err != nil {
				t.Errorf("%s 그림 파일이 없습니다: %s", item.Kind, file)
			}
		}
	}
	if len(giftCatalog) != 39 {
		t.Fatalf("선물은 39종이어야 합니다: %d", len(giftCatalog))
	}
	if star, ok := findGift("star"); !ok || star.Price != 99999 || !star.Keepsake {
		t.Fatalf("작은 별 = %+v, %v", star, ok)
	}
	if moon, ok := findGift("moon"); !ok || moon.Price != 20000 || moon.Keepsake {
		t.Fatalf("초승달 = %+v, %v", moon, ok)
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
	muted, err := core.CleanPushKinds([]string{"gift", "poke"})
	if err != nil || len(muted) != 2 || muted[0] != "poke" || muted[1] != "gift" {
		t.Fatalf("cleanPushKinds = %v, %v", muted, err)
	}
}

func TestFeverOf(t *testing.T) {
	started := time.Date(2026, 3, 1, 0, 0, 0, 0, time.UTC)
	birthdays := []core.BirthdayOf{{UserID: "a", Nickname: "도윤", Birthday: time.Date(1998, 7, 14, 0, 0, 0, 0, time.UTC)}}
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
		got := core.FeverOf(started, birthdays, c.day)
		title := ""
		if got != nil {
			title = got.Title
		}
		if title != c.want {
			t.Errorf("feverOf(%s) = %q, want %q", core.FormatDay(c.day), title, c.want)
		}
		points := core.EntryPoints(got)
		if (c.want == "") != (points == core.PointsPerEntry) || (c.want != "" && points != core.PointsPerFeverEntry) {
			t.Errorf("entryPoints(%s) = %d", core.FormatDay(c.day), points)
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

func TestGiftNotePointsAtGift(t *testing.T) {
	a := newDBApp(t)
	me, partner := newTestCouple(t, a)
	ctx := context.Background()
	if _, err := a.DB.Exec(ctx, `insert into point_grants (user_id, amount, reason) values ($1, 1000, 'admin')`, me.ID); err != nil {
		t.Fatal(err)
	}

	r := httptest.NewRequest(http.MethodPost, "/api/gifts", strings.NewReader(`{"kind":"candy"}`))
	r = r.WithContext(context.WithValue(r.Context(), core.CtxKey{}, me))
	rec := httptest.NewRecorder()
	httpx.Handler(a.HandleSendGift).ServeHTTP(rec, r)
	var sent struct {
		Gift struct {
			ID string `json:"id"`
		} `json:"gift"`
	}
	if err := json.Unmarshal(rec.Body.Bytes(), &sent); err != nil || rec.Code != http.StatusOK || sent.Gift.ID == "" {
		t.Fatalf("선물 보내기: %d %s", rec.Code, rec.Body)
	}
	a.Notifying.Wait()

	var path string
	if err := a.DB.QueryRow(ctx, `select path from inbox_items where user_id = $1 and kind = $2`, partner.ID, core.PushGift).Scan(&path); err != nil {
		t.Fatal(err)
	}
	if path != "/gifts/box?item="+sent.Gift.ID {
		t.Fatalf("선물 알림이 내 선물함의 그 선물을 가리켜야 한다: %s", path)
	}
}
