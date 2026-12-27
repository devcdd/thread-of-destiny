package food

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"slices"
	"strings"
	"testing"
	"time"

	"thread-of-destiny/server/internal/core"
	"thread-of-destiny/server/internal/httpx"
)

func sendDay(t *testing.T, h httpx.Handler, u core.User, method, id, day, body string) (int, FoodItem) {
	t.Helper()
	r := httptest.NewRequest(method, "/", strings.NewReader(body))
	r.SetPathValue("id", id)
	r.SetPathValue("day", day)
	r = r.WithContext(context.WithValue(r.Context(), core.CtxKey{}, u))
	rec := httptest.NewRecorder()
	h.ServeHTTP(rec, r)
	var item FoodItem
	if rec.Code < 300 {
		if err := json.Unmarshal(rec.Body.Bytes(), &item); err != nil {
			t.Fatal(err)
		}
	}
	return rec.Code, item
}

func daysOf(item FoodItem) string {
	days := make([]string, len(item.EatenDays))
	for i, each := range item.EatenDays {
		days[i] = each.Day
	}
	return strings.Join(days, " ")
}

func TestFoodDaysPileUp(t *testing.T) {
	a := newDBApp(t)
	me, partner := newTestCouple(t, a)
	stranger, _ := newTestCouple(t, a)
	ctx := context.Background()
	titles := func() []string {
		t.Helper()
		flushPushes(a, me)
		var got []string
		if err := a.DB.QueryRow(ctx, `select coalesce(array_agg(title order by created_at), '{}') from inbox_items where user_id = $1`, partner.ID).Scan(&got); err != nil {
			t.Fatal(err)
		}
		return got
	}
	_, food := sendDay(t, a.HandleCreateFood, partner, http.MethodPost, "", "", `{"name":"마라탕","memo":""}`)
	add := func(u core.User, day string) (int, FoodItem) {
		t.Helper()
		return sendDay(t, a.HandleAddFoodDay, u, http.MethodPost, food.ID, "", `{"day":"`+day+`"}`)
	}

	if code, first := add(me, "2026-02-03"); code != http.StatusOK || daysOf(first) != "2026-02-03" || first.EatenOn == nil || *first.EatenOn != "2026-02-03" {
		t.Fatalf("처음 먹은 날을 적어야 합니다: %d %+v", code, first)
	}
	if got, want := titles(), []string{me.Nickname + "님이 먹도감 한 칸을 채웠어요"}; !slices.Equal(got, want) {
		t.Fatalf("처음 먹은 날은 칸을 채웠다고 알려야 합니다: %v", got)
	}
	add(me, "2026-05-06")
	_, third := add(me, "2026-03-04")
	if daysOf(third) != "2026-05-06 2026-03-04 2026-02-03" || *third.EatenOn != "2026-05-06" {
		t.Fatalf("먹은 날을 최근 것부터 주고 eatenOn은 가장 최근 날이어야 합니다: %s %s", daysOf(third), *third.EatenOn)
	}
	if by := third.EatenDays[0].By; by == nil || *by != me.ID || third.EatenDays[0].At == nil {
		t.Fatalf("누가 언제 적었는지 남아야 합니다: %+v", third.EatenDays[0])
	}
	if _, same := add(me, "2026-05-06"); daysOf(same) != daysOf(third) {
		t.Fatalf("하루에 두 번 먹은 것은 하루로 쳐야 합니다: %s", daysOf(same))
	}
	want := []string{me.Nickname + "님이 먹도감 한 칸을 채웠어요", me.Nickname + "님이 먹도감에 또 먹은 날을 남겼어요"}
	if got := titles(); !slices.Equal(got, want) {
		t.Fatalf("또 먹은 날은 몇 번을 더해도 한 번만 알려야 합니다: %v", got)
	}

	if _, left := sendDay(t, a.HandleRemoveFoodDay, me, http.MethodDelete, food.ID, "2026-05-06", ""); daysOf(left) != "2026-03-04 2026-02-03" || *left.EatenOn != "2026-03-04" {
		t.Fatalf("하루만 빼고 eatenOn을 다시 맞춰야 합니다: %s", daysOf(left))
	}
	if code, _ := add(me, "2999-01-01"); code != http.StatusBadRequest {
		t.Fatalf("앞날은 적지 못해야 합니다: %d", code)
	}
	if code, _ := add(stranger, "2026-05-06"); code != http.StatusNotFound {
		t.Fatalf("다른 커플의 음식에는 적지 못해야 합니다: %d", code)
	}
	if code, _ := sendDay(t, a.HandleRemoveFoodDay, stranger, http.MethodDelete, food.ID, "2026-03-04", ""); code != http.StatusNotFound {
		t.Fatalf("다른 커플의 먹은 날은 빼지 못해야 합니다: %d", code)
	}
	if len(titles()) != len(want) {
		t.Fatalf("먹은 날을 뺀 것은 알리지 않아야 합니다: %v", titles())
	}
}

func TestFoodDaysClearAndRestore(t *testing.T) {
	a := newDBApp(t)
	me, partner := newTestCouple(t, a)
	stranger, _ := newTestCouple(t, a)
	_, food := sendDay(t, a.HandleCreateFood, me, http.MethodPost, "", "", `{"name":"마라탕","memo":"","eatenOn":"2026-02-03"}`)
	_, full := sendDay(t, a.HandleAddFoodDay, partner, http.MethodPost, food.ID, "", `{"day":"2026-05-06"}`)
	set := func(body string) (int, FoodItem) {
		t.Helper()
		return sendDay(t, a.HandleSetFoodEaten, me, http.MethodPut, food.ID, "", body)
	}

	for _, body := range []string{`{"eaten":false}`, `{"eaten":false,"days":["2026-05-06"]}`} {
		if code, _ := set(body); code != http.StatusConflict {
			t.Fatalf("화면에 보이지 않던 먹은 날이 있으면 지우지 않아야 합니다: %s %d", body, code)
		}
	}
	code, cleared := set(`{"eaten":false,"days":["2026-02-03","2026-05-06"]}`)
	if code != http.StatusOK || cleared.EatenOn != nil || len(cleared.EatenDays) != 0 {
		t.Fatalf("보이던 날 그대로면 모두 지워야 합니다: %d %+v", code, cleared)
	}
	flushPushes(a, me)
	flushPushes(a, partner)
	var before int
	count := `select count(*) from inbox_items`
	if err := a.DB.QueryRow(context.Background(), count).Scan(&before); err != nil {
		t.Fatal(err)
	}
	marks, _ := json.Marshal(full.EatenDays)
	_, restored := set(`{"eaten":true,"restore":` + string(marks) + `}`)
	if daysOf(restored) != daysOf(full) || *restored.EatenDays[0].By != partner.ID || *restored.EatenDays[1].By != me.ID || !restored.EatenDays[0].At.Equal(*full.EatenDays[0].At) {
		t.Fatalf("되돌리면 먹은 날마다 체크한 사람과 때까지 돌아와야 합니다: %+v", restored.EatenDays)
	}
	flushPushes(a, me)
	flushPushes(a, partner)
	var after int
	if err := a.DB.QueryRow(context.Background(), count).Scan(&after); err != nil || after != before {
		t.Fatalf("되돌릴 때는 알리지 않아야 합니다: %d %d %v", before, after, err)
	}

	set(`{"eaten":false,"days":["2026-02-03","2026-05-06"]}`)
	if _, other := set(`{"eaten":true,"restore":[{"day":"2026-02-03","by":"` + stranger.ID + `","at":null}]}`); other.EatenDays[0].By != nil || other.EatenDays[0].At != nil {
		t.Fatalf("이 커플이 아닌 사람은 체크한 사람으로 적지 않아야 합니다: %+v", other.EatenDays)
	}
	if code, _ := set(`{"eaten":true,"restore":[{"day":"2999-01-01","by":null,"at":null}]}`); code != http.StatusBadRequest {
		t.Fatalf("앞날로는 되돌리지 못해야 합니다: %d", code)
	}
}

func TestFoodUpdateDays(t *testing.T) {
	a := newDBApp(t)
	me, partner := newTestCouple(t, a)
	_, food := sendDay(t, a.HandleCreateFood, me, http.MethodPost, "", "", `{"name":"마라탕","memo":"","eatenDays":["2026-02-03"]}`)
	sendDay(t, a.HandleAddFoodDay, me, http.MethodPost, food.ID, "", `{"day":"2026-05-06"}`)
	flushPushes(a, me)
	notes := func() int {
		t.Helper()
		flushPushes(a, partner)
		var n int
		if err := a.DB.QueryRow(context.Background(), `select count(*) from inbox_items where user_id = $1`, me.ID).Scan(&n); err != nil {
			t.Fatal(err)
		}
		return n
	}
	update := func(days string) (int, FoodItem) {
		t.Helper()
		return sendDay(t, a.HandleUpdateFood, partner, http.MethodPut, food.ID, "", `{"name":"마라탕","memo":"",`+days+`}`)
	}

	_, moved := update(`"eatenDays":["2026-05-07","2026-02-03"]`)
	if daysOf(moved) != "2026-05-07 2026-02-03" || *moved.EatenDays[0].By != me.ID || notes() != 1 {
		t.Fatalf("날짜만 고쳐도 체크한 사람을 그대로 두고 상대에게 알려야 합니다: %+v", moved.EatenDays)
	}
	_, more := update(`"eatenDays":["2026-06-01","2026-05-07","2026-02-03","2026-06-01"]`)
	if daysOf(more) != "2026-06-01 2026-05-07 2026-02-03" || *more.EatenDays[0].By != partner.ID || *more.EatenDays[1].By != me.ID || notes() != 2 {
		t.Fatalf("더한 날은 고친 사람이 적은 것으로 남기고 알려야 합니다: %+v", more.EatenDays)
	}

	if _, err := a.DB.Exec(context.Background(), `update food_eaten_days set checked_at = '2026-05-08T12:00:00+09:00' where food_id::text = $1 and day = '2026-05-07'`, food.ID); err != nil {
		t.Fatal(err)
	}
	if _, earlier := update(`"eatenDays":["2026-06-01","2026-05-08","2026-02-03"]`); *earlier.EatenDays[1].By != me.ID {
		t.Fatalf("체크한 날까지로 고친 것은 체크한 사람을 그대로 두어야 합니다: %+v", earlier.EatenDays)
	}
	if _, later := update(`"eatenDays":["2026-06-01","2026-05-20","2026-02-03"]`); *later.EatenDays[1].By != partner.ID || time.Since(*later.EatenDays[1].At) > time.Hour {
		t.Fatalf("체크한 때보다 뒤의 날은 지금 적은 것으로 남겨야 합니다: %+v", later.EatenDays)
	}
	update(`"eatenDays":["2026-06-01","2026-05-07","2026-02-03"]`)

	// 먹은 날을 하나만 아는 예전 화면
	if _, old := update(`"eatenOn":"2026-06-01"`); daysOf(old) != daysOf(more) {
		t.Fatalf("예전 화면에서 다른 칸만 고치면 먹은 날이 그대로여야 합니다: %s", daysOf(old))
	}
	if _, old := update(`"eatenOn":"2026-04-05"`); daysOf(old) != "2026-05-07 2026-04-05 2026-02-03" {
		t.Fatalf("예전 화면이 보낸 날은 보이던 최근 날을 고친 것이어야 합니다: %s", daysOf(old))
	}
	if code, _ := update(`"eatenOn":null`); code != http.StatusConflict {
		t.Fatalf("예전 화면은 보이지 않는 먹은 날까지 지우지 못해야 합니다: %d", code)
	}
	if code, none := update(`"eatenDays":[]`); code != http.StatusOK || none.EatenOn != nil || len(none.EatenDays) != 0 {
		t.Fatalf("먹을 음식으로 저장하면 먹은 날을 모두 비워야 합니다: %d %+v", code, none)
	}
}

func TestSchemaFollowsEatenOn(t *testing.T) {
	a := newDBApp(t)
	me, _ := newTestCouple(t, a)
	ctx := context.Background()
	exec := func(sql string, args ...any) {
		t.Helper()
		if _, err := a.DB.Exec(ctx, sql, args...); err != nil {
			t.Fatal(err)
		}
	}
	// 먹은 날을 쌓기 전의 DB와, 그 버전으로 되돌린 사이에 eaten_on만 바뀐 음식들이다.
	exec(`insert into food_items (couple_id, author_id, name, eaten_on) values
		($1, $2, '옛날', '2026-01-02'), ($1, $2, '안 먹음', null), ($1, $2, '풀었음', null), ($1, $2, '앞당김', '2026-03-01'), ($1, $2, '그대로', '2026-05-06')`, me.CoupleID, me.ID)
	exec(`insert into food_eaten_days (food_id, day, checked_by, checked_at) select f.id, d.day::date, $1, now()
		from (values ('풀었음', '2026-02-03'), ('앞당김', '2026-02-03'), ('앞당김', '2026-04-05'), ('그대로', '2026-02-03'), ('그대로', '2026-05-06')) as d(name, day)
		join food_items f on f.name = d.name`, me.ID)

	exec(core.SchemaSQL)
	exec(core.SchemaSQL)

	want := map[string]string{"옛날": "2026-01-02", "안 먹음": "", "풀었음": "", "앞당김": "2026-03-01 2026-02-03", "그대로": "2026-05-06 2026-02-03"}
	r := httptest.NewRequest(http.MethodGet, "/api/foods", nil)
	r = r.WithContext(context.WithValue(r.Context(), core.CtxKey{}, me))
	rec := httptest.NewRecorder()
	httpx.Handler(a.HandleListFoods).ServeHTTP(rec, r)
	var list struct{ Items []FoodItem }
	if err := json.Unmarshal(rec.Body.Bytes(), &list); err != nil {
		t.Fatal(err)
	}
	if len(list.Items) != len(want) {
		t.Fatalf("음식이 그대로 있어야 합니다: %s", rec.Body)
	}
	for _, item := range list.Items {
		if got := daysOf(item); got != want[item.Name] {
			t.Errorf("%s: %q여야 하는데 %q입니다", item.Name, want[item.Name], got)
		}
		if item.Name == "그대로" && (item.EatenDays[0].By == nil || *item.EatenDays[0].By != me.ID) {
			t.Error("다시 돌려도 체크한 사람이 남아 있어야 합니다")
		}
	}
}
