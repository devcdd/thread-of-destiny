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
	if method == http.MethodPut {
		httpx.Handler(a.HandleUpdateSchedule).ServeHTTP(rec, r)
	} else {
		httpx.Handler(a.HandleCreateSchedule).ServeHTTP(rec, r)
	}
	var s Schedule
	if rec.Code < 300 {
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

	code, placed := scheduleRequest(t, a, me, http.MethodPost, "", `{"title":"저녁","startsOn":"2026-12-24","location":"을지면옥",
		"place":{"label":"을지면옥","address":"서울 중구","lat":37.566712345,"lng":126.99123456}}`)
	if code != http.StatusCreated || placed.Place == nil || placed.Place.Lat != 37.5667 || placed.Place.Address != "서울 중구" {
		t.Fatalf("장소를 붙여 일정을 넣지 못했다: %d %+v", code, placed.Place)
	}
	if code, plain := scheduleRequest(t, a, me, http.MethodPost, "", `{"title":"산책","startsOn":"2026-12-25","location":"동네"}`); code != http.StatusCreated || plain.Place != nil {
		t.Fatalf("글로만 적은 장소에는 좌표가 없어야 한다: %d %+v", code, plain.Place)
	}

	if list := schedulePlaces(t, a, partner); len(list) != 1 || list[0].ID != placed.ID {
		t.Fatalf("상대에게도 장소를 고른 일정만 보여야 한다: %+v", list)
	}
	if list := schedulePlaces(t, a, stranger); len(list) != 0 {
		t.Fatalf("다른 커플의 일정이 보였다: %+v", list)
	}

	if code, kept := scheduleRequest(t, a, partner, http.MethodPut, placed.ID, `{"title":"저녁 약속","startsOn":"2026-12-24","location":"을지면옥"}`); code != http.StatusOK || kept.Place == nil {
		t.Fatalf("장소를 안 보내고 고치면 원래 장소가 남아야 한다: %d %+v", code, kept.Place)
	}
	if code, cleared := scheduleRequest(t, a, partner, http.MethodPut, placed.ID, `{"title":"저녁 약속","startsOn":"2026-12-24","location":"을지로 어딘가","place":null}`); code != http.StatusOK || cleared.Place != nil {
		t.Fatalf("장소를 null로 보내면 빠져야 한다: %d %+v", code, cleared.Place)
	}
	if list := schedulePlaces(t, a, me); len(list) != 0 {
		t.Fatalf("장소를 뺀 일정이 지도 목록에 남았다: %+v", list)
	}

	if code, _ := scheduleRequest(t, a, me, http.MethodPost, "", `{"title":"x","startsOn":"2026-12-24","place":{"label":"","lat":1,"lng":1}}`); code != http.StatusBadRequest {
		t.Fatalf("이름 없는 장소는 막아야 한다: %d", code)
	}
}
