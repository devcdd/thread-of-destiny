package bucket

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"image"
	"image/jpeg"
	"net/http"
	"net/http/httptest"
	"os"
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

	var photoID string
	if err := a.DB.QueryRow(ctx, `update bucket_items set photo_id = gen_random_uuid() where id::text = $1 returning photo_id::text`, sushi.ID).Scan(&photoID); err != nil {
		t.Fatal(err)
	}
	if got := listedFoods(t, a, me)[0].Bucket.ThumbURL; foods[0].Bucket.ThumbURL != "" || got != "/api/photos/"+photoID+"_thumb.jpg" {
		t.Fatalf("이은 버킷리스트에 사진이 있을 때만 썸네일이 와야 한다: %q", got)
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

func TestBucketFoodTakesNextNumber(t *testing.T) {
	a := newDBApp(t)
	me, partner := newTestCouple(t, a)
	bucketRequest(t, a, me, http.MethodPost, "", `{"title":"일본에서 스시 먹기","categories":["eat"],"foodName":"스시"}`)
	bucketRequest(t, a, partner, http.MethodPost, "", `{"title":"오마카세 가 보기","categories":["eat"],"foodName":"스 시"}`)
	bucketRequest(t, a, me, http.MethodPost, "", `{"title":"후쿠오카 라멘 먹기","categories":["eat"],"foodName":"라멘"}`)
	foods := listedFoods(t, a, me)
	if len(foods) != 2 || foods[0].No != 1 || foods[1].No != 2 {
		t.Fatalf("이미 있는 음식을 이을 때는 번호를 쓰지 않아야 한다: %+v", foods)
	}
}

func TestBucketFoodCategories(t *testing.T) {
	a := newDBApp(t)
	me, partner := newTestCouple(t, a)
	stranger, _ := newTestCouple(t, a)
	ctx := context.Background()
	category := func(u core.User, name string) (id string) {
		t.Helper()
		if err := a.DB.QueryRow(ctx, `insert into food_categories (couple_id, name) values ($1, $2) returning id::text`, u.CoupleID, name).Scan(&id); err != nil {
			t.Fatal(err)
		}
		return id
	}
	late, notMine := category(me, "야식"), category(stranger, "혼밥")

	bucketRequest(t, a, me, http.MethodPost, "", `{"title":"치맥하기","categories":["eat"],"foodName":"치킨","foodCategories":["`+late+`","western","korean","`+notMine+`","없는 것"]}`)
	if foods := listedFoods(t, a, partner); len(foods) != 1 || !slices.Equal(foods[0].Categories, []string{"korean", "western", late}) {
		t.Fatalf("고른 카테고리를 단 채로 먹도감에 들어가야 한다: %+v", foods)
	}
	// 이미 있는 음식의 카테고리는 바꾸지 않는다.
	bucketRequest(t, a, me, http.MethodPost, "", `{"title":"치킨 또 먹기","categories":["eat"],"foodName":"치킨","foodCategories":["dessert"]}`)
	if foods := listedFoods(t, a, partner); len(foods) != 1 || slices.Contains(foods[0].Categories, "dessert") {
		t.Fatalf("있던 음식의 카테고리는 그대로여야 한다: %+v", foods)
	}

	_, plain := bucketRequest(t, a, me, http.MethodPost, "", `{"title":"포장마차 가기","categories":["eat"]}`)
	bucketRequest(t, a, me, http.MethodPut, plain.ID, `{"title":"포장마차 가기","categories":["eat"],"foodName":"어묵","foodCategories":["korean"]}`)
	if foods := listedFoods(t, a, me); len(foods) != 2 || !slices.Equal(foods[1].Categories, []string{"korean"}) {
		t.Fatalf("고칠 때 담는 음식에도 카테고리를 달아야 한다: %+v", foods)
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
	if len(flags) != 1 || flags[0].ID != namsan.Place.FlagID || !slices.Equal(flags[0].Marks, []string{"star"}) || len(flags[0].Buckets) != 1 || flags[0].Buckets[0].Title != "남산 가기" || flags[0].Mine {
		t.Fatalf("가보고 싶은 곳 깃발을 꽂고 버킷리스트를 달아야 한다: %+v", flags)
	}
	if flags[0].Buckets[0].Done {
		t.Fatalf("체크하기 전에는 이은 버킷리스트가 안 한 것으로 보여야 한다: %+v", flags[0].Buckets)
	}
	if code, _ := bucketRequest(t, a, partner, http.MethodPatch, namsan.ID, `{"done":true}`); code != http.StatusOK {
		t.Fatalf("체크하지 못했다: %d", code)
	}
	if flags = flagsOf(); !flags[0].Buckets[0].Done || !slices.Equal(flags[0].Marks, []string{"star"}) {
		t.Fatalf("체크하면 깃발 표시는 그대로 두고 이은 버킷리스트만 한 것으로 보여야 한다: %+v", flags)
	}
	if code, _ := bucketRequest(t, a, partner, http.MethodPatch, namsan.ID, `{"done":false}`); code != http.StatusOK {
		t.Fatalf("체크를 풀지 못했다: %d", code)
	}
	if flags = flagsOf(); flags[0].Buckets[0].Done {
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
	code, ramen := bucketRequest(t, a, me, http.MethodPost, "", `{"title":"한강 라면 먹기","categories":["go"],"place":{"label":"한강 편의점","address":"","lat":37.52,"lng":126.93}}`)
	if code != http.StatusCreated || ramen.Place == nil || ramen.Place.FlagID != hangang.Place.FlagID || ramen.Place.Label != "한강" {
		t.Fatalf("다른 버킷리스트와 이은 깃발 자리를 또 고르면 그 깃발에 같이 이어야 한다: %d %+v", code, ramen.Place)
	}
	if flags = flagsOf(); len(flags) != 2 || len(flags[1].Buckets) != 2 || flags[1].Buckets[0].ID != hangang.ID || flags[1].Buckets[1].ID != ramen.ID {
		t.Fatalf("깃발 하나가 이은 버킷리스트를 담은 순서로 모두 들어야 한다: %+v", flags)
	}
	if code, _ := bucketRequest(t, a, me, http.MethodPatch, ramen.ID, `{"done":true}`); code != http.StatusOK {
		t.Fatalf("체크하지 못했다: %d", code)
	}
	if flags = flagsOf(); flags[1].Buckets[0].Done || !flags[1].Buckets[1].Done {
		t.Fatalf("체크한 버킷리스트만 한 것으로 보여야 한다: %+v", flags[1].Buckets)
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
	if flags = flagsOf(); len(flags) != 3 || len(flags[0].Buckets) != 0 {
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
	if code, also := bucketRequest(t, a, partner, http.MethodPatch, ramen.ID, `{"done":true}`); code != http.StatusOK || also.Place != nil {
		t.Fatalf("같은 깃발에 이은 다른 버킷리스트도 위치만 없어져야 한다: %d %+v", code, also)
	}
}

func TestBucketPlaceGoesToFood(t *testing.T) {
	a := newDBApp(t)
	me, partner := newTestCouple(t, a)
	ctx := context.Background()
	placeOf := func(name string) *core.PickedPlace {
		t.Helper()
		for _, food := range listedFoods(t, a, partner) {
			if food.Name == name {
				return food.Place
			}
		}
		t.Fatalf("먹도감에 %s가 없다", name)
		return nil
	}
	const seongsu = `{"label":"성수 베이커리","address":"서울 성동구","lat":37.5446,"lng":127.0559}`

	code, bread := bucketRequest(t, a, me, http.MethodPost, "", `{"title":"성수동 소금빵 먹기","categories":["eat","go"],"foodName":"소금빵","place":`+seongsu+`}`)
	if code != http.StatusCreated || bread.Place == nil || bread.Food == nil {
		t.Fatalf("음식과 깃발을 같이 이어야 한다: %d %+v", code, bread)
	}
	if p := placeOf("소금빵"); p == nil || p.Label != "성수 베이커리" || p.Address != "서울 성동구" || p.Lat != 37.5446 || p.Lng != 127.0559 {
		t.Fatalf("새로 담는 음식에 갈 곳을 먹으러 갈 곳으로 넣어야 한다: %+v", p)
	}

	if _, err := a.DB.Exec(ctx, `insert into food_items (couple_id, author_id, name, map_hidden) values ($1, $2, '라멘', true)`, me.CoupleID, me.ID); err != nil {
		t.Fatal(err)
	}
	if _, err := a.DB.Exec(ctx, `insert into food_items (couple_id, author_id, name, place_label, place_address, place_lat, place_lng)
		values ($1, $2, '냉면', '을지면옥', '서울 중구', 37.5667, 126.9912)`, me.CoupleID, me.ID); err != nil {
		t.Fatal(err)
	}
	const fukuoka = `{"label":"이치란 본점","address":"","lat":33.5931,"lng":130.4046}`
	if code, _ := bucketRequest(t, a, me, http.MethodPost, "", `{"title":"후쿠오카 라멘 먹기","categories":["eat","go"],"foodName":"라멘","place":`+fukuoka+`}`); code != http.StatusCreated {
		t.Fatalf("담지 못했다: %d", code)
	}
	if p := placeOf("라멘"); p == nil || p.Label != "이치란 본점" {
		t.Fatalf("장소가 없던 음식에는 갈 곳을 넣어야 한다: %+v", p)
	}
	var hidden bool
	if err := a.DB.QueryRow(ctx, `select map_hidden from food_items where name = '라멘'`).Scan(&hidden); err != nil || hidden {
		t.Fatalf("갈 곳을 넣은 음식은 지도에 보여야 한다: %v %v", hidden, err)
	}
	if code, _ := bucketRequest(t, a, me, http.MethodPost, "", `{"title":"평양 가서 냉면 먹기","categories":["eat","go"],"foodName":"냉면","place":`+fukuoka+`}`); code != http.StatusCreated {
		t.Fatalf("담지 못했다: %d", code)
	}
	if p := placeOf("냉면"); p == nil || p.Label != "을지면옥" {
		t.Fatalf("이미 장소가 있는 음식은 바꾸지 않아야 한다: %+v", p)
	}

	if _, err := a.DB.Exec(ctx, `update food_items set place_label = null, place_address = null, place_lat = null, place_lng = null where name = '소금빵'`); err != nil {
		t.Fatal(err)
	}
	if code, taken := bucketRequest(t, a, partner, http.MethodPost, "", `{"title":"소금빵 맛집 도장깨기","categories":["eat","go"],"foodName":"소금빵","place":`+fukuoka+`}`); code != http.StatusCreated || taken.Food != nil {
		t.Fatalf("다른 버킷리스트와 이은 음식은 잇지 않아야 한다: %d %+v", code, taken)
	}
	if p := placeOf("소금빵"); p != nil {
		t.Fatalf("잇지 않은 음식에는 갈 곳을 넣지 않아야 한다: %+v", p)
	}

	_, cake := bucketRequest(t, a, me, http.MethodPost, "", `{"title":"연남동 케이크 먹기","categories":["eat","go"],"place":{"label":"연남 케이크","address":"서울 마포구","lat":37.5627,"lng":126.9255}}`)
	code, linked := bucketRequest(t, a, partner, http.MethodPut, cake.ID, `{"title":"연남동 케이크 먹기","categories":["eat","go"],"foodName":"케이크"}`)
	if code != http.StatusOK || linked.Food == nil || linked.Place == nil {
		t.Fatalf("고칠 때도 음식을 이어야 한다: %d %+v", code, linked)
	}
	if p := placeOf("케이크"); p == nil || p.Label != "연남 케이크" || p.Lat != 37.5627 {
		t.Fatalf("place를 안 보내고 음식을 이으면 붙여 둔 위치를 먹으러 갈 곳으로 넣어야 한다: %+v", p)
	}

	_, pasta := bucketRequest(t, a, me, http.MethodPost, "", `{"title":"파스타 먹기","categories":["eat","go"],"place":{"label":"파스타집","address":"","lat":37.51,"lng":127.01}}`)
	if code, _ := bucketRequest(t, a, me, http.MethodPut, pasta.ID, `{"title":"파스타 먹기","categories":["eat"],"foodName":"파스타","place":null}`); code != http.StatusOK {
		t.Fatalf("고치지 못했다: %d", code)
	}
	if p := placeOf("파스타"); p != nil {
		t.Fatalf("위치를 떼면서 이은 음식에는 장소를 넣지 않아야 한다: %+v", p)
	}

	_, pizza := bucketRequest(t, a, me, http.MethodPost, "", `{"title":"피자 먹기","categories":["eat","go"],"place":{"label":"피자집","address":"","lat":37.52,"lng":127.02}}`)
	if _, err := a.DB.Exec(ctx, `update map_flags set hidden = true where id::text = $1`, pizza.Place.FlagID); err != nil {
		t.Fatal(err)
	}
	if code, _ := bucketRequest(t, a, me, http.MethodPut, pizza.ID, `{"title":"피자 먹기","categories":["eat","go"],"foodName":"피자"}`); code != http.StatusOK {
		t.Fatalf("고치지 못했다: %d", code)
	}
	if p := placeOf("피자"); p != nil {
		t.Fatalf("지도에서 뽑은 깃발의 자리는 음식에 넣지 않아야 한다: %+v", p)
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
	if _, err := a.DB.Exec(context.Background(), `insert into map_flags (couple_id, user_id, name, lat, lng, hidden) values ($1, $2, '뽑아 둔 깃발', 33.5104, 126.4914, true)`, me.CoupleID, me.ID); err != nil {
		t.Fatal(err)
	}
	if code, _ := bucketRequest(t, a, me, http.MethodPost, "", `{"title":"제주 가기","categories":["go"],"place":{"label":"제주공항","address":"","lat":33.5104,"lng":126.4914}}`); code != http.StatusConflict {
		t.Fatalf("깃발이 꽉 차면 뽑아 둔 깃발도 다시 띄우지 못해야 한다: %d", code)
	}
	var count int
	if err := a.DB.QueryRow(context.Background(), `select count(*) from bucket_items`).Scan(&count); err != nil || count != 0 {
		t.Fatalf("깃발을 못 꽂았으면 버킷리스트도 담지 않아야 한다: %d %v", count, err)
	}
	me.PremiumLevel = core.LevelSuper
	if code, saved := bucketRequest(t, a, me, http.MethodPost, "", `{"title":"제주 가기","categories":["go"],"place":{"label":"제주공항","address":"","lat":33.5104,"lng":126.4914}}`); code != http.StatusCreated && code != http.StatusOK || saved.Place == nil {
		t.Fatalf("슈퍼 프리미엄은 깃발이 꽉 차도 위치를 붙여 담을 수 있어야 한다: %d %+v", code, saved.Place)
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
		flushPushes(a, me)
		flushPushes(a, partner)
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
	uncheck := func(doneAt time.Time) (int, bucketSaved) {
		t.Helper()
		return bucketRequest(t, a, me, http.MethodPatch, item.ID, fmt.Sprintf(`{"done":false,"doneAt":%q}`, doneAt.Format(time.RFC3339Nano)))
	}
	if code, _ := uncheck(done.DoneAt.Add(-24 * time.Hour)); code != http.StatusConflict {
		t.Fatalf("화면에 보이던 때와 다른 때가 적혀 있으면 지우지 않아야 한다: %d", code)
	}
	if code, undone := uncheck(*done.DoneAt); code != http.StatusOK || undone.DoneAt != nil || undone.DoneBy != nil {
		t.Fatalf("체크를 풀면 때와 사람을 비워야 한다: %d %+v", code, undone.bucketItem)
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

func TestBucketUpdateConflict(t *testing.T) {
	a := newDBApp(t)
	me, partner := newTestCouple(t, a)
	_, opened := bucketRequest(t, a, me, http.MethodPost, "", `{"title":"한라산 오르기","categories":["do"]}`)
	update := func(title string, base time.Time) (int, bucketSaved) {
		t.Helper()
		return bucketRequest(t, a, me, http.MethodPut, opened.ID, fmt.Sprintf(`{"title":%q,"categories":["do"],"baseUpdatedAt":%q}`, title, base.Format(time.RFC3339Nano)))
	}

	_, renamed := bucketRequest(t, a, partner, http.MethodPut, opened.ID, `{"title":"한라산 영실 코스","categories":["do"]}`)
	if renamed.Title != "한라산 영실 코스" || !renamed.UpdatedAt.After(opened.UpdatedAt) {
		t.Fatalf("baseUpdatedAt을 안 보내는 예전 화면은 지금처럼 저장돼야 한다: %+v", renamed.bucketItem)
	}
	if code, _ := update("한라산 백록담", opened.UpdatedAt); code != http.StatusConflict {
		t.Fatalf("창을 연 뒤에 상대가 고쳤으면 막아야 한다: %d", code)
	}
	_, checked := bucketRequest(t, a, partner, http.MethodPatch, opened.ID, `{"done":true}`)
	if checked.Title != "한라산 영실 코스" {
		t.Fatalf("막은 저장이 상대가 고친 제목을 바꾸면 안 된다: %+v", checked.bucketItem)
	}
	if code, _ := update("한라산 백록담", renamed.UpdatedAt); code != http.StatusConflict {
		t.Fatalf("창을 연 뒤에 상대가 체크했으면 막아야 한다: %d", code)
	}
	if code, saved := update("한라산 백록담", checked.UpdatedAt); code != http.StatusOK || saved.Title != "한라산 백록담" || saved.DoneAt == nil {
		t.Fatalf("그사이 바뀌지 않았으면 저장돼야 한다: %d %+v", code, saved.bucketItem)
	}
}

func TestBucketDoneDayAndMemo(t *testing.T) {
	a := newDBApp(t)
	me, partner := newTestCouple(t, a)
	today := core.FormatDay(core.DayOf(a.Now()))
	dayOf := func(item bucketSaved) string {
		t.Helper()
		if item.DoneAt == nil {
			return ""
		}
		return core.FormatDay(core.DayOf(*item.DoneAt))
	}

	_, item := bucketRequest(t, a, me, http.MethodPost, "", `{"title":"한라산 오르기","categories":["do"],"memo":" 영실  코스로\n"}`)
	if item.Memo != "영실 코스로" {
		t.Fatalf("메모를 한 줄로 다듬어야 한다: %q", item.Memo)
	}
	if code, _ := bucketRequest(t, a, me, http.MethodPut, item.ID, `{"title":"한라산 오르기","categories":["do"],"memo":"`+strings.Repeat("가", bucketMemoMaxRunes+1)+`"}`); code != http.StatusBadRequest {
		t.Fatalf("너무 긴 메모는 막아야 한다: %d", code)
	}
	if _, wish := bucketRequest(t, a, me, http.MethodPut, item.ID, `{"title":"한라산 오르기","categories":["do"],"doneOn":"2026-05-06"}`); wish.DoneAt != nil || wish.Memo != "영실 코스로" {
		t.Fatalf("안 이룬 것은 고쳐도 이룬 것이 되지 않고, 메모를 안 보내면 그대로 둬야 한다: %+v", wish.bucketItem)
	}

	_, done := bucketRequest(t, a, partner, http.MethodPatch, item.ID, `{"done":true,"doneOn":"2026-05-06","memo":"구름 위를 걸음"}`)
	if dayOf(done) != "2026-05-06" || *done.DoneBy != partner.ID || done.Memo != "구름 위를 걸음" {
		t.Fatalf("고른 날과 메모를 적어야 한다: %+v", done.bucketItem)
	}
	_, moved := bucketRequest(t, a, me, http.MethodPut, item.ID, `{"title":"한라산 오르기","categories":["do"],"doneOn":"2026-05-07"}`)
	if dayOf(moved) != "2026-05-07" || *moved.DoneBy != partner.ID || moved.Memo != "구름 위를 걸음" {
		t.Fatalf("이룬 날을 고쳐도 체크한 사람은 그대로여야 한다: %+v", moved.bucketItem)
	}
	_, undone := bucketRequest(t, a, partner, http.MethodPatch, item.ID, fmt.Sprintf(`{"done":false,"doneAt":%q,"memo":"영실 코스로"}`, moved.DoneAt.Format(time.RFC3339Nano)))
	if undone.DoneAt != nil || undone.Memo != "영실 코스로" {
		t.Fatalf("체크하면서 적은 메모도 같이 되돌릴 수 있어야 한다: %+v", undone.bucketItem)
	}

	_, now := bucketRequest(t, a, me, http.MethodPatch, item.ID, `{"done":true,"doneOn":"`+today+`"}`)
	if now.DoneAt == nil || a.Now().Sub(*now.DoneAt).Abs() > time.Minute || now.Memo != "영실 코스로" {
		t.Fatalf("오늘 이뤘으면 지금으로 적어야 한다: %+v", now.bucketItem)
	}
	if _, same := bucketRequest(t, a, me, http.MethodPut, item.ID, `{"title":"한라산 오르기","categories":["do"],"doneOn":"`+today+`"}`); !same.DoneAt.Equal(*now.DoneAt) {
		t.Fatalf("이룬 날이 그대로면 이룬 때를 바꾸지 않아야 한다: %v %v", same.DoneAt, now.DoneAt)
	}
	for method, body := range map[string]string{
		http.MethodPatch: `{"done":true,"doneOn":"2999-01-01"}`,
		http.MethodPut:   `{"title":"한라산 오르기","categories":["do"],"doneOn":"2999-01-01"}`,
	} {
		if code, _ := bucketRequest(t, a, me, method, item.ID, body); code != http.StatusBadRequest {
			t.Fatalf("앞날은 이룬 날로 적지 못해야 한다: %s %d", method, code)
		}
	}
}

func TestBucketPhoto(t *testing.T) {
	a := newDBApp(t)
	me, partner := newTestCouple(t, a)
	stranger, _ := newTestCouple(t, a)
	_, item := bucketRequest(t, a, me, http.MethodPost, "", `{"title":"한라산 오르기","categories":["do"]}`)
	var jpg bytes.Buffer
	if err := jpeg.Encode(&jpg, image.NewRGBA(image.Rect(0, 0, 20, 30)), nil); err != nil {
		t.Fatal(err)
	}
	send := func(h httpx.Handler, u core.User, method string) (int, bucketItem) {
		t.Helper()
		r := httptest.NewRequest(method, "/", bytes.NewReader(jpg.Bytes()))
		r.SetPathValue("id", item.ID)
		rec := httptest.NewRecorder()
		h.ServeHTTP(rec, r.WithContext(context.WithValue(r.Context(), core.CtxKey{}, u)))
		var got bucketItem
		if rec.Code == http.StatusOK {
			if err := json.Unmarshal(rec.Body.Bytes(), &got); err != nil {
				t.Fatal(err)
			}
		}
		return rec.Code, got
	}
	files := func() []string {
		t.Helper()
		entries, err := os.ReadDir(a.Cfg.PhotoDir)
		if err != nil {
			t.Fatal(err)
		}
		var names []string
		for _, e := range entries {
			names = append(names, e.Name())
		}
		return names
	}

	code, first := send(a.HandlePutBucketPhoto, me, http.MethodPost)
	if code != http.StatusOK || first.Photo == nil || first.Photo.Width != 20 || first.Photo.Height != 30 || !first.UpdatedAt.After(item.UpdatedAt) {
		t.Fatalf("사진을 올려야 한다: %d %+v", code, first)
	}
	_, second := send(a.HandlePutBucketPhoto, partner, http.MethodPost)
	if want := []string{second.Photo.ID + ".jpg", second.Photo.ID + "_thumb.jpg"}; second.Photo.ID == first.Photo.ID || !slices.Equal(files(), want) {
		t.Fatalf("바꾸면 앞 사진 파일은 지워야 한다: %v, want %v", files(), want)
	}
	for method, h := range map[string]httpx.Handler{http.MethodPost: a.HandlePutBucketPhoto, http.MethodDelete: a.HandleDeleteBucketPhoto} {
		if code, _ := send(h, stranger, method); code != http.StatusNotFound || len(files()) != 2 {
			t.Fatalf("다른 커플의 사진은 건드리지 못해야 한다: %s %d %v", method, code, files())
		}
	}
	if code, removed := send(a.HandleDeleteBucketPhoto, me, http.MethodDelete); code != http.StatusOK || removed.Photo != nil || len(files()) != 0 {
		t.Fatalf("사진을 지우면 파일도 지워야 한다: %d %+v %v", code, removed.Photo, files())
	}

	send(a.HandlePutBucketPhoto, me, http.MethodPost)
	if code, _ := bucketRequest(t, a, me, http.MethodDelete, item.ID, ""); code != http.StatusNoContent || len(files()) != 0 {
		t.Fatalf("버킷리스트를 지우면 사진 파일도 지워야 한다: %d %v", code, files())
	}
}

func TestBucketNotesPointAtItem(t *testing.T) {
	a := newDBApp(t)
	me, partner := newTestCouple(t, a)
	ctx := context.Background()

	code, item := bucketRequest(t, a, me, http.MethodPost, "", `{"title":"마라탕 먹으러 가기","categories":["eat"],"foodName":"마라탕"}`)
	if code != http.StatusCreated || item.Food == nil {
		t.Fatalf("먹도감에도 담는 버킷리스트: %d %+v", code, item)
	}
	flushPushes(a, me)
	if code, _ := bucketRequest(t, a, me, http.MethodPatch, item.ID, `{"done":true}`); code != http.StatusOK {
		t.Fatalf("체크: %d", code)
	}
	flushPushes(a, me)

	var kinds, paths []string
	if err := a.DB.QueryRow(ctx, `select array_agg(kind), array_agg(path) from inbox_items where user_id = $1`,
		partner.ID).Scan(&kinds, &paths); err != nil {
		t.Fatal(err)
	}
	want := "/gifts/bucket?item=" + item.ID
	if !slices.Equal(kinds, []string{core.PushBucket, core.PushBucket}) || !slices.Equal(paths, []string{want, want}) {
		t.Fatalf("먹도감에 같이 담아도 버킷리스트 알림만 가고, 등록과 체크 알림 모두 그 항목을 가리켜야 한다: %v %v", kinds, paths)
	}
}
