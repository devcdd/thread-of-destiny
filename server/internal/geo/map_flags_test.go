package geo

import (
	"context"
	"encoding/json"
	"fmt"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"thread-of-destiny/server/internal/core"
	"thread-of-destiny/server/internal/httpx"
)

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

	partnerState, err := a.MapStateOf(context.Background(), a.DB, partner)
	if err != nil {
		t.Fatal(err)
	}
	if len(partnerState.Flags) != 1 || partnerState.Flags[0].Mine {
		t.Fatalf("상대에게는 상대가 꽂은 깃발로 보여야 한다: %+v", partnerState.Flags)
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
	if code != http.StatusOK || len(state.Flags) != 2 || strings.Join(state.Flags[1].Marks, ",") != "visited,heart" {
		t.Fatalf("꽂을 때 고른 표시는 정해진 순서로 남겨야 한다: %d %+v", code, state.Flags)
	}
	if code, _ := flagRequest(t, a, me, http.MethodDelete, state.Flags[1].ID, ""); code != http.StatusOK {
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
		t.Fatalf("빈 색이면 꽂은 사람 색으로 되돌려야 한다: %d %+v", code, state.Flags)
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
	if code != http.StatusOK || len(state.Flags) != 0 {
		t.Fatalf("상대가 꽂은 깃발도 뽑을 수 있어야 한다: %d %+v", code, state.Flags)
	}
	if code, _ := flagRequest(t, a, me, http.MethodDelete, flag.ID, ""); code != http.StatusNotFound {
		t.Fatalf("이미 뽑은 깃발은 404여야 한다: %d", code)
	}
}

func TestMapFlagsQuiet(t *testing.T) {
	a := newDBApp(t)
	me, _ := newTestCouple(t, a)
	pending := func() *flagBatch {
		a.flagPushes.mu.Lock()
		defer a.flagPushes.mu.Unlock()
		return a.flagPushes.pending[me.ID]
	}

	if code, _ := flagRequest(t, a, me, http.MethodPost, "", `{"name":"먹도감 자리","lat":37.5,"lng":127,"quiet":true}`); code != http.StatusOK {
		t.Fatalf("quiet로도 깃발을 꽂아야 한다: %d", code)
	}
	if pending() != nil {
		t.Fatal("quiet로 꽂은 깃발은 상대에게 알리지 않는다")
	}
	if code, _ := flagRequest(t, a, me, http.MethodPost, "", `{"name":"새 깃발","lat":37.6,"lng":127}`); code != http.StatusOK {
		t.Fatalf("깃발을 꽂지 못했다: %d", code)
	}
	batch := pending()
	if batch == nil {
		t.Fatal("그냥 꽂은 깃발은 상대에게 알릴 것으로 모아야 한다")
	}
	batch.timer.Stop()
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
	partner.PremiumLevel = core.LevelSuper
	code, state := flagRequest(t, a, partner, http.MethodPost, "", `{"name":"하나 더","lat":35.1,"lng":129.1}`)
	if code != http.StatusOK || len(state.Flags) != MapFlagsMax+1 {
		t.Fatalf("슈퍼 프리미엄은 한도를 넘겨 꽂을 수 있어야 한다: %d %d", code, len(state.Flags))
	}
	if code, _ := flagRequest(t, a, me, http.MethodPost, "", `{"name":"또 하나","lat":35.2,"lng":129.2}`); code != http.StatusConflict {
		t.Fatalf("일반 등급인 상대는 그대로 409여야 한다: %d", code)
	}
}
