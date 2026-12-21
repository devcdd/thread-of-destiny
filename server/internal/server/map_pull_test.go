package server

import (
	"context"
	"net/http"
	"testing"
)

func TestPullPlaceKeepsLinkedPlaces(t *testing.T) {
	a := newDBApp(t)
	me, partner := newTestCouple(t, a)
	ctx := context.Background()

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
	if flags := flagsOf(t, a, me); len(flags) != 1 || flags[0].Hidden || flags[0].Name != "남산 타워" || len(flags[0].Buckets) != 1 {
		t.Fatalf("숨긴 깃발 자리에 꽂으면 그 깃발이 다시 떠야 한다: %+v", flags)
	}

	if code := pullRequest(me, "", flagID, "", a.Geo.HandleRemoveFlag); code != http.StatusOK {
		t.Fatal(code)
	}
	if code := pullRequest(me, "", flagID, "", a.Geo.HandleShowFlag); code != http.StatusNoContent || flagsOf(t, a, me)[0].Hidden {
		t.Fatalf("버킷리스트에서 다시 꽂지 못했다: %d", code)
	}

	// 버킷리스트를 지우면 숨긴 깃발은 쓸 데가 없어서 같이 사라진다.
	pullRequest(me, "", flagID, "", a.Geo.HandleRemoveFlag)
	if code, _ := bucketRequest(t, a, me, http.MethodDelete, saved.ID, ""); code != http.StatusNoContent {
		t.Fatal(code)
	}
	if flags := flagsOf(t, a, me); len(flags) != 0 {
		t.Fatalf("버킷리스트를 지우면 숨긴 깃발도 지워야 한다: %+v", flags)
	}

	// 버킷리스트와 잇지 않은 깃발은 뽑으면 지운다. 음식과 일정은 장소를 둔 채 지도에서만 뺀다.
	_, planted := plantFlag(t, a, me, `{"name":"을지면옥","address":"서울 중구","lat":37.5667,"lng":126.9912}`)
	var foodID, scheduleID, schedulePlaceID string
	if err := a.DB.QueryRow(ctx, `insert into food_items (couple_id, author_id, name, place_label, place_address, place_lat, place_lng)
		values ($1, $2, '평양냉면', '을지면옥', '서울 중구', 37.5667, 126.9912) returning id::text`, me.CoupleID, me.ID).Scan(&foodID); err != nil {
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
	body := `{"flagId":"` + planted.FlagID + `","foodIds":["` + foodID + `"],"schedulePlaceIds":["` + schedulePlaceID + `"]}`
	if code := pullRequest(partner, "/api/map/pull", "", body, a.Geo.HandlePullPlace); code != http.StatusOK {
		t.Fatalf("자리를 뽑지 못했다: %d", code)
	}
	var foodHidden, scheduleHidden bool
	var foodLat *float64
	if err := a.DB.QueryRow(ctx, `select f.map_hidden, f.place_lat, p.map_hidden from food_items f, schedule_places p where f.id::text = $1 and p.id::text = $2`, foodID, schedulePlaceID).
		Scan(&foodHidden, &foodLat, &scheduleHidden); err != nil {
		t.Fatal(err)
	}
	if len(flagsOf(t, a, me)) != 0 || !foodHidden || !scheduleHidden || foodLat == nil {
		t.Fatalf("깃발은 지우고 음식과 일정은 장소를 둔 채 숨겨야 한다: food=%v schedule=%v lat=%v", foodHidden, scheduleHidden, foodLat)
	}
	if code := pullRequest(me, "", foodID, "", a.Geo.HandleShowFood); code != http.StatusNoContent {
		t.Fatal(code)
	}
	if code := pullRequest(me, "", schedulePlaceID, "", a.Geo.HandleShowSchedulePlace); code != http.StatusNoContent {
		t.Fatal(code)
	}
	if list := schedulePlaces(t, a, me); len(list) != 1 || list[0].Places[0].MapHidden {
		t.Fatalf("일정을 지도에 다시 꽂지 못했다: %+v", list)
	}
	stranger, _ := newTestCouple(t, a)
	if code := pullRequest(stranger, "", foodID, "", a.Geo.HandleShowFood); code != http.StatusNotFound {
		t.Fatalf("다른 커플의 음식은 건드리지 못해야 한다: %d", code)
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
	if flags := flagsOf(t, a, me); len(flags) != 0 {
		t.Fatalf("이은 버킷리스트를 모두 지우면 숨긴 깃발도 지워야 한다: %+v", flags)
	}
}
