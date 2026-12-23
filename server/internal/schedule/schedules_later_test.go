package schedule

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"slices"
	"testing"

	"thread-of-destiny/server/internal/core"
	"thread-of-destiny/server/internal/httpx"
)

func TestListLaterSchedules(t *testing.T) {
	a := newDBApp(t)
	me, partner := newTestCouple(t, a)
	stranger, _ := newTestCouple(t, a)
	add := func(u core.User, body string) {
		t.Helper()
		if code, _ := scheduleRequest(t, a, u, http.MethodPost, "", body); code != http.StatusCreated {
			t.Fatalf("일정 등록 %d: %s", code, body)
		}
	}
	add(me, `{"title":"귀국","startsOn":"2027-07-11","together":true}`)
	add(partner, `{"title":"시험","startsOn":"2027-04-03"}`)
	add(partner, `{"title":"그날까지","startsOn":"2027-04-02"}`)
	add(me, `{"title":"이어 온 필라테스","startsOn":"2026-10-26","repeat":{"unit":"week","weekdays":[1]}}`)
	add(me, `{"title":"여름에 시작하는 수영","startsOn":"2027-06-01","repeat":{"unit":"week","weekdays":[2]}}`)
	add(stranger, `{"title":"남의 일정","startsOn":"2027-07-11"}`)

	later := func(after string) []string {
		t.Helper()
		r := httptest.NewRequest(http.MethodGet, "/api/schedules/later?after="+after, nil)
		r = r.WithContext(context.WithValue(r.Context(), core.CtxKey{}, me))
		rec := httptest.NewRecorder()
		httpx.Handler(a.HandleListLaterSchedules).ServeHTTP(rec, r)
		var res struct{ Schedules []Schedule }
		if err := json.Unmarshal(rec.Body.Bytes(), &res); err != nil || rec.Code != http.StatusOK || res.Schedules == nil {
			t.Fatalf("나중 일정: %d %s", rec.Code, rec.Body)
		}
		titles := []string{}
		for _, s := range res.Schedules {
			titles = append(titles, s.Title)
		}
		return titles
	}
	if got, want := later("2027-04-02"), []string{"시험", "여름에 시작하는 수영", "귀국"}; !slices.Equal(got, want) {
		t.Fatalf("그날 다음에 시작하는 우리 일정만 날짜순으로 준다: %v", got)
	}
	if got := later("2027-07-11"); len(got) != 0 {
		t.Fatalf("더 먼 일정이 없으면 빈 목록이다: %v", got)
	}
}
