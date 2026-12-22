package schedule

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"thread-of-destiny/server/internal/core"
	"thread-of-destiny/server/internal/httpx"
)

func scheduleRequest(t *testing.T, a *Service, u core.User, method, id, body string) (int, Schedule) {
	t.Helper()
	r := httptest.NewRequest(method, "/api/schedules/"+id, strings.NewReader(body))
	r.SetPathValue("id", id)
	r = r.WithContext(context.WithValue(r.Context(), core.CtxKey{}, u))
	rec := httptest.NewRecorder()
	handler := map[string]httpx.Handler{
		http.MethodGet:    a.HandleGetSchedule,
		http.MethodPost:   a.HandleCreateSchedule,
		http.MethodPut:    a.HandleUpdateSchedule,
		http.MethodDelete: a.HandleDeleteSchedule,
	}[method]
	handler.ServeHTTP(rec, r)
	var s Schedule
	if rec.Code < 300 && rec.Code != http.StatusNoContent {
		if err := json.Unmarshal(rec.Body.Bytes(), &s); err != nil {
			t.Fatal(err)
		}
	}
	return rec.Code, s
}

func schedulePlaces(t *testing.T, a *Service, u core.User) []Schedule {
	t.Helper()
	r := httptest.NewRequest(http.MethodGet, "/api/schedules/places", nil)
	r = r.WithContext(context.WithValue(r.Context(), core.CtxKey{}, u))
	rec := httptest.NewRecorder()
	httpx.Handler(a.HandleListSchedulePlaces).ServeHTTP(rec, r)
	var body struct{ Schedules []Schedule }
	if err := json.Unmarshal(rec.Body.Bytes(), &body); err != nil || rec.Code != http.StatusOK {
		t.Fatalf("장소 일정 목록: %d %s", rec.Code, rec.Body)
	}
	return body.Schedules
}

func TestSchedulePlaces(t *testing.T) {
	a := newDBApp(t)
	me, partner := newTestCouple(t, a)
	stranger, _ := newTestCouple(t, a)

	code, placed := scheduleRequest(t, a, me, http.MethodPost, "", `{"title":"저녁","startsOn":"2026-12-24","places":[
		{"label":"을지면옥","address":"서울 중구","lat":37.566712345,"lng":126.99123456},
		{"label":"동네 카페"},
		{"label":"남산","address":"서울 중구","lat":37.5512,"lng":126.9882}]}`)
	if code != http.StatusCreated || len(placed.Places) != 3 || *placed.Places[0].Lat != 37.5667 || placed.Places[1].Lat != nil || placed.Places[2].Label != "남산" {
		t.Fatalf("장소 여럿을 적은 순서대로 붙여 일정을 넣지 못했다: %d %+v", code, placed.Places)
	}
	if placed.Location != "을지면옥, 동네 카페, 남산" {
		t.Fatalf("location은 장소 이름을 이어 쓴 글이어야 한다: %q", placed.Location)
	}
	if code, plain := scheduleRequest(t, a, me, http.MethodPost, "", `{"title":"산책","startsOn":"2026-12-25","places":[{"label":"동네"}]}`); code != http.StatusCreated || plain.Places[0].Lat != nil {
		t.Fatalf("글로만 적은 장소에는 좌표가 없어야 한다: %d %+v", code, plain.Places)
	}

	if list := schedulePlaces(t, a, partner); len(list) != 1 || list[0].ID != placed.ID || len(list[0].Places) != 3 {
		t.Fatalf("상대에게도 장소를 고른 일정만 보여야 한다: %+v", list)
	}
	if list := schedulePlaces(t, a, stranger); len(list) != 0 {
		t.Fatalf("다른 커플의 일정이 보였다: %+v", list)
	}

	if code, kept := scheduleRequest(t, a, partner, http.MethodPut, placed.ID, `{"title":"저녁 약속","startsOn":"2026-12-24"}`); code != http.StatusOK || len(kept.Places) != 3 {
		t.Fatalf("장소를 안 보내고 고치면 원래 장소가 남아야 한다: %d %+v", code, kept.Places)
	}

	// 지도에서 뽑은 장소는 다른 칸만 고쳐도 뽑힌 채로 남고, 새로 넣은 장소만 지도에 뜬다.
	if _, err := a.DB.Exec(context.Background(), `update schedule_places set map_hidden = true where id::text = $1`, placed.Places[2].ID); err != nil {
		t.Fatal(err)
	}
	code, moved := scheduleRequest(t, a, partner, http.MethodPut, placed.ID, `{"title":"저녁 약속","startsOn":"2026-12-24","places":[
		{"label":"남산","address":"서울 중구","lat":37.5512,"lng":126.9882},
		{"label":"을지면옥","address":"서울 중구","lat":37.5667,"lng":126.9912},
		{"label":"광장시장","address":"서울 종로구","lat":37.5701,"lng":126.9996}]}`)
	if code != http.StatusOK || len(moved.Places) != 3 || moved.Places[0].ID != placed.Places[2].ID || !moved.Places[0].MapHidden ||
		moved.Places[1].ID != placed.Places[0].ID || moved.Places[2].MapHidden || moved.Location != "남산, 을지면옥, 광장시장" {
		t.Fatalf("있던 장소는 id와 뽑은 것을 지키고 순서만 바뀌어야 한다: %d %+v", code, moved.Places)
	}

	if code, cleared := scheduleRequest(t, a, partner, http.MethodPut, placed.ID, `{"title":"저녁 약속","startsOn":"2026-12-24","places":[]}`); code != http.StatusOK || len(cleared.Places) != 0 || cleared.Location != "" {
		t.Fatalf("빈 목록을 보내면 장소가 모두 빠져야 한다: %d %+v", code, cleared)
	}
	if list := schedulePlaces(t, a, me); len(list) != 0 {
		t.Fatalf("장소를 뺀 일정이 지도 목록에 남았다: %+v", list)
	}

	for _, body := range []string{
		`{"title":"x","startsOn":"2026-12-24","places":[{"label":"","lat":1,"lng":1}]}`,
		`{"title":"x","startsOn":"2026-12-24","places":[{"label":"반쪽 좌표","lat":1}]}`,
		`{"title":"x","startsOn":"2026-12-24","places":[` + strings.Repeat(`{"label":"a"},`, schedulePlacesMax) + `{"label":"a"}]}`,
	} {
		if code, _ := scheduleRequest(t, a, me, http.MethodPost, "", body); code != http.StatusBadRequest {
			t.Fatalf("올바르지 않은 장소는 막아야 한다: %d %s", code, body)
		}
	}
}

func TestGetSchedule(t *testing.T) {
	a := newDBApp(t)
	me, partner := newTestCouple(t, a)
	stranger, _ := newTestCouple(t, a)
	_, s := scheduleRequest(t, a, me, http.MethodPost, "", `{"title":"운동","startsOn":"2026-12-07","places":[{"label":"체육관"}],"repeat":{"unit":"week"}}`)

	code, found := scheduleRequest(t, a, partner, http.MethodGet, s.ID, "")
	if code != http.StatusOK || found.ID != s.ID || found.StartsOn != "2026-12-07" || found.Repeat == nil || len(found.Places) != 1 {
		t.Fatalf("상대도 일정 하나를 첫 회차의 날짜와 장소까지 받아야 한다: %d %+v", code, found)
	}
	if code, _ := scheduleRequest(t, a, stranger, http.MethodGet, s.ID, ""); code != http.StatusNotFound {
		t.Fatalf("다른 커플의 일정은 404여야 한다: %d", code)
	}
	if code, _ := scheduleRequest(t, a, me, http.MethodDelete, s.ID, ""); code != http.StatusNoContent {
		t.Fatalf("일정 지우기: %d", code)
	}
	if code, _ := scheduleRequest(t, a, me, http.MethodGet, s.ID, ""); code != http.StatusNotFound {
		t.Fatalf("지운 일정은 404여야 한다: %d", code)
	}
}

func TestScheduleNotePointsAtSchedule(t *testing.T) {
	a := newDBApp(t)
	me, partner := newTestCouple(t, a)

	code, s := scheduleRequest(t, a, me, http.MethodPost, "", `{"title":"크리스마스 저녁","startsOn":"2026-12-24","endsOn":"2026-12-24","together":true}`)
	if code != http.StatusCreated {
		t.Fatalf("일정 등록: %d", code)
	}
	a.Notifying.Wait()

	var path string
	if err := a.DB.QueryRow(context.Background(), `select path from inbox_items where user_id = $1 and kind = $2`, partner.ID, core.PushSchedule).Scan(&path); err != nil {
		t.Fatal(err)
	}
	if want := "/calendar?day=2026-12-24&schedule=" + s.ID; path != want {
		t.Fatalf("새 일정 알림이 그날의 그 일정을 가리켜야 한다: %s, 바란 값 %s", path, want)
	}
}
