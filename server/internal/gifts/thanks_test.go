package gifts

import (
	"context"
	"encoding/json"
	"net/http"
	"strings"
	"testing"

	"thread-of-destiny/server/internal/core"
)

func TestThanksMessage(t *testing.T) {
	for _, c := range []struct {
		first string
		count int
		want  string
	}{
		{"하트 초콜릿", 1, "서연님이 하트 초콜릿을 받고 고맙다고 했어요"},
		{"쿠키", 1, "서연님이 쿠키를 받고 고맙다고 했어요"},
		{"하트 초콜릿", 3, "서연님이 하트 초콜릿 외 2개를 받고 고맙다고 했어요"},
		{"", 1, "서연님이 연인 키우기 선물을 받고 고맙다고 했어요"},
		{"", 3, "서연님이 연인 키우기 선물 3개를 받고 고맙다고 했어요"},
	} {
		if got := thanksMessage("서연", c.first, c.count); got != c.want {
			t.Errorf("thanksMessage(%q, %d) = %q, want %q", c.first, c.count, got, c.want)
		}
	}
}

type listedGift struct {
	ID        string  `json:"id"`
	Note      string  `json:"note"`
	FromMe    bool    `json:"fromMe"`
	SeenAt    *string `json:"seenAt"`
	ThankedAt *string `json:"thankedAt"`
}

func listGifts(t *testing.T, a *Service, u core.User) []listedGift {
	t.Helper()
	rec := call(a.HandleListGifts, u, http.MethodGet, "", "")
	var body struct {
		Gifts []listedGift `json:"gifts"`
	}
	if err := json.Unmarshal(rec.Body.Bytes(), &body); err != nil || rec.Code != http.StatusOK {
		t.Fatalf("선물 목록: %d %s", rec.Code, rec.Body)
	}
	return body.Gifts
}

func TestGiftKeepsNote(t *testing.T) {
	a := newDBApp(t)
	me, partner := newTestCouple(t, a)
	if _, err := a.DB.Exec(context.Background(), `insert into point_grants (user_id, amount, reason) values ($1, 1000, 'admin')`, me.ID); err != nil {
		t.Fatal(err)
	}
	if rec := call(a.HandleSendGift, me, http.MethodPost, "", `{"kind":"candy","note":"`+strings.Repeat("가", giftNoteMaxRunes+1)+`"}`); rec.Code != http.StatusBadRequest {
		t.Fatalf("긴 한마디: %d %s", rec.Code, rec.Body)
	}
	for _, note := range []string{"  오늘도 고마워 🙂 ", "   "} {
		if rec := call(a.HandleSendGift, me, http.MethodPost, "", `{"kind":"candy","note":"`+note+`"}`); rec.Code != http.StatusOK {
			t.Fatalf("선물 보내기: %d %s", rec.Code, rec.Body)
		}
	}
	a.Notifying.Wait()
	for _, u := range []core.User{me, partner} {
		if got := listGifts(t, a, u); len(got) != 2 || got[0].Note != "" || got[1].Note != "오늘도 고마워 🙂" {
			t.Fatalf("%s가 보는 기록의 한마디: %+v", u.Nickname, got)
		}
	}
}

func TestThanksReachesSenderOnce(t *testing.T) {
	a := newDBApp(t)
	sender, receiver := newTestCouple(t, a)
	ctx := context.Background()
	var ids []string
	for _, kind := range []string{"heart-chocolate", "cookie"} {
		var id string
		if err := a.DB.QueryRow(ctx, `insert into gifts (from_user_id, to_user_id, kind, price) values ($1, $2, $3, 500) returning id::text`, sender.ID, receiver.ID, kind).Scan(&id); err != nil {
			t.Fatal(err)
		}
		ids = append(ids, id)
	}
	var petID string
	if err := a.DB.QueryRow(ctx, `insert into pet_item_gifts (from_user_id, to_user_id, item) values ($1, $2, 'home:rug') returning id::text`, sender.ID, receiver.ID).Scan(&petID); err != nil {
		t.Fatal(err)
	}
	inbox := func() (bodies []string, path string) {
		t.Helper()
		a.Notifying.Wait()
		rows, err := a.DB.Query(ctx, `select body, path from inbox_items where user_id = $1 and kind = $2 order by created_at`, sender.ID, core.PushThanks)
		if err != nil {
			t.Fatal(err)
		}
		defer rows.Close()
		for rows.Next() {
			var body string
			if err := rows.Scan(&body, &path); err != nil {
				t.Fatal(err)
			}
			bodies = append(bodies, body)
		}
		return bodies, path
	}
	seen := func(body string) {
		t.Helper()
		if rec := call(a.HandleSeenGifts, receiver, http.MethodPost, "", body); rec.Code != http.StatusNoContent {
			t.Fatalf("열어 봄: %d %s", rec.Code, rec.Body)
		}
	}

	seen(`{"ids":["` + ids[1] + `"]}`)
	if got, _ := inbox(); len(got) != 0 {
		t.Fatalf("그냥 닫으면 보낸 사람에게 남기지 않아야 한다: %v", got)
	}
	thanks := `{"ids":["` + ids[0] + `","` + ids[1] + `"],"petGiftIds":["` + petID + `"],"thanks":true}`
	seen(thanks)
	seen(thanks)
	got, path := inbox()
	if len(got) != 1 || !strings.HasSuffix(got[0], "님이 하트 초콜릿 외 2개를 받고 고맙다고 했어요") || path != giftPath(ids[0]) {
		t.Fatalf("두 번 눌러도 한 줄이어야 한다: %v %s", got, path)
	}
	for _, g := range listGifts(t, a, sender) {
		if g.SeenAt == nil || g.ThankedAt == nil {
			t.Fatalf("보낸 기록에 열어 본 때와 고맙다고 한 때가 보여야 한다: %+v", g)
		}
	}
}

func TestThanksNamesPetItems(t *testing.T) {
	a := newDBApp(t)
	sender, receiver := newTestCouple(t, a)
	ctx := context.Background()
	for _, c := range []struct {
		items []string
		want  string
	}{
		{[]string{"home:rug"}, "님이 동그란 러그를 받고 고맙다고 했어요"},
		{[]string{"top:trench", "home:rug", "hat:ribbon"}, "님이 트렌치코트 외 2개를 받고 고맙다고 했어요"},
		{[]string{"hat:gone"}, "님이 연인 키우기 선물을 받고 고맙다고 했어요"},
	} {
		if _, err := a.DB.Exec(ctx, `delete from inbox_items where user_id = $1`, sender.ID); err != nil {
			t.Fatal(err)
		}
		var ids []string
		for i, item := range c.items {
			var id string
			if err := a.DB.QueryRow(ctx, `insert into pet_item_gifts (from_user_id, to_user_id, item, created_at) values ($1, $2, $3, now() + make_interval(secs => $4)) returning id::text`,
				sender.ID, receiver.ID, item, i).Scan(&id); err != nil {
				t.Fatal(err)
			}
			ids = append(ids, id)
		}
		if rec := call(a.HandleSeenGifts, receiver, http.MethodPost, "", `{"petGiftIds":["`+strings.Join(ids, `","`)+`"],"thanks":true}`); rec.Code != http.StatusNoContent {
			t.Fatalf("고마워요: %d %s", rec.Code, rec.Body)
		}
		a.Notifying.Wait()
		var body, path string
		if err := a.DB.QueryRow(ctx, `select body, path from inbox_items where user_id = $1`, sender.ID).Scan(&body, &path); err != nil {
			t.Fatal(err)
		}
		if !strings.HasSuffix(body, c.want) || path != giftPath(ids[0]) {
			t.Errorf("%v를 받은 뒤의 소식: %q %s, want %q", c.items, body, path, c.want)
		}
	}
}

func TestQuietThanksStaysInHistory(t *testing.T) {
	a := newDBApp(t)
	sender, receiver := newTestCouple(t, a)
	ctx := context.Background()
	if _, err := a.DB.Exec(ctx, `update users set quiet_mode = true where id = $1`, receiver.ID); err != nil {
		t.Fatal(err)
	}
	var id string
	if err := a.DB.QueryRow(ctx, `insert into gifts (from_user_id, to_user_id, kind, price) values ($1, $2, 'candy', 300) returning id::text`, sender.ID, receiver.ID).Scan(&id); err != nil {
		t.Fatal(err)
	}
	if rec := call(a.HandleSeenGifts, receiver, http.MethodPost, "", `{"ids":["`+id+`"],"thanks":true}`); rec.Code != http.StatusNoContent {
		t.Fatalf("고마워요: %d %s", rec.Code, rec.Body)
	}
	a.Notifying.Wait()
	var n int
	if err := a.DB.QueryRow(ctx, `select count(*) from inbox_items where user_id = $1`, sender.ID).Scan(&n); err != nil || n != 0 {
		t.Fatalf("살금살금 모드로 누르면 종 목록에 남기지 않아야 한다: %d %v", n, err)
	}
	if got := listGifts(t, a, sender); len(got) != 1 || got[0].ThankedAt == nil {
		t.Fatalf("기록에는 남아야 한다: %+v", got)
	}
}
