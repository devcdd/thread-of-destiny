package food

import (
	"bytes"
	"context"
	"encoding/json"
	"image"
	"image/jpeg"
	"net/http"
	"net/http/httptest"
	"slices"
	"strings"
	"testing"
	"time"

	"thread-of-destiny/server/internal/core"
	"thread-of-destiny/server/internal/httpx"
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

func TestFoodEatenToggle(t *testing.T) {
	a := newDBApp(t)
	me, partner := newTestCouple(t, a)
	stranger, _ := newTestCouple(t, a)
	ctx := context.Background()
	today := core.FormatDay(core.DayOf(a.Now()))
	eatenNotes := func() int {
		t.Helper()
		flushPushes(a, me)
		flushPushes(a, partner)
		var n int
		if err := a.DB.QueryRow(ctx, `select count(*) from inbox_items where title like '%채웠어요'`).Scan(&n); err != nil {
			t.Fatal(err)
		}
		return n
	}

	var foodID, bucketID string
	if err := a.DB.QueryRow(ctx, `insert into food_items (couple_id, author_id, name, place_label, place_address, place_lat, place_lng, map_hidden)
		values ($1, $2, '평양냉면', '을지면옥', '서울 중구', 37.5667, 126.9912, true) returning id::text`, me.CoupleID, me.ID).Scan(&foodID); err != nil {
		t.Fatal(err)
	}
	if err := a.DB.QueryRow(ctx, `insert into bucket_items (couple_id, author_id, title, categories, food_id)
		values ($1, $2, '평양냉면 먹기', '{eat}', $3::uuid) returning id::text`, me.CoupleID, me.ID, foodID).Scan(&bucketID); err != nil {
		t.Fatal(err)
	}
	setEaten := func(u core.User, body string) (int, FoodItem) {
		t.Helper()
		r := httptest.NewRequest(http.MethodPut, "/api/foods/"+foodID+"/eaten", strings.NewReader(body))
		r.SetPathValue("id", foodID)
		r = r.WithContext(context.WithValue(r.Context(), core.CtxKey{}, u))
		rec := httptest.NewRecorder()
		httpx.Handler(a.HandleSetFoodEaten).ServeHTTP(rec, r)
		var item FoodItem
		if rec.Code == http.StatusOK {
			if err := json.Unmarshal(rec.Body.Bytes(), &item); err != nil {
				t.Fatal(err)
			}
		}
		return rec.Code, item
	}

	code, eaten := setEaten(partner, `{"eaten":true}`)
	if code != http.StatusOK || eaten.EatenOn == nil || *eaten.EatenOn != today {
		t.Fatalf("먹었다고 체크하면 오늘이 먹은 날이어야 합니다: %d %+v", code, eaten)
	}
	if !eaten.MapHidden || eaten.Place == nil || eaten.Place.Label != "을지면옥" {
		t.Fatalf("체크는 장소와 지도에서 뽑은 표시를 건드리지 않아야 합니다: %+v", eaten)
	}
	if eaten.Bucket == nil || eaten.Bucket.ID != bucketID || eaten.Bucket.Done {
		t.Fatalf("음식을 체크해도 이은 버킷리스트는 그대로여야 합니다: %+v", eaten.Bucket)
	}
	if n := eatenNotes(); n != 1 {
		t.Fatalf("먹을 음식을 먹었다고 체크하면 상대에게 한 번 알려야 합니다: %d", n)
	}

	if _, err := a.DB.Exec(ctx, `with day as (update food_eaten_days set day = '2026-01-02' where food_id::text = $1)
		update food_items set eaten_on = '2026-01-02' where id::text = $1`, foodID); err != nil {
		t.Fatal(err)
	}
	if _, again := setEaten(me, `{"eaten":true}`); again.EatenOn == nil || *again.EatenOn != "2026-01-02" || eatenNotes() != 1 {
		t.Fatalf("이미 먹은 음식을 다시 체크하면 먹은 날을 바꾸지도 알리지도 않아야 합니다: %+v", again)
	}

	if _, undone := setEaten(me, `{"eaten":false}`); undone.EatenOn != nil || !undone.MapHidden || undone.Place == nil {
		t.Fatalf("체크를 풀면 먹은 날만 비워야 합니다: %+v", undone)
	}
	code, restored := setEaten(me, `{"eaten":true,"eatenOn":"2026-01-02"}`)
	if code != http.StatusOK || restored.EatenOn == nil || *restored.EatenOn != "2026-01-02" {
		t.Fatalf("되돌리면 풀기 전 먹은 날을 다시 적어야 합니다: %d %+v", code, restored)
	}
	if n := eatenNotes(); n != 1 {
		t.Fatalf("되돌릴 때는 다시 알리지 않아야 합니다: %d", n)
	}

	if code, _ := setEaten(me, `{"eaten":false,"days":["`+today+`"]}`); code != http.StatusConflict {
		t.Fatalf("화면에 보이던 날과 다른 날이 적혀 있으면 지우지 않아야 합니다: %d", code)
	}
	if code, unchecked := setEaten(me, `{"eaten":false,"days":["2026-01-02"]}`); code != http.StatusOK || unchecked.EatenOn != nil {
		t.Fatalf("화면에 보이던 날 그대로면 체크를 풀어야 합니다: %d %+v", code, unchecked)
	}
	if code, _ := setEaten(partner, `{"eaten":false,"days":["2026-01-02"]}`); code != http.StatusOK {
		t.Fatalf("이미 풀린 것을 또 풀어도 막지 않아야 합니다: %d", code)
	}

	if code, _ := setEaten(me, `{"eaten":true,"eatenOn":"2999-01-01"}`); code != http.StatusBadRequest {
		t.Fatalf("앞날로는 되돌리지 못해야 합니다: %d", code)
	}
	if code, _ := setEaten(stranger, `{"eaten":true}`); code != http.StatusNotFound {
		t.Fatalf("다른 커플은 체크하지 못해야 합니다: %d", code)
	}
}

func TestFoodUpdateConflict(t *testing.T) {
	a := newDBApp(t)
	a.Cfg.PhotoDir = t.TempDir()
	me, partner := newTestCouple(t, a)
	stranger, _ := newTestCouple(t, a)
	send := func(u core.User, h httpx.Handler, method, id, body string) (int, FoodItem) {
		t.Helper()
		r := httptest.NewRequest(method, "/api/foods/"+id, strings.NewReader(body))
		r.SetPathValue("id", id)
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
	update := func(u core.User, id, memo, eatenOn string, base *time.Time) (int, FoodItem) {
		t.Helper()
		in := map[string]any{"name": "마라탕", "memo": memo, "eatenOn": nil}
		if eatenOn != "" {
			in["eatenOn"] = eatenOn
		}
		if base != nil {
			in["baseUpdatedAt"] = base
		}
		body, _ := json.Marshal(in)
		return send(u, a.HandleUpdateFood, http.MethodPut, id, string(body))
	}

	_, opened := send(me, a.HandleCreateFood, http.MethodPost, "", `{"name":"마라탕","memo":""}`)
	_, checked := send(partner, a.HandleSetFoodEaten, http.MethodPut, opened.ID, `{"eaten":true}`)
	if code, _ := update(me, opened.ID, "2단계로", "", &opened.UpdatedAt); code != http.StatusConflict {
		t.Fatalf("창을 연 뒤에 상대가 체크했으면 막아야 합니다: %d", code)
	}
	if _, kept := send(me, a.HandleSetFoodEaten, http.MethodPut, opened.ID, `{"eaten":true}`); kept.EatenOn == nil || *kept.EatenOn != *checked.EatenOn || kept.Memo != "" {
		t.Fatalf("막은 저장이 상대가 남긴 체크를 건드리면 안 됩니다: %+v", kept)
	}

	_, latest := update(me, opened.ID, "2단계로", *checked.EatenOn, nil)
	if latest.Memo != "2단계로" || !latest.UpdatedAt.After(checked.UpdatedAt) {
		t.Fatalf("baseUpdatedAt을 안 보내는 예전 화면은 지금처럼 저장돼야 합니다: %+v", latest)
	}
	code, again := update(partner, opened.ID, "3단계로", *checked.EatenOn, &latest.UpdatedAt)
	if code != http.StatusOK || again.Memo != "3단계로" {
		t.Fatalf("그사이 바뀌지 않았으면 저장돼야 합니다: %d %+v", code, again)
	}

	r := httptest.NewRequest(http.MethodPost, "/api/foods/"+opened.ID+"/photo", bytes.NewReader(testJPEG(t)))
	r.SetPathValue("id", opened.ID)
	r = r.WithContext(context.WithValue(r.Context(), core.CtxKey{}, partner))
	rec := httptest.NewRecorder()
	httpx.Handler(a.HandlePutFoodPhoto).ServeHTTP(rec, r)
	if rec.Code != http.StatusOK {
		t.Fatalf("체크와 수정이 사진 올리기를 막으면 안 됩니다: %d %s", rec.Code, rec.Body)
	}
	if code, _ := update(me, opened.ID, "4단계로", *checked.EatenOn, &again.UpdatedAt); code != http.StatusConflict {
		t.Fatalf("창을 연 뒤에 상대가 사진을 올렸으면 막아야 합니다: %d", code)
	}

	if code, _ := update(stranger, opened.ID, "", "", &again.UpdatedAt); code != http.StatusNotFound {
		t.Fatalf("다른 커플의 음식은 바뀌었는지도 알려 주지 않아야 합니다: %d", code)
	}
}

func testJPEG(t *testing.T) []byte {
	t.Helper()
	var buf bytes.Buffer
	if err := jpeg.Encode(&buf, image.NewRGBA(image.Rect(0, 0, 20, 30)), nil); err != nil {
		t.Fatal(err)
	}
	return buf.Bytes()
}

func TestFoodNotesPointAtItem(t *testing.T) {
	a := newDBApp(t)
	me, partner := newTestCouple(t, a)
	ctx := context.Background()
	send := func(h httpx.Handler, method, id, body string) FoodItem {
		t.Helper()
		r := httptest.NewRequest(method, "/api/foods/"+id, strings.NewReader(body))
		r.SetPathValue("id", id)
		r = r.WithContext(context.WithValue(r.Context(), core.CtxKey{}, me))
		rec := httptest.NewRecorder()
		h.ServeHTTP(rec, r)
		var item FoodItem
		if err := json.Unmarshal(rec.Body.Bytes(), &item); err != nil || rec.Code >= 300 {
			t.Fatalf("%s %s: %d %s", method, id, rec.Code, rec.Body)
		}
		return item
	}
	today := core.FormatDay(core.DayOf(a.Now()))

	wish := send(a.HandleCreateFood, http.MethodPost, "", `{"name":"마라탕","memo":""}`)
	flushPushes(a, me)
	send(a.HandleSetFoodEaten, http.MethodPut, wish.ID, `{"eaten":true}`)
	flushPushes(a, me)
	other := send(a.HandleCreateFood, http.MethodPost, "", `{"name":"평양냉면","memo":""}`)
	flushPushes(a, me)
	send(a.HandleUpdateFood, http.MethodPut, other.ID, `{"name":"평양냉면","memo":"","eatenOn":"`+today+`"}`)
	flushPushes(a, me)
	eaten := send(a.HandleCreateFood, http.MethodPost, "", `{"name":"초밥","memo":"","eatenOn":"`+today+`"}`)
	flushPushes(a, me)

	var paths []string
	if err := a.DB.QueryRow(ctx, `select array_agg(path order by created_at) from inbox_items where user_id = $1 and kind = $2`,
		partner.ID, core.PushFood).Scan(&paths); err != nil {
		t.Fatal(err)
	}
	want := []string{"/gifts/foods?item=" + wish.ID, "/gifts/foods?item=" + wish.ID, "/gifts/foods?item=" + other.ID, "/gifts/foods?item=" + other.ID, "/gifts/foods?item=" + eaten.ID}
	if !slices.Equal(paths, want) {
		t.Fatalf("추가, 체크, 먹은 날 적기 알림이 모두 그 음식을 가리켜야 합니다: %v", paths)
	}
}
