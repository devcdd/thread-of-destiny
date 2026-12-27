package geo

import (
	"context"
	"encoding/json"
	"fmt"
	"net/http"
	"net/http/httptest"
	"reflect"
	"slices"
	"strings"
	"testing"
	"time"

	"thread-of-destiny/server/internal/core"
	"thread-of-destiny/server/internal/httpx"
)

// shown은 지도에 꽂혀 있는 깃발만 남긴다.
func shown(flags []MapFlag) []MapFlag {
	return slices.DeleteFunc(slices.Clone(flags), func(flag MapFlag) bool { return flag.Hidden })
}

func flagRequest(t *testing.T, a *Service, u core.User, method, id, body string) (int, mapState) {
	t.Helper()
	r := httptest.NewRequest(method, "/api/map/flags/"+id, strings.NewReader(body))
	r.SetPathValue("id", id)
	r = r.WithContext(context.WithValue(r.Context(), core.CtxKey{}, u))
	rec := httptest.NewRecorder()
	switch {
	case method == http.MethodDelete:
		httpx.Handler(a.HandleRemoveFlag).ServeHTTP(rec, r)
	case method == http.MethodPut:
		httpx.Handler(a.HandleColorFlag).ServeHTTP(rec, r)
	// 실제 경로는 PUT /api/map/flags/{id}/name이고, 여기서는 색 바꾸기와 가르려고 PATCH로 부른다.
	case method == http.MethodPatch:
		httpx.Handler(a.HandleRenameFlag).ServeHTTP(rec, r)
	// 실제 경로는 PUT /api/map/flags/{id}/memo다.
	case method == "MEMO":
		httpx.Handler(a.HandleMemoFlag).ServeHTTP(rec, r)
	// 실제 경로는 PUT /api/map/flags/{id}/marks다.
	case method == "MARKS":
		httpx.Handler(a.HandleMarkFlag).ServeHTTP(rec, r)
	default:
		httpx.Handler(a.HandlePlantFlag).ServeHTTP(rec, r)
	}
	var state mapState
	if rec.Code == http.StatusOK {
		if err := json.Unmarshal(rec.Body.Bytes(), &state); err != nil {
			t.Fatal(err)
		}
	}
	return rec.Code, state
}

func TestMapFlags(t *testing.T) {
	a := newDBApp(t)
	me, partner := newTestCouple(t, a)
	stranger, _ := newTestCouple(t, a)

	code, state := flagRequest(t, a, me, http.MethodPost, "", `{"name":"  우리 백화점 ","address":"부산 해운대구 센텀남대로 35","lat":35.168912,"lng":129.129544}`)
	if code != http.StatusOK || len(state.Flags) != 1 {
		t.Fatalf("깃발을 꽂지 못했다: %d %+v", code, state.Flags)
	}
	flag := state.Flags[0]
	if flag.Name != "우리 백화점" || flag.Address != "부산 해운대구 센텀남대로 35" || flag.Lat != 35.1689 || flag.Lng != 129.1295 || !flag.Mine {
		t.Fatalf("이름은 다듬고 좌표는 소수 넷째 자리까지 줄여야 한다: %+v", flag)
	}
	if _, err := a.DB.Exec(context.Background(), `update map_flags set created_at = '2026-12-02T15:30:00Z' where id = $1`, flag.ID); err != nil {
		t.Fatal(err)
	}

	partnerState, err := a.MapStateOf(context.Background(), a.DB, partner)
	if err != nil {
		t.Fatal(err)
	}
	if len(partnerState.Flags) != 1 || partnerState.Flags[0].Mine {
		t.Fatalf("상대에게는 상대가 꽂은 깃발로 보여야 한다: %+v", partnerState.Flags)
	}
	if got := partnerState.Flags[0].CreatedAt.UTC().Format(time.RFC3339); got != "2026-12-02T15:30:00Z" {
		t.Fatalf("꽂은 시각을 보내야 한다: %s", got)
	}
	strangerState, err := a.MapStateOf(context.Background(), a.DB, stranger)
	if err != nil {
		t.Fatal(err)
	}
	if len(strangerState.Flags) != 0 {
		t.Fatalf("다른 커플의 깃발이 보인다: %+v", strangerState.Flags)
	}

	code, state = flagRequest(t, a, partner, http.MethodPost, "", `{"name":"한강","lat":37.52,"lng":126.93,"color":"#6F9A74","memo":"  돗자리 챙기기 "}`)
	if code != http.StatusOK || len(state.Flags) != 2 || state.Flags[1].Color != "#6f9a74" || state.Flags[1].Memo != "돗자리 챙기기" {
		t.Fatalf("꽂을 때 고른 색은 소문자로, 메모는 다듬어 남겨야 한다: %d %+v", code, state.Flags)
	}
	if code, _ := flagRequest(t, a, partner, http.MethodDelete, state.Flags[1].ID, ""); code != http.StatusOK {
		t.Fatalf("색을 고른 깃발을 뽑지 못했다: %d", code)
	}

	code, state = flagRequest(t, a, me, http.MethodPost, "", `{"name":"좋았던 카페","lat":37.55,"lng":126.92,"marks":["heart","visited"]}`)
	if flags := shown(state.Flags); code != http.StatusOK || len(flags) != 2 || strings.Join(flags[1].Marks, ",") != "visited,heart" {
		t.Fatalf("꽂을 때 고른 표시는 정해진 순서로 남겨야 한다: %d %+v", code, state.Flags)
	}
	if code, _ := flagRequest(t, a, me, http.MethodDelete, shown(state.Flags)[1].ID, ""); code != http.StatusOK {
		t.Fatalf("표시를 단 깃발을 뽑지 못했다: %d", code)
	}

	if state.Flags[0].Memo != "" {
		t.Fatalf("메모 없이 꽂은 깃발은 빈 메모여야 한다: %q", state.Flags[0].Memo)
	}
	for _, body := range []string{
		`{"name":"색이 이상한 깃발","lat":35,"lng":129,"color":"red"}`,
		fmt.Sprintf(`{"name":"메모가 긴 깃발","lat":35,"lng":129,"memo":"%s"}`, strings.Repeat("가", flagMemoMaxRunes+1)),
		`{"name":" ","lat":35,"lng":129}`,
		fmt.Sprintf(`{"name":"%s","lat":35,"lng":129}`, strings.Repeat("가", FlagNameMaxRunes+1)),
		`{"name":"남극 너머","lat":-91,"lng":129}`,
		`{"name":"표시가 이상한 깃발","lat":35,"lng":129,"marks":["crown"]}`,
	} {
		if code, _ := flagRequest(t, a, me, http.MethodPost, "", body); code != http.StatusBadRequest {
			t.Errorf("%s: status = %d, want 400", body, code)
		}
	}

	if flag.Color != "" {
		t.Fatalf("고르지 않은 색은 빈 문자열이어야 한다: %q", flag.Color)
	}
	code, state = flagRequest(t, a, partner, http.MethodPut, flag.ID, `{"color":"#C4697C"}`)
	if code != http.StatusOK || state.Flags[0].Color != "#c4697c" {
		t.Fatalf("상대가 꽂은 깃발 색도 바꿀 수 있고 소문자로 맞춰야 한다: %d %+v", code, state.Flags)
	}
	if code, _ := flagRequest(t, a, me, http.MethodPut, flag.ID, `{"color":"red"}`); code != http.StatusBadRequest {
		t.Fatalf("#rrggbb가 아닌 색은 400이어야 한다: %d", code)
	}
	if code, _ := flagRequest(t, a, stranger, http.MethodPut, flag.ID, `{"color":"#5b7fa6"}`); code != http.StatusNotFound {
		t.Fatalf("다른 커플이 깃발 색을 바꿨다: %d", code)
	}
	if code, state = flagRequest(t, a, me, http.MethodPut, flag.ID, `{"color":""}`); code != http.StatusOK || state.Flags[0].Color != "" {
		t.Fatalf("빈 색이면 깃발 색 규칙을 따르게 되돌려야 한다: %d %+v", code, state.Flags)
	}

	if code, state = flagRequest(t, a, partner, http.MethodPatch, flag.ID, `{"name":"  우리 첫 데이트 "}`); code != http.StatusOK || state.Flags[0].Name != "우리 첫 데이트" {
		t.Fatalf("상대가 꽂은 깃발 이름도 고칠 수 있고 앞뒤 공백은 다듬어야 한다: %d %+v", code, state.Flags)
	}
	if code, _ := flagRequest(t, a, me, http.MethodPatch, flag.ID, `{"name":"  "}`); code != http.StatusBadRequest {
		t.Fatalf("빈 이름은 400이어야 한다: %d", code)
	}
	if code, _ := flagRequest(t, a, stranger, http.MethodPatch, flag.ID, `{"name":"남의 깃발"}`); code != http.StatusNotFound {
		t.Fatalf("다른 커플이 깃발 이름을 바꿨다: %d", code)
	}

	if code, state = flagRequest(t, a, partner, "MEMO", flag.ID, `{"memo":" 창가 자리가 좋아 "}`); code != http.StatusOK || state.Flags[0].Memo != "창가 자리가 좋아" {
		t.Fatalf("상대가 꽂은 깃발에도 메모를 남길 수 있어야 한다: %d %+v", code, state.Flags)
	}
	if code, state = flagRequest(t, a, me, "MEMO", flag.ID, `{"memo":""}`); code != http.StatusOK || state.Flags[0].Memo != "" {
		t.Fatalf("빈 메모면 메모를 지워야 한다: %d %+v", code, state.Flags)
	}
	if code, _ := flagRequest(t, a, me, "MEMO", flag.ID, fmt.Sprintf(`{"memo":"%s"}`, strings.Repeat("가", flagMemoMaxRunes+1))); code != http.StatusBadRequest {
		t.Fatalf("긴 메모는 400이어야 한다: %d", code)
	}
	if code, _ := flagRequest(t, a, stranger, "MEMO", flag.ID, `{"memo":"남의 메모"}`); code != http.StatusNotFound {
		t.Fatalf("다른 커플이 깃발 메모를 바꿨다: %d", code)
	}

	if len(flag.Marks) != 0 {
		t.Fatalf("새로 꽂은 깃발은 표시가 없어야 한다: %+v", flag.Marks)
	}
	if code, state = flagRequest(t, a, partner, "MARKS", flag.ID, `{"marks":["heart","visited","heart"]}`); code != http.StatusOK || strings.Join(state.Flags[0].Marks, ",") != "visited,heart" {
		t.Fatalf("상대가 꽂은 깃발에도 표시를 달고, 겹친 것은 빼고 정해진 순서로 남겨야 한다: %d %+v", code, state.Flags)
	}
	if code, state = flagRequest(t, a, me, "MARKS", flag.ID, `{"marks":[]}`); code != http.StatusOK || len(state.Flags[0].Marks) != 0 {
		t.Fatalf("빈 배열이면 표시를 모두 떼야 한다: %d %+v", code, state.Flags)
	}
	if code, _ := flagRequest(t, a, me, "MARKS", flag.ID, `{"marks":["visited","crown"]}`); code != http.StatusBadRequest {
		t.Fatalf("모르는 표시는 400이어야 한다: %d", code)
	}
	if code, _ := flagRequest(t, a, stranger, "MARKS", flag.ID, `{"marks":["star"]}`); code != http.StatusNotFound {
		t.Fatalf("다른 커플이 깃발 표시를 바꿨다: %d", code)
	}

	if code, _ := flagRequest(t, a, stranger, http.MethodDelete, flag.ID, ""); code != http.StatusNotFound {
		t.Fatalf("다른 커플이 깃발을 뽑았다: %d", code)
	}
	code, state = flagRequest(t, a, partner, http.MethodDelete, flag.ID, "")
	if code != http.StatusOK || len(shown(state.Flags)) != 0 {
		t.Fatalf("상대가 꽂은 깃발도 뽑을 수 있어야 한다: %d %+v", code, state.Flags)
	}
	if code, _ := flagRequest(t, a, me, http.MethodDelete, flag.ID, ""); code != http.StatusNotFound {
		t.Fatalf("이미 뽑은 깃발은 404여야 한다: %d", code)
	}
	if code, _ := flagRequest(t, a, me, "MEMO", flag.ID, `{"memo":"뽑은 줄 모르고 쓴 메모"}`); code != http.StatusNotFound {
		t.Fatalf("뽑아 둔 깃발은 고치지 않고 이미 뽑았다고 알려야 한다: %d", code)
	}
}

func TestPulledFlagsNeedRoom(t *testing.T) {
	a := newDBApp(t)
	me, partner := newTestCouple(t, a)
	const spot = `"lat":37.5,"lng":127`
	_, state := flagRequest(t, a, me, http.MethodPost, "", `{"name":"첫 데이트",`+spot+`,"memo":"창가 자리"}`)
	id := state.Flags[0].ID
	if code, _ := flagRequest(t, a, me, http.MethodDelete, id, ""); code != http.StatusOK {
		t.Fatalf("깃발을 뽑지 못했다: %d", code)
	}
	if _, err := a.DB.Exec(context.Background(), `insert into map_flags (couple_id, user_id, name, lat, lng) select $1, $2, '깃발 ' || n, 35 + n * 0.01, 129 from generate_series(1, $3) n`, me.CoupleID, me.ID, MapFlagsMax-1); err != nil {
		t.Fatal(err)
	}
	if code := pullRequest(t, a, me, "", id, "", a.HandleShowFlag); code != http.StatusNoContent {
		t.Fatalf("뽑아 둔 깃발은 한도에 세지 않아서 다시 꽂을 수 있어야 한다: %d", code)
	}
	flagRequest(t, a, me, http.MethodDelete, id, "")
	if code, _ := flagRequest(t, a, partner, http.MethodPost, "", `{"name":"그새 꽂은 깃발","lat":36,"lng":128}`); code != http.StatusOK {
		t.Fatalf("뽑은 자리만큼 새로 꽂을 수 있어야 한다: %d", code)
	}

	if code := pullRequest(t, a, me, "", id, "", a.HandleShowFlag); code != http.StatusConflict {
		t.Fatalf("그새 꽉 찼으면 다시 꽂지 못하고 409여야 한다: %d", code)
	}
	if code, _ := flagRequest(t, a, me, http.MethodPost, "", `{"name":"같은 자리",`+spot+`}`); code != http.StatusConflict {
		t.Fatalf("뽑아 둔 자리에 꽂아서 한도를 넘지 못해야 한다: %d", code)
	}
	if flags := flagsOf(t, a, me); len(shown(flags)) != MapFlagsMax || flags[0].Name != "첫 데이트" || flags[0].Memo != "창가 자리" {
		t.Fatalf("다시 꽂지 못한 깃발은 뽑아 둔 채 그대로여야 한다: %d %+v", len(shown(flags)), flags[0])
	}
	partner.PremiumLevel = core.LevelSuper
	if code := pullRequest(t, a, partner, "", id, "", a.HandleShowFlag); code != http.StatusNoContent {
		t.Fatalf("슈퍼 프리미엄은 꽉 차도 다시 꽂을 수 있어야 한다: %d", code)
	}
	if code := pullRequest(t, a, me, "", id, "", a.HandleShowFlag); code != http.StatusNoContent {
		t.Fatalf("이미 꽂혀 있는 깃발은 한도와 상관없이 그대로 두어야 한다: %d", code)
	}
}

func TestQuietPlantKeepsPulledFlag(t *testing.T) {
	a := newDBApp(t)
	me, partner := newTestCouple(t, a)
	const spot = `"lat":37.5667,"lng":126.9912`
	_, state := flagRequest(t, a, partner, http.MethodPost, "", `{"name":"첫 데이트","address":"서울 중구",`+spot+`,"color":"#c4697c","memo":"창가 자리","marks":["heart"]}`)
	before := state.Flags[0]
	flagRequest(t, a, me, http.MethodDelete, before.ID, "")

	code, state := flagRequest(t, a, partner, http.MethodPost, "", `{"name":"을지면옥","address":"중구 충무로",`+spot+`,"quiet":true}`)
	if code != http.StatusOK || len(state.Flags) != 1 || !reflect.DeepEqual(state.Flags[0], before) {
		t.Fatalf("화면이 저절로 꽂는 깃발은 뽑아 둔 깃발의 이름과 메모를 덮어쓰지 않아야 한다: %d %+v", code, state.Flags)
	}
}

func TestDeletePulledFlag(t *testing.T) {
	a := newDBApp(t)
	me, partner := newTestCouple(t, a)
	stranger, _ := newTestCouple(t, a)
	ctx := context.Background()
	_, state := flagRequest(t, a, partner, http.MethodPost, "", `{"name":"첫 데이트","lat":37.5,"lng":127,"memo":"창가 자리"}`)
	id := state.Flags[0].ID
	if code := pullRequest(t, a, me, "", id, "", a.HandleDeletePulledFlag); code != http.StatusNotFound || len(flagsOf(t, a, me)) != 1 {
		t.Fatalf("지도에 꽂혀 있는 깃발은 뽑기 전에 지우지 못해야 한다: %d", code)
	}
	flagRequest(t, a, me, http.MethodDelete, id, "")

	if _, err := a.DB.Exec(ctx, `insert into bucket_items (couple_id, author_id, title, categories, flag_id) values ($1, $2, '다시 가기', '{go}', $3)`, me.CoupleID, me.ID, id); err != nil {
		t.Fatal(err)
	}
	if code := pullRequest(t, a, me, "", id, "", a.HandleDeletePulledFlag); code != http.StatusConflict || len(flagsOf(t, a, me)) != 1 {
		t.Fatalf("버킷리스트의 갈 곳인 깃발은 지우지 못해야 한다: %d", code)
	}
	if got := flagsOf(t, a, me)[0].Buckets; len(got) != 1 || got[0].ThumbURL != "" {
		t.Fatalf("사진이 없는 버킷리스트는 썸네일 없이 와야 한다: %+v", got)
	}
	var photoID string
	if err := a.DB.QueryRow(ctx, `update bucket_items set photo_id = gen_random_uuid() where flag_id = $1 returning photo_id::text`, id).Scan(&photoID); err != nil {
		t.Fatal(err)
	}
	if got := flagsOf(t, a, me)[0].Buckets[0].ThumbURL; got != "/api/photos/"+photoID+"_thumb.jpg" {
		t.Fatalf("깃발에 이은 버킷리스트의 사진이 와야 한다: %q", got)
	}
	if _, err := a.DB.Exec(ctx, `delete from bucket_items where couple_id = $1`, me.CoupleID); err != nil {
		t.Fatal(err)
	}
	if code := pullRequest(t, a, stranger, "", id, "", a.HandleDeletePulledFlag); code != http.StatusNotFound || len(flagsOf(t, a, me)) != 1 {
		t.Fatalf("다른 커플의 깃발은 지우지 못해야 한다: %d", code)
	}
	if code := pullRequest(t, a, me, "", id, "", a.HandleDeletePulledFlag); code != http.StatusOK || len(flagsOf(t, a, me)) != 0 {
		t.Fatalf("뽑아 둔 깃발을 지우지 못했다: %d", code)
	}
	if code := pullRequest(t, a, me, "", id, "", a.HandleShowFlag); code != http.StatusNotFound {
		t.Fatalf("지운 깃발은 다시 꽂을 수 없어야 한다: %d", code)
	}
}

func TestMapFlagsQuiet(t *testing.T) {
	a := newDBApp(t)
	me, _ := newTestCouple(t, a)

	if code, _ := flagRequest(t, a, me, http.MethodPost, "", `{"name":"먹도감 자리","lat":37.5,"lng":127,"quiet":true}`); code != http.StatusOK {
		t.Fatalf("quiet로도 깃발을 꽂아야 한다: %d", code)
	}
	if a.flagPushes.Take(me.ID) != nil {
		t.Fatal("quiet로 꽂은 깃발은 상대에게 알리지 않는다")
	}
	if code, _ := flagRequest(t, a, me, http.MethodPost, "", `{"name":"새 깃발","lat":37.6,"lng":127}`); code != http.StatusOK {
		t.Fatalf("깃발을 꽂지 못했다: %d", code)
	}
	if a.flagPushes.Take(me.ID) == nil {
		t.Fatal("그냥 꽂은 깃발은 상대에게 알릴 것으로 모아야 한다")
	}
	if _, err := a.DB.Exec(context.Background(), `update users set quiet_mode = true where id = $1`, me.ID); err != nil {
		t.Fatal(err)
	}
	if code, _ := flagRequest(t, a, me, http.MethodPost, "", `{"name":"몰래 꽂은 깃발","lat":37.7,"lng":127}`); code != http.StatusOK {
		t.Fatalf("깃발을 꽂지 못했다: %d", code)
	}
	if a.flagPushes.Take(me.ID) != nil {
		t.Fatal("살금살금 모드로 꽂은 깃발은 나중에 모드를 꺼도 알리지 않게 모으지 않는다")
	}
}

func TestMapFlagsMax(t *testing.T) {
	a := newDBApp(t)
	me, partner := newTestCouple(t, a)
	for i := range MapFlagsMax {
		planter := me
		if i%2 == 1 {
			planter = partner
		}
		if _, err := a.DB.Exec(context.Background(), `insert into map_flags (couple_id, user_id, name, lat, lng) values ($1, $2, '깃발', 35, 129)`, *planter.CoupleID, planter.ID); err != nil {
			t.Fatal(err)
		}
	}
	if code, _ := flagRequest(t, a, me, http.MethodPost, "", `{"name":"하나 더","lat":35,"lng":129}`); code != http.StatusConflict {
		t.Fatalf("두 사람이 꽂은 것을 합쳐 %d개를 넘으면 409여야 한다: %d", MapFlagsMax, code)
	}
	if state, err := a.MapStateOf(context.Background(), a.DB, me); err != nil || state.FlagsMax != MapFlagsMax {
		t.Fatalf("화면이 미리 알릴 수 있게 일반 등급에는 한도를 줘야 한다: %d %v", state.FlagsMax, err)
	}
	if _, err := a.DB.Exec(context.Background(), `update users set premium_level = 'super' where id = $1`, partner.ID); err != nil {
		t.Fatal(err)
	}
	me, err := a.GetUser(context.Background(), me.ID)
	if err != nil {
		t.Fatal(err)
	}
	code, state := flagRequest(t, a, me, http.MethodPost, "", `{"name":"하나 더","lat":35.1,"lng":129.1}`)
	if code != http.StatusOK || len(state.Flags) != MapFlagsMax+1 || state.FlagsMax != 0 {
		t.Fatalf("한 사람이 슈퍼 프리미엄이면 상대도 한도를 넘겨 꽂을 수 있어야 한다: %d %d %d", code, len(state.Flags), state.FlagsMax)
	}
}
