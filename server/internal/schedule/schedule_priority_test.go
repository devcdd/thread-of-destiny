package schedule

import (
	"context"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"thread-of-destiny/server/internal/core"
	"thread-of-destiny/server/internal/httpx"
)

func priorityRequest(t *testing.T, a *Service, u core.User, id, body string) int {
	t.Helper()
	r := httptest.NewRequest(http.MethodPut, "/api/schedules/"+id+"/priority", strings.NewReader(body))
	r.SetPathValue("id", id)
	r = r.WithContext(context.WithValue(r.Context(), core.CtxKey{}, u))
	rec := httptest.NewRecorder()
	httpx.Handler(a.HandleSetSchedulePriority).ServeHTTP(rec, r)
	return rec.Code
}

func TestSchedulePriority(t *testing.T) {
	a := newDBApp(t)
	me, partner := newTestCouple(t, a)
	stranger, _ := newTestCouple(t, a)

	code, s := scheduleRequest(t, a, me, http.MethodPost, "", `{"title":"병원","startsOn":"2099-12-24"}`)
	if code != http.StatusCreated || s.Priority {
		t.Fatalf("따로 올리지 않은 일정은 우선순위가 아니어야 한다: %d %+v", code, s)
	}
	if code := priorityRequest(t, a, stranger, s.ID, `{"priority":true}`); code != http.StatusNotFound {
		t.Fatalf("다른 커플의 일정은 404여야 한다: %d", code)
	}
	if code := priorityRequest(t, a, partner, s.ID, `{"priority":true}`); code != http.StatusNoContent {
		t.Fatalf("상대도 우선순위로 올릴 수 있어야 한다: %d", code)
	}
	_, raised := scheduleRequest(t, a, me, http.MethodGet, s.ID, "")
	if !raised.Priority || !raised.UpdatedAt.Equal(s.UpdatedAt) {
		t.Fatalf("우선순위만 올리고 고친 때는 그대로여야 한다: %+v", raised)
	}
	if got := scheduleNotes(t, a, me); len(got) != 0 {
		t.Fatalf("우선순위를 올린 것은 알리지 않아야 한다: %v", got)
	}
	list, err := a.SchedulesBetween(context.Background(), *me.CoupleID, mustDay(t, "2099-12-01"), mustDay(t, "2099-12-31"))
	if err != nil || len(list) != 1 || !list[0].Priority {
		t.Fatalf("목록에도 우선순위가 실려야 한다: %v %+v", err, list)
	}

	if _, kept := scheduleRequest(t, a, me, http.MethodPut, s.ID, `{"title":"병원 검진","startsOn":"2099-12-24"}`); !kept.Priority {
		t.Fatalf("우선순위를 보내지 않고 고치면 그대로여야 한다: %+v", kept)
	}
	a.edits.Take(s.ID)
	if _, lowered := scheduleRequest(t, a, me, http.MethodPut, s.ID, `{"title":"병원 검진","startsOn":"2099-12-24","priority":false}`); lowered.Priority {
		t.Fatalf("고치면서 우선순위를 내릴 수 있어야 한다: %+v", lowered)
	}
	a.edits.Take(s.ID)
	if code := priorityRequest(t, a, me, s.ID, `{"priority":true}`); code != http.StatusNoContent {
		t.Fatalf("다시 올릴 수 있어야 한다: %d", code)
	}
	if code := priorityRequest(t, a, me, s.ID, `{"priority":false}`); code != http.StatusNoContent {
		t.Fatalf("우선순위에서 내릴 수 있어야 한다: %d", code)
	}
	if _, lowered := scheduleRequest(t, a, me, http.MethodGet, s.ID, ""); lowered.Priority {
		t.Fatalf("내린 일정은 우선순위가 아니어야 한다: %+v", lowered)
	}

	if code, raised := scheduleRequest(t, a, me, http.MethodPost, "", `{"title":"면접","startsOn":"2099-12-26","priority":true}`); code != http.StatusCreated || !raised.Priority {
		t.Fatalf("등록하면서 우선순위로 올릴 수 있어야 한다: %d %+v", code, raised)
	}
	me = withPremiumLevel(t, a, me, core.LevelSuper)
	code, batch := batchRequest(t, a, me, `{"schedules":[{"title":"휴무","startsOn":"2099-12-27","priority":true},{"title":"야간","startsOn":"2099-12-28"}]}`)
	if code != http.StatusCreated || len(batch) != 2 || !batch[0].Priority || batch[1].Priority {
		t.Fatalf("한꺼번에 등록할 때도 일정마다 우선순위를 받아야 한다: %d %+v", code, batch)
	}
}
