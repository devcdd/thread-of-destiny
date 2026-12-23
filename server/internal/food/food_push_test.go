package food

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"slices"
	"strings"
	"testing"

	"github.com/jackc/pgx/v5"

	"thread-of-destiny/server/internal/core"
	"thread-of-destiny/server/internal/httpx"
)

func TestFoodPushNote(t *testing.T) {
	from := core.User{Nickname: "도윤"}
	wish := func(name string) core.PushedItem { return core.PushedItem{ID: "id-" + name, Name: name} }
	eaten := func(name string) core.PushedItem {
		return core.PushedItem{ID: "id-" + name, Name: name, Done: true}
	}
	again := func(name string) core.PushedItem {
		return core.PushedItem{ID: "id-" + name, Name: name, Again: true}
	}
	for _, c := range []struct {
		items       []core.PushedItem
		title, body string
	}{
		{[]core.PushedItem{wish("초밥")}, "도윤님이 먹도감에 먹을 음식을 추가했어요", "초밥"},
		{[]core.PushedItem{eaten("초밥")}, "도윤님이 먹도감 한 칸을 채웠어요", "초밥"},
		{[]core.PushedItem{wish("초밥"), wish("라멘"), wish("카레")}, "도윤님이 먹도감에 먹을 음식 3개를 추가했어요", "카레 외 2개"},
		{[]core.PushedItem{eaten("초밥"), eaten("라멘")}, "도윤님이 먹도감 2칸을 채웠어요", "라멘 외 1개"},
		{[]core.PushedItem{wish("초밥"), wish("라멘"), eaten("카레")}, "도윤님이 먹도감에 먹을 음식 2개를 추가하고 한 칸을 채웠어요", "카레 외 2개"},
		{[]core.PushedItem{again("초밥")}, "도윤님이 먹도감에 또 먹은 날을 남겼어요", "초밥"},
		{[]core.PushedItem{again("초밥"), again("라멘")}, "도윤님이 먹도감에 또 먹은 날을 남겼어요", "라멘 외 1개"},
		{[]core.PushedItem{eaten("초밥"), eaten("라멘"), again("카레")}, "도윤님이 먹도감 2칸을 채우고 또 먹은 날을 남겼어요", "카레 외 2개"},
		{[]core.PushedItem{again("초밥"), wish("라멘")}, "도윤님이 먹도감에 먹을 음식을 추가하고 또 먹은 날을 남겼어요", "라멘 외 1개"},
		{[]core.PushedItem{wish("초밥"), eaten("라멘"), again("카레")}, "도윤님이 먹도감에 먹을 음식을 추가하고 한 칸을 채우고 또 먹은 날을 남겼어요", "카레 외 2개"},
	} {
		note := foodPushNote(from, c.items)
		if note.Kind != core.PushFood || note.Title != c.title || note.Body != c.body || note.Path != "/gifts/foods?item="+c.items[len(c.items)-1].ID {
			t.Errorf("note = %+v, want %q %q", note, c.title, c.body)
		}
	}
}

func TestFoodPushGathersOneRun(t *testing.T) {
	a := newDBApp(t)
	me, partner := newTestCouple(t, a)
	ctx := context.Background()
	send := func(h httpx.Handler, method, id, body string) FoodItem {
		t.Helper()
		r := httptest.NewRequest(method, "/api/foods/"+id, strings.NewReader(body))
		r.SetPathValue("id", id)
		rec := httptest.NewRecorder()
		h.ServeHTTP(rec, r.WithContext(context.WithValue(r.Context(), core.CtxKey{}, me)))
		var item FoodItem
		if err := json.Unmarshal(rec.Body.Bytes(), &item); err != nil || rec.Code >= 300 {
			t.Fatalf("%s %s: %d %s", method, id, rec.Code, rec.Body)
		}
		return item
	}
	add := func(name string) string {
		t.Helper()
		return send(a.HandleCreateFood, http.MethodPost, "", `{"name":"`+name+`","memo":""}`).ID
	}
	check := func(id, on string) {
		t.Helper()
		send(a.HandleSetFoodEaten, http.MethodPut, id, `{"eaten":`+on+`}`)
	}
	titles := func() []string {
		t.Helper()
		flushPushes(a, me)
		var got []string
		if err := a.DB.QueryRow(ctx, `select coalesce(array_agg(title || ': ' || body order by created_at), '{}') from inbox_items where user_id = $1`, partner.ID).Scan(&got); err != nil {
			t.Fatal(err)
		}
		return got
	}

	add("초밥")
	gone := add("라멘")
	curry := add("카레")
	if _, err := a.DB.Exec(ctx, `delete from food_items where id::text = $1`, gone); err != nil {
		t.Fatal(err)
	}
	if got, want := titles(), []string{me.Nickname + "님이 먹도감에 먹을 음식 2개를 추가했어요: 카레 외 1개"}; !slices.Equal(got, want) {
		t.Fatalf("잇달아 추가하면 남은 것만 한 번 알린다: %q", got)
	}

	check(curry, "true")
	check(curry, "false")
	if got := titles(); len(got) != 1 {
		t.Fatalf("체크했다가 풀면 알리지 않는다: %q", got)
	}

	if _, err := a.DB.Exec(ctx, `update users set quiet_mode = true where id = $1`, me.ID); err != nil {
		t.Fatal(err)
	}
	add("우동")
	if _, err := a.DB.Exec(ctx, `update users set quiet_mode = false where id = $1`, me.ID); err != nil {
		t.Fatal(err)
	}
	if got := titles(); len(got) != 1 {
		t.Fatalf("살금살금 모드로 추가한 것은 모으는 사이에 모드를 꺼도 알리지 않는다: %q", got)
	}
}

// pushCouple은 me가 먹은 날을 적으면 partner에게 어떤 알림이 가는지 본다.
type pushCouple struct {
	*testing.T
	a           *Service
	me, partner core.User
}

func newPushCouple(t *testing.T) pushCouple {
	a := newDBApp(t)
	me, partner := newTestCouple(t, a)
	return pushCouple{t, a, me, partner}
}

// food는 partner가 추가한 음식이다. days는 partner가 적은 먹은 날이다.
func (c pushCouple) food(name string, days ...string) string {
	c.Helper()
	_, item := sendDay(c.T, c.a.HandleCreateFood, c.partner, http.MethodPost, "", "", `{"name":"`+name+`","memo":""}`)
	for _, day := range days {
		sendDay(c.T, c.a.HandleAddFoodDay, c.partner, http.MethodPost, item.ID, "", `{"day":"`+day+`"}`)
	}
	return item.ID
}

func (c pushCouple) eat(id, day string) {
	c.Helper()
	if code, _ := sendDay(c.T, c.a.HandleAddFoodDay, c.me, http.MethodPost, id, "", `{"day":"`+day+`"}`); code != http.StatusOK {
		c.Fatalf("먹은 날 더하기: %d", code)
	}
}

func (c pushCouple) undo(id, day string) {
	c.Helper()
	if code, _ := sendDay(c.T, c.a.HandleRemoveFoodDay, c.me, http.MethodDelete, id, day, ""); code != http.StatusOK {
		c.Fatalf("먹은 날 되돌리기: %d", code)
	}
}

// want는 지금까지 모은 것이 notes로 가는지 보고 지운다. notes는 me의 닉네임을 뺀 제목과 본문이다.
func (c pushCouple) want(why string, notes ...string) {
	c.Helper()
	flushPushes(c.a, c.me)
	rows, err := c.a.DB.Query(context.Background(), `delete from inbox_items where user_id = $1 returning title || ': ' || body`, c.partner.ID)
	if err != nil {
		c.Fatal(err)
	}
	got, err := pgx.CollectRows(rows, pgx.RowTo[string])
	if err != nil {
		c.Fatal(err)
	}
	for i := range got {
		got[i] = strings.TrimPrefix(got[i], c.me.Nickname+"님이 먹도감")
	}
	if !slices.Equal(got, notes) {
		c.Fatalf("%s: %q", why, got)
	}
}

func TestFoodPushTellsAgainApart(t *testing.T) {
	c := newPushCouple(t)
	first, known := c.food("초밥"), c.food("마라탕", "2026-02-03")

	c.eat(known, "2026-05-06")
	c.eat(first, "2026-05-06")
	c.want("처음 먹은 것만 칸으로 센다", " 한 칸을 채우고 또 먹은 날을 남겼어요: 초밥 외 1개")

	c.eat(known, "2026-05-07")
	c.undo(known, "2026-05-07")
	c.want("모으는 사이에 되돌린 또 먹은 날은 알리지 않는다")

	c.eat(known, "2026-05-07")
	c.eat(known, "2026-05-08")
	c.undo(known, "2026-05-08")
	c.want("하루라도 남아 있으면 알린다", "에 또 먹은 날을 남겼어요: 마라탕")

	other := c.food("쌀국수")
	c.eat(other, "2026-05-06")
	c.eat(other, "2026-05-07")
	c.want("처음 먹은 날에 이어 더한 날은 채운 한 칸에 들어간다", " 한 칸을 채웠어요: 쌀국수")

	c.eat(other, "2026-05-08")
	sendDay(t, c.a.HandleUpdateFood, c.me, http.MethodPut, other, "", `{"name":"쌀국수","memo":"","eatenDays":["2026-05-06","2026-05-07","2026-05-09"]}`)
	c.want("더한 날의 날짜를 바로 고쳐도 알린다", "에 또 먹은 날을 남겼어요: 쌀국수")
}

// 버킷리스트와 이은 음식을 같이 체크하면 버킷리스트 알림만 간다.
func TestFoodPushLeavesLinkedBucketToTell(t *testing.T) {
	c := newPushCouple(t)
	linked := func(name string, doneBy core.User, doneOn string) string {
		t.Helper()
		id := c.food(name)
		if _, err := c.a.DB.Exec(context.Background(), `insert into bucket_items (couple_id, author_id, title, categories, food_id, done_by, done_at)
			values ($1, $2, $3, '{eat}', $4, $5, $6::timestamptz)`, c.me.CoupleID, c.me.ID, name+" 먹기", id, doneBy.ID, doneOn+"T00:30:00+09:00"); err != nil {
			t.Fatal(err)
		}
		return id
	}

	both := linked("초밥", c.me, "2026-05-06")
	c.eat(both, "2026-05-06")
	c.want("같은 사람이 같은 날 둘 다 체크했으면 뺀다")
	c.eat(both, "2026-02-03")
	c.want("그 뒤에 더한 날은 버킷리스트 알림에 없어서 알린다", "에 또 먹은 날을 남겼어요: 초밥")

	c.eat(linked("라멘", c.me, "2026-05-05"), "2026-05-06")
	c.want("다른 날 이뤘으면 다른 일이다", " 한 칸을 채웠어요: 라멘")
	c.eat(linked("카레", c.partner, "2026-05-06"), "2026-05-06")
	c.want("버킷리스트를 상대가 체크했으면 음식을 체크한 것은 상대가 모른다", " 한 칸을 채웠어요: 카레")

	undone := linked("우동", c.me, "2026-05-06")
	c.eat(undone, "2026-05-06")
	if _, err := c.a.DB.Exec(context.Background(), `update bucket_items set done_at = null, done_by = null where food_id::text = $1`, undone); err != nil {
		t.Fatal(err)
	}
	c.want("모으는 사이에 버킷리스트의 체크를 풀었으면 음식을 알린다", " 한 칸을 채웠어요: 우동")
}
