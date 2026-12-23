package server

import (
	"context"
	"net/http"
	"reflect"
	"testing"

	"thread-of-destiny/server/internal/httpx"
)

func TestPullPlaceKeepsLinkedPlaces(t *testing.T) {
	a := newDBApp(t)
	me, partner := newTestCouple(t, a)

	code, saved := bucketRequest(t, a, me, http.MethodPost, "", `{"title":"남산 가기","categories":["go"],"place":{"label":"남산","address":"서울 중구","lat":37.5512,"lng":126.9882}}`)
	if code != http.StatusCreated || saved.Place == nil {
		t.Fatalf("위치를 붙인 버킷리스트를 넣지 못했다: %d %+v", code, saved)
	}
	flagID := saved.Place.FlagID

	if code := pullRequest(partner, "/api/map/flags/"+flagID, flagID, "", a.Geo.HandleRemoveFlag); code != http.StatusOK {
		t.Fatalf("버킷리스트 깃발을 뽑지 못했다: %d", code)
	}
	flags := flagsOf(t, a, me)
	if len(flags) != 1 || !flags[0].Hidden {
		t.Fatalf("버킷리스트 위치인 깃발은 지우지 않고 숨겨야 한다: %+v", flags)
	}
	if code := pullRequest(me, "", flagID, "", a.Geo.HandleRemoveFlag); code != http.StatusNotFound {
		t.Fatalf("이미 뽑은 깃발을 또 뽑으면 404여야 한다: %d", code)
	}

	// 숨긴 자리에 다시 꽂으면 새로 꽂지 않고 그 깃발을 띄운다. 그 뒤에 꽂은 내 깃발이 있어도 다시 띄운 깃발을 알려 준다.
	code, later := plantFlag(t, a, me, `{"name":"한강","lat":37.52,"lng":126.93}`)
	if code != http.StatusOK || later.FlagID == "" || later.FlagID == flagID || later.FlagID != later.Flags[len(later.Flags)-1].ID {
		t.Fatalf("새로 꽂으면 그 깃발의 id를 알려 줘야 한다: %d %+v", code, later)
	}
	code, shown := plantFlag(t, a, me, `{"name":"남산 타워","address":"서울 중구","lat":37.5512,"lng":126.9882}`)
	if code != http.StatusOK || shown.FlagID != flagID {
		t.Fatalf("숨긴 깃발을 다시 띄우면 그 깃발의 id를 알려 줘야 한다: %d %q", code, shown.FlagID)
	}
	if code := pullRequest(me, "", later.FlagID, "", a.Geo.HandleRemoveFlag); code != http.StatusOK {
		t.Fatal(code)
	}
	if flags := flagsOf(t, a, me); len(flags) != 2 || flags[0].Hidden || flags[0].Name != "남산 타워" || len(flags[0].Buckets) != 1 || !flags[1].Hidden {
		t.Fatalf("숨긴 깃발 자리에 꽂으면 그 깃발만 다시 떠야 한다: %+v", flags)
	}

	if code := pullRequest(me, "", flagID, "", a.Geo.HandleRemoveFlag); code != http.StatusOK {
		t.Fatal(code)
	}
	if code := pullRequest(me, "", flagID, "", a.Geo.HandleShowFlag); code != http.StatusNoContent || flagsOf(t, a, me)[0].Hidden {
		t.Fatalf("버킷리스트에서 다시 꽂지 못했다: %d", code)
	}

	// 버킷리스트를 지워도 뽑아 둔 깃발은 남아서 다시 꽂을 수 있다.
	pullRequest(me, "", flagID, "", a.Geo.HandleRemoveFlag)
	if code, _ := bucketRequest(t, a, me, http.MethodDelete, saved.ID, ""); code != http.StatusNoContent {
		t.Fatal(code)
	}
	if flags := flagsOf(t, a, me); len(flags) != 2 || !flags[0].Hidden || flags[0].Name != "남산 타워" || len(flags[0].Buckets) != 0 {
		t.Fatalf("버킷리스트를 지워도 뽑아 둔 깃발은 남아야 한다: %+v", flags)
	}
}

func TestPulledPlaceComesBackWhole(t *testing.T) {
	a := newDBApp(t)
	me, partner := newTestCouple(t, a)
	ctx := context.Background()

	code, planted := plantFlag(t, a, partner, `{"name":"첫 데이트","address":"서울 중구","lat":37.5667,"lng":126.9912,"color":"#c4697c","memo":"창가 자리에서 먹은 냉면","marks":["visited","heart"]}`)
	if code != http.StatusOK {
		t.Fatalf("깃발을 꽂지 못했다: %d", code)
	}
	if code, saved := bucketRequest(t, a, me, http.MethodPost, "", `{"title":"첫 데이트 다시 하기","categories":["go"],"place":{"label":"을지면옥","address":"서울 중구","lat":37.5667,"lng":126.9912}}`); code != http.StatusCreated || saved.Place == nil || saved.Place.FlagID != planted.FlagID {
		t.Fatalf("꽂아 둔 깃발에 버킷리스트를 잇지 못했다: %d %+v", code, saved)
	}
	var foodID, playID, scheduleID, schedulePlaceID string
	if err := a.DB.QueryRow(ctx, `insert into food_items (couple_id, author_id, name, memo, place_label, place_address, place_lat, place_lng)
		values ($1, $2, '평양냉면', '곱빼기', '을지면옥', '서울 중구', 37.5667, 126.9912) returning id::text`, me.CoupleID, me.ID).Scan(&foodID); err != nil {
		t.Fatal(err)
	}
	if err := a.DB.QueryRow(ctx, `insert into play_items (couple_id, author_id, title, category, place_label, place_address, place_lat, place_lng)
		values ($1, $2, '호프', 'movie', '을지면옥', '서울 중구', 37.5667, 126.9912) returning id::text`, me.CoupleID, me.ID).Scan(&playID); err != nil {
		t.Fatal(err)
	}
	if err := a.DB.QueryRow(ctx, `insert into schedules (couple_id, author_id, title, starts_on, ends_on, location)
		values ($1, $2, '냉면 먹기', '2026-12-24', '2026-12-24', '을지면옥') returning id::text`, me.CoupleID, me.ID).Scan(&scheduleID); err != nil {
		t.Fatal(err)
	}
	if err := a.DB.QueryRow(ctx, `insert into schedule_places (schedule_id, position, label, address, lat, lng)
		values ($1, 0, '을지면옥', '서울 중구', 37.5667, 126.9912) returning id::text`, scheduleID).Scan(&schedulePlaceID); err != nil {
		t.Fatal(err)
	}
	stored := func() string {
		t.Helper()
		var rows string
		if err := a.DB.QueryRow(ctx, `select jsonb_build_array(
				(select to_jsonb(g) from map_flags g where g.id::text = $1),
				(select to_jsonb(b) from bucket_items b where b.flag_id::text = $1),
				(select to_jsonb(f) from food_items f where f.id::text = $2),
				(select to_jsonb(p) from schedule_places p where p.id::text = $3),
				(select to_jsonb(y) from play_items y where y.id::text = $4))::text`, planted.FlagID, foodID, schedulePlaceID, playID).Scan(&rows); err != nil {
			t.Fatal(err)
		}
		return rows
	}
	before, seen := stored(), flagsOf(t, a, me)

	body := `{"flagId":"` + planted.FlagID + `","foodIds":["` + foodID + `"],"playIds":["` + playID + `"],"schedulePlaceIds":["` + schedulePlaceID + `"]}`
	if code := pullRequest(me, "/api/map/pull", "", body, a.Geo.HandlePullPlace); code != http.StatusOK {
		t.Fatalf("상대가 꽂은 자리를 뽑지 못했다: %d", code)
	}
	var foodHidden, playHidden, scheduleHidden bool
	if err := a.DB.QueryRow(ctx, `select f.map_hidden, y.map_hidden, p.map_hidden from food_items f, play_items y, schedule_places p
		where f.id::text = $1 and y.id::text = $2 and p.id::text = $3`, foodID, playID, schedulePlaceID).Scan(&foodHidden, &playHidden, &scheduleHidden); err != nil {
		t.Fatal(err)
	}
	if flags := flagsOf(t, a, partner); len(flags) != 1 || !flags[0].Hidden || flags[0].Memo != "창가 자리에서 먹은 냉면" || !foodHidden || !playHidden || !scheduleHidden {
		t.Fatalf("깃발과 음식, 놀도감 작품, 일정 장소를 지우지 않고 지도에서만 빼야 한다: food=%v play=%v schedule=%v %+v", foodHidden, playHidden, scheduleHidden, flags)
	}

	for _, show := range []struct {
		id      string
		handler httpx.Handler
	}{{planted.FlagID, a.Geo.HandleShowFlag}, {foodID, a.Geo.HandleShowFood}, {playID, a.Geo.HandleShowPlay}, {schedulePlaceID, a.Geo.HandleShowSchedulePlace}} {
		stranger, _ := newTestCouple(t, a)
		if code := pullRequest(stranger, "", show.id, "", show.handler); code != http.StatusNotFound {
			t.Fatalf("다른 커플이 뽑아 둔 것은 건드리지 못해야 한다: %d", code)
		}
		if code := pullRequest(me, "", show.id, "", show.handler); code != http.StatusNoContent {
			t.Fatalf("뽑아 둔 것을 다시 꽂지 못했다: %d", code)
		}
	}
	if after := stored(); after != before {
		t.Fatalf("다시 꽂으면 이름, 메모, 색, 표시, 꽂은 사람과 붙은 것이 모두 그대로여야 한다:\n%s\n%s", before, after)
	}
	if flags := flagsOf(t, a, me); !reflect.DeepEqual(flags, seen) {
		t.Fatalf("다시 꽂은 깃발이 뽑기 전과 다르게 보인다: %+v %+v", seen, flags)
	}
	if list := schedulePlaces(t, a, me); len(list) != 1 || list[0].Places[0].MapHidden {
		t.Fatalf("일정을 지도에 다시 꽂지 못했다: %+v", list)
	}
}

func TestPullFlagWithSeveralBuckets(t *testing.T) {
	a := newDBApp(t)
	me, partner := newTestCouple(t, a)
	place := `"place":{"label":"남산","address":"서울 중구","lat":37.5512,"lng":126.9882}`

	_, walk := bucketRequest(t, a, me, http.MethodPost, "", `{"title":"남산 걷기","categories":["go"],`+place+`}`)
	code, cable := bucketRequest(t, a, partner, http.MethodPost, "", `{"title":"케이블카 타기","categories":["go"],`+place+`}`)
	if code != http.StatusCreated || walk.Place == nil || cable.Place == nil || cable.Place.FlagID != walk.Place.FlagID {
		t.Fatalf("같은 자리의 버킷리스트는 깃발 하나에 이어야 한다: %d %+v %+v", code, walk.Place, cable.Place)
	}
	flagID := walk.Place.FlagID

	if code := pullRequest(me, "", flagID, "", a.Geo.HandleRemoveFlag); code != http.StatusOK {
		t.Fatalf("버킷리스트를 여럿 이은 깃발을 뽑지 못했다: %d", code)
	}
	if flags := flagsOf(t, a, me); len(flags) != 1 || !flags[0].Hidden || len(flags[0].Buckets) != 2 {
		t.Fatalf("뽑아도 이은 버킷리스트를 모두 단 채 숨겨야 한다: %+v", flags)
	}

	if code, _ := bucketRequest(t, a, me, http.MethodDelete, walk.ID, ""); code != http.StatusNoContent {
		t.Fatal(code)
	}
	if flags := flagsOf(t, a, me); len(flags) != 1 || !flags[0].Hidden || len(flags[0].Buckets) != 1 || flags[0].Buckets[0].ID != cable.ID {
		t.Fatalf("이은 버킷리스트가 남아 있으면 숨긴 깃발을 지우지 않아야 한다: %+v", flags)
	}

	code, night := bucketRequest(t, a, me, http.MethodPost, "", `{"title":"야경 보기","categories":["go"],`+place+`}`)
	if flags := flagsOf(t, a, me); code != http.StatusCreated || night.Place == nil || night.Place.FlagID != flagID || len(flags) != 1 || flags[0].Hidden || len(flags[0].Buckets) != 2 {
		t.Fatalf("뽑아 둔 깃발 자리를 갈 곳으로 고르면 그 깃발을 다시 띄워 이어야 한다: %d %+v %+v", code, night.Place, flags)
	}

	pullRequest(me, "", flagID, "", a.Geo.HandleRemoveFlag)
	for _, id := range []string{cable.ID, night.ID} {
		if code, _ := bucketRequest(t, a, partner, http.MethodDelete, id, ""); code != http.StatusNoContent {
			t.Fatal(code)
		}
	}
	if flags := flagsOf(t, a, me); len(flags) != 1 || !flags[0].Hidden || len(flags[0].Buckets) != 0 {
		t.Fatalf("이은 버킷리스트를 모두 지워도 뽑아 둔 깃발은 남아야 한다: %+v", flags)
	}
}
