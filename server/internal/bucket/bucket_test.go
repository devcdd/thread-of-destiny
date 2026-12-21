package bucket

import (
	"context"
	"encoding/json"
	"fmt"
	"net/http"
	"net/http/httptest"
	"slices"
	"strings"
	"testing"
	"time"

	"thread-of-destiny/server/internal/core"
	"thread-of-destiny/server/internal/food"
	"thread-of-destiny/server/internal/geo"
	"thread-of-destiny/server/internal/httpx"
)

// bucketRequest는 method로 담기(POST), 고치기(PUT), 체크하기(PATCH), 지우기(DELETE) 핸들러를 부른다. 실제 체크 경로는 PUT /api/bucket/{id}/done이다.
func bucketRequest(t *testing.T, a *Service, u core.User, method, id, body string) (int, bucketSaved) {
	t.Helper()
	r := httptest.NewRequest(method, "/api/bucket/"+id, strings.NewReader(body))
	r.SetPathValue("id", id)
	r = r.WithContext(context.WithValue(r.Context(), core.CtxKey{}, u))
	rec := httptest.NewRecorder()
	switch method {
	case http.MethodPost:
		httpx.Handler(a.HandleCreateBucket).ServeHTTP(rec, r)
	case http.MethodPut:
		httpx.Handler(a.HandleUpdateBucket).ServeHTTP(rec, r)
	case http.MethodPatch:
		httpx.Handler(a.HandleDoneBucket).ServeHTTP(rec, r)
	default:
		httpx.Handler(a.HandleDeleteBucket).ServeHTTP(rec, r)
	}
	var item bucketSaved
	if rec.Code == http.StatusOK || rec.Code == http.StatusCreated {
		if err := json.Unmarshal(rec.Body.Bytes(), &item); err != nil {
			t.Fatal(err)
		}
	}
	return rec.Code, item
}

func listedFoods(t *testing.T, a *Service, u core.User) []food.FoodItem {
	t.Helper()
	r := httptest.NewRequest(http.MethodGet, "/api/foods", nil)
	r = r.WithContext(context.WithValue(r.Context(), core.CtxKey{}, u))
	rec := httptest.NewRecorder()
	httpx.Handler(a.Food.HandleListFoods).ServeHTTP(rec, r)
	var body struct {
		Items []food.FoodItem `json:"items"`
	}
	if err := json.Unmarshal(rec.Body.Bytes(), &body); err != nil {
		t.Fatal(err)
	}
	return body.Items
}

func TestBucketLinksFood(t *testing.T) {
	a := newDBApp(t)
	me, partner := newTestCouple(t, a)
	ctx := context.Background()

	code, sushi := bucketRequest(t, a, me, http.MethodPost, "", `{"title":"일본에서 스시 먹기","categories":["eat"],"foodName":"스시"}`)
	if code != http.StatusCreated || sushi.FoodAdded == nil || !*sushi.FoodAdded || sushi.Food == nil || sushi.Food.Name != "스시" {
		t.Fatalf("먹도감에 담고 이어야 한다: %d %+v", code, sushi)
	}
	foods := listedFoods(t, a, partner)
	if len(foods) != 1 || foods[0].Bucket == nil || foods[0].Bucket.ID != sushi.ID || foods[0].Bucket.Title != "일본에서 스시 먹기" {
		t.Fatalf("먹도감 음식에 이은 버킷리스트가 보여야 한다: %+v", foods)
	}

	code, second := bucketRequest(t, a, partner, http.MethodPost, "", `{"title":"오마카세 가 보기","categories":["eat"],"foodName":"스 시"}`)
	if code != http.StatusCreated || second.FoodAdded == nil || *second.FoodAdded || second.Food != nil {
		t.Fatalf("이미 다른 버킷리스트와 이은 음식은 잇지 않아야 한다: %d %+v", code, second)
	}

	if _, err := a.DB.Exec(ctx, `insert into food_items (couple_id, author_id, name) values ($1, $2, '라멘')`, me.CoupleID, me.ID); err != nil {
		t.Fatal(err)
	}
	code, ramen := bucketRequest(t, a, me, http.MethodPost, "", `{"title":"후쿠오카 라멘 먹기","categories":["eat"],"foodName":"라멘"}`)
	if code != http.StatusCreated || *ramen.FoodAdded || ramen.Food == nil || ramen.Food.Name != "라멘" {
		t.Fatalf("먹도감에 있던 음식은 새로 담지 않고 이어야 한다: %d %+v", code, ramen)
	}

	if foods[0].Bucket.Done {
		t.Fatalf("체크하기 전에는 이은 버킷리스트가 안 한 것으로 보여야 한다: %+v", foods[0].Bucket)
	}

	code, done := bucketRequest(t, a, partner, http.MethodPatch, sushi.ID, `{"done":true}`)
	if code != http.StatusOK || done.DoneAt == nil || done.Food == nil {
		t.Fatalf("체크해도 이은 음식이 같이 와야 한다: %d %+v", code, done)
	}
	for _, food := range listedFoods(t, a, me) {
		if food.EatenOn != nil {
			t.Fatalf("버킷리스트를 체크해도 먹도감의 먹은 날은 그대로여야 한다: %+v", food)
		}
		if food.Bucket == nil || food.Bucket.Done != (food.Bucket.ID == sushi.ID) {
			t.Fatalf("체크한 버킷리스트와 이은 음식만 한 것으로 보여야 한다: %+v", food)
		}
	}

	if code, _ := bucketRequest(t, a, me, http.MethodDelete, sushi.ID, ""); code != http.StatusNoContent {
		t.Fatalf("버킷리스트를 지우지 못했다: %d", code)
	}
	foods = listedFoods(t, a, me)
	if len(foods) != 2 || foods[0].Name != "스시" || foods[0].Bucket != nil {
		t.Fatalf("버킷리스트를 지워도 음식은 남고 이은 것만 풀려야 한다: %+v", foods)
	}

	if _, err := a.DB.Exec(ctx, `delete from food_items where name = '라멘'`); err != nil {
		t.Fatal(err)
	}
	code, kept := bucketRequest(t, a, me, http.MethodPut, ramen.ID, `{"title":"후쿠오카 라멘 먹기","categories":["eat"]}`)
	if code != http.StatusOK || kept.Food != nil {
		t.Fatalf("음식을 지우면 버킷리스트는 남고 이은 것만 풀려야 한다: %d %+v", code, kept)
	}
}

func TestBucketShowsFoodEaten(t *testing.T) {
	a := newDBApp(t)
	me, partner := newTestCouple(t, a)
	listed := func() bucketItem {
		t.Helper()
		r := httptest.NewRequest(http.MethodGet, "/api/bucket", nil)
		r = r.WithContext(context.WithValue(r.Context(), core.CtxKey{}, partner))
		rec := httptest.NewRecorder()
		httpx.Handler(a.HandleListBucket).ServeHTTP(rec, r)
		var body struct {
			Items []bucketItem `json:"items"`
		}
		if err := json.Unmarshal(rec.Body.Bytes(), &body); err != nil || len(body.Items) != 1 {
			t.Fatalf("버킷리스트 목록을 읽지 못했다: %v %s", err, rec.Body)
		}
		return body.Items[0]
	}

	_, sushi := bucketRequest(t, a, me, http.MethodPost, "", `{"title":"일본에서 스시 먹기","categories":["eat"],"foodName":"스시"}`)
	if sushi.Food == nil || sushi.Food.EatenOn != nil || listed().Food.EatenOn != nil {
		t.Fatalf("아직 안 먹은 음식은 먹은 날이 비어 있어야 한다: %+v", sushi.Food)
	}
	if _, err := a.DB.Exec(context.Background(), `update food_items set eaten_on = '2026-12-03' where id::text = $1`, sushi.Food.ID); err != nil {
		t.Fatal(err)
	}
	if got := listed(); got.Food == nil || got.Food.EatenOn == nil || *got.Food.EatenOn != "2026-12-03" || got.DoneAt != nil {
		t.Fatalf("이은 음식을 먹으면 먹은 날이 보이고 버킷리스트 체크는 그대로여야 한다: %+v", got)
	}
}

func TestBucketPlacePlantsFlag(t *testing.T) {
	a := newDBApp(t)
	me, partner := newTestCouple(t, a)
	ctx := context.Background()
	flagsOf := func() []geo.MapFlag {
		t.Helper()
		flags, err := geo.MapFlagsOf(ctx, a.DB, partner)
		if err != nil {
			t.Fatal(err)
		}
		return flags
	}

	if code, _ := bucketRequest(t, a, me, http.MethodPost, "", `{"title":"남산 가기","categories":["do"],"place":{"label":"남산타워","address":"서울 용산구","lat":37.5512,"lng":126.9882}}`); code != http.StatusBadRequest {
		t.Fatalf("가기를 안 고르면 위치를 못 붙여야 한다: %d", code)
	}

	code, namsan := bucketRequest(t, a, me, http.MethodPost, "", `{"title":"남산 가기","categories":["go"],"place":{"label":"남산타워","address":"서울 용산구","lat":37.551234,"lng":126.988234}}`)
	if code != http.StatusCreated || namsan.Place == nil || namsan.Place.Label != "남산타워" || namsan.Place.Lat != 37.5512 || namsan.Place.Lng != 126.9882 {
		t.Fatalf("위치를 붙이면 깃발과 이어야 한다: %d %+v", code, namsan.Place)
	}
	flags := flagsOf()
	if len(flags) != 1 || flags[0].ID != namsan.Place.FlagID || !slices.Equal(flags[0].Marks, []string{"star"}) || flags[0].Bucket == nil || flags[0].Bucket.Title != "남산 가기" || flags[0].Mine {
		t.Fatalf("가보고 싶은 곳 깃발을 꽂고 버킷리스트를 달아야 한다: %+v", flags)
	}
	if flags[0].Bucket.Done {
		t.Fatalf("체크하기 전에는 이은 버킷리스트가 안 한 것으로 보여야 한다: %+v", flags[0].Bucket)
	}
	if code, _ := bucketRequest(t, a, partner, http.MethodPatch, namsan.ID, `{"done":true}`); code != http.StatusOK {
		t.Fatalf("체크하지 못했다: %d", code)
	}
	if flags = flagsOf(); !flags[0].Bucket.Done || !slices.Equal(flags[0].Marks, []string{"star"}) {
		t.Fatalf("체크하면 깃발 표시는 그대로 두고 이은 버킷리스트만 한 것으로 보여야 한다: %+v", flags)
	}
	if code, _ := bucketRequest(t, a, partner, http.MethodPatch, namsan.ID, `{"done":false}`); code != http.StatusOK {
		t.Fatalf("체크를 풀지 못했다: %d", code)
	}
	if flags = flagsOf(); flags[0].Bucket.Done {
		t.Fatalf("체크를 풀면 이은 버킷리스트도 안 한 것으로 돌아와야 한다: %+v", flags)
	}

	if _, err := a.DB.Exec(ctx, `insert into map_flags (couple_id, user_id, name, lat, lng) values ($1, $2, '한강', 37.52, 126.93)`, me.CoupleID, me.ID); err != nil {
		t.Fatal(err)
	}
	code, hangang := bucketRequest(t, a, partner, http.MethodPost, "", `{"title":"한강 피크닉","categories":["go","do"],"place":{"label":"여의도한강공원","address":"","lat":37.52,"lng":126.93}}`)
	if code != http.StatusCreated || hangang.Place == nil || hangang.Place.Label != "한강" {
		t.Fatalf("같은 자리에 꽂아 둔 깃발과 이어야 한다: %d %+v", code, hangang.Place)
	}
	if flags = flagsOf(); len(flags) != 2 {
		t.Fatalf("꽂아 둔 깃발이 있으면 새로 꽂지 않아야 한다: %+v", flags)
	}

	code, same := bucketRequest(t, a, me, http.MethodPut, namsan.ID, `{"title":"남산 케이블카 타기","categories":["go"],"place":{"label":"남산타워","address":"서울 용산구","lat":37.5512,"lng":126.9882}}`)
	if code != http.StatusOK || same.Place == nil || same.Place.FlagID != namsan.Place.FlagID || len(flagsOf()) != 2 {
		t.Fatalf("같은 자리를 다시 보내면 이은 깃발을 그대로 둬야 한다: %d %+v", code, same.Place)
	}
	code, untouched := bucketRequest(t, a, me, http.MethodPut, namsan.ID, `{"title":"남산 케이블카 타기","categories":["go"]}`)
	if code != http.StatusOK || untouched.Place == nil {
		t.Fatalf("place를 안 보내면 위치를 그대로 둬야 한다: %d %+v", code, untouched.Place)
	}

	code, moved := bucketRequest(t, a, me, http.MethodPut, namsan.ID, `{"title":"남산 케이블카 타기","categories":["go"],"place":{"label":"남산케이블카","address":"서울 중구","lat":37.5566,"lng":126.9838}}`)
	if code != http.StatusOK || moved.Place == nil || moved.Place.FlagID == namsan.Place.FlagID || moved.Place.Label != "남산케이블카" {
		t.Fatalf("다른 자리를 보내면 그 자리의 깃발과 이어야 한다: %d %+v", code, moved.Place)
	}
	if flags = flagsOf(); len(flags) != 3 || flags[0].Bucket != nil {
		t.Fatalf("위치를 바꿔도 먼저 꽂은 깃발은 남고 버킷리스트만 떼야 한다: %+v", flags)
	}

	code, removed := bucketRequest(t, a, me, http.MethodPut, namsan.ID, `{"title":"남산 케이블카 타기","categories":["go"],"place":null}`)
	if code != http.StatusOK || removed.Place != nil || len(flagsOf()) != 3 {
		t.Fatalf("null을 보내면 위치만 떼고 깃발은 남겨야 한다: %d %+v", code, removed.Place)
	}

	if _, err := a.DB.Exec(ctx, `delete from map_flags where id::text = $1`, hangang.Place.FlagID); err != nil {
		t.Fatal(err)
	}
	code, plucked := bucketRequest(t, a, partner, http.MethodPatch, hangang.ID, `{"done":true}`)
	if code != http.StatusOK || plucked.Place != nil || plucked.DoneAt == nil {
		t.Fatalf("깃발을 뽑으면 버킷리스트는 남고 위치만 없어져야 한다: %d %+v", code, plucked)
	}
}

func TestBucketPlaceFailsWhenFlagsAreFull(t *testing.T) {
	a := newDBApp(t)
	me, _ := newTestCouple(t, a)
	if _, err := a.DB.Exec(context.Background(), `insert into map_flags (couple_id, user_id, name, lat, lng) select $1, $2, 'f' || n, 35 + n * 0.01, 129 from generate_series(1, $3) n`, me.CoupleID, me.ID, geo.MapFlagsMax); err != nil {
		t.Fatal(err)
	}
	code, _ := bucketRequest(t, a, me, http.MethodPost, "", `{"title":"제주 가기","categories":["go"],"place":{"label":"제주공항","address":"","lat":33.5104,"lng":126.4914}}`)
	if code != http.StatusConflict {
		t.Fatalf("깃발이 꽉 차면 409여야 한다: %d", code)
	}
	var count int
	if err := a.DB.QueryRow(context.Background(), `select count(*) from bucket_items`).Scan(&count); err != nil || count != 0 {
		t.Fatalf("깃발을 못 꽂았으면 버킷리스트도 담지 않아야 한다: %d %v", count, err)
	}
}

func TestCleanBucketCategories(t *testing.T) {
	got, err := core.CleanCategories([]string{"do", "eat", "do"}, bucketCategories)
	if err != nil || !slices.Equal(got, []string{"eat", "do"}) {
		t.Fatalf("cleanBucketCategories = %v, %v", got, err)
	}
	if got, err := core.CleanCategories(nil, bucketCategories); err != nil || got == nil || len(got) != 0 {
		t.Fatalf("빈 카테고리는 빈 배열이어야 합니다: %v, %v", got, err)
	}
	if _, err := core.CleanCategories([]string{"sleep"}, bucketCategories); err == nil {
		t.Fatal("모르는 카테고리를 받아들였습니다")
	}
}

func TestPushKindsIncludeBucket(t *testing.T) {
	if !slices.Contains(core.PushKinds, core.PushBucket) {
		t.Fatal("pushKinds에 bucket이 없습니다")
	}
}

func TestBucketUpdateLinksFood(t *testing.T) {
	a := newDBApp(t)
	me, partner := newTestCouple(t, a)

	_, ramen := bucketRequest(t, a, me, http.MethodPost, "", `{"title":"후쿠오카 라멘 먹기","categories":["eat"]}`)
	code, kept := bucketRequest(t, a, partner, http.MethodPut, ramen.ID, `{"title":"후쿠오카에서 라멘 먹기","categories":["eat"]}`)
	if code != http.StatusOK || kept.Title != "후쿠오카에서 라멘 먹기" || kept.Food != nil || kept.FoodAdded != nil {
		t.Fatalf("foodName 없이 고치면 먹도감을 건드리지 않아야 한다: %d %+v", code, kept)
	}

	code, linked := bucketRequest(t, a, partner, http.MethodPut, ramen.ID, `{"title":"후쿠오카에서 라멘 먹기","categories":["eat"],"foodName":"라멘"}`)
	if code != http.StatusOK || linked.FoodAdded == nil || !*linked.FoodAdded || linked.Food == nil || linked.Food.Name != "라멘" {
		t.Fatalf("고칠 때도 먹도감에 담고 이어야 한다: %d %+v", code, linked)
	}
	if foods := listedFoods(t, a, me); len(foods) != 1 || foods[0].Bucket == nil || foods[0].Bucket.ID != ramen.ID {
		t.Fatalf("먹도감 음식에 이은 버킷리스트가 보여야 한다: %+v", foods)
	}

	code, again := bucketRequest(t, a, me, http.MethodPut, ramen.ID, `{"title":"후쿠오카에서 라멘 먹기","categories":["eat"],"foodName":"돈코츠 라멘"}`)
	if code != http.StatusOK || again.FoodAdded != nil || again.Food == nil || again.Food.Name != "라멘" {
		t.Fatalf("이미 이은 음식은 바꿔 잇지 않아야 한다: %d %+v", code, again)
	}
	if foods := listedFoods(t, a, me); len(foods) != 1 {
		t.Fatalf("이미 이은 버킷리스트는 음식을 새로 담지 않아야 한다: %+v", foods)
	}

	_, other := bucketRequest(t, a, me, http.MethodPost, "", `{"title":"라멘 맛집 도장깨기","categories":["eat"]}`)
	code, taken := bucketRequest(t, a, me, http.MethodPut, other.ID, `{"title":"라멘 맛집 도장깨기","categories":["eat"],"foodName":"라멘"}`)
	if code != http.StatusOK || taken.FoodAdded == nil || *taken.FoodAdded || taken.Food != nil {
		t.Fatalf("다른 버킷리스트와 이은 음식은 잇지 않아야 한다: %d %+v", code, taken)
	}

	if code, _ := bucketRequest(t, a, me, http.MethodPut, other.ID, `{"title":"라멘 맛집 도장깨기","categories":["do"],"foodName":"츠케멘"}`); code != http.StatusBadRequest {
		t.Fatalf("먹기를 끈 버킷리스트는 먹도감에 담지 못해야 한다: %d", code)
	}
}

func TestBucketDoneRestore(t *testing.T) {
	a := newDBApp(t)
	me, partner := newTestCouple(t, a)
	ctx := context.Background()
	doneNotes := func() int {
		t.Helper()
		a.Notifying.Wait()
		var n int
		if err := a.DB.QueryRow(ctx, `select count(*) from inbox_items where title like '%이뤘어요'`).Scan(&n); err != nil {
			t.Fatal(err)
		}
		return n
	}
	restore := func(u core.User, id string, doneAt time.Time, doneBy string) (int, bucketSaved) {
		t.Helper()
		return bucketRequest(t, a, u, http.MethodPatch, id, fmt.Sprintf(`{"done":true,"doneAt":%q,"doneBy":%q}`, doneAt.Format(time.RFC3339Nano), doneBy))
	}

	_, item := bucketRequest(t, a, me, http.MethodPost, "", `{"title":"한라산 오르기","categories":["do"]}`)
	_, done := bucketRequest(t, a, partner, http.MethodPatch, item.ID, `{"done":true}`)
	if done.DoneAt == nil || done.DoneBy == nil || *done.DoneBy != partner.ID || doneNotes() != 1 {
		t.Fatalf("체크한 사람과 때를 적고 한 번 알려야 한다: %+v", done.bucketItem)
	}
	if _, undone := bucketRequest(t, a, me, http.MethodPatch, item.ID, `{"done":false}`); undone.DoneAt != nil || undone.DoneBy != nil {
		t.Fatalf("체크를 풀면 때와 사람을 비워야 한다: %+v", undone.bucketItem)
	}

	code, restored := restore(me, item.ID, *done.DoneAt, partner.ID)
	if code != http.StatusOK || restored.DoneAt == nil || !restored.DoneAt.Equal(*done.DoneAt) || restored.DoneBy == nil || *restored.DoneBy != partner.ID {
		t.Fatalf("되돌리면 풀기 전의 때와 사람을 그대로 적어야 한다: %d %+v", code, restored.bucketItem)
	}
	if n := doneNotes(); n != 1 {
		t.Fatalf("되돌릴 때는 이뤘다고 다시 알리지 않아야 한다: %d", n)
	}

	bucketRequest(t, a, me, http.MethodPatch, item.ID, `{"done":false}`)
	_, again := bucketRequest(t, a, me, http.MethodPatch, item.ID, `{"done":true}`)
	if code, kept := restore(partner, item.ID, *done.DoneAt, partner.ID); code != http.StatusOK || !kept.DoneAt.Equal(*again.DoneAt) || *kept.DoneBy != me.ID {
		t.Fatalf("그사이 다시 체크했으면 그 기록을 그대로 둬야 한다: %d %+v", code, kept.bucketItem)
	}

	bucketRequest(t, a, me, http.MethodPatch, item.ID, `{"done":false}`)
	stranger := newTestUser(t, a)
	if code, _ := restore(me, item.ID, *done.DoneAt, stranger.ID); code != http.StatusBadRequest {
		t.Fatalf("커플이 아닌 사람으로는 되돌리지 못해야 한다: %d", code)
	}
	if code, _ := restore(me, item.ID, time.Now().Add(time.Hour), me.ID); code != http.StatusBadRequest {
		t.Fatalf("앞날로는 되돌리지 못해야 한다: %d", code)
	}
}
