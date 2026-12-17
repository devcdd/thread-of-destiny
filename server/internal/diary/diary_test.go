package diary

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"slices"
	"strings"
	"testing"

	"thread-of-destiny/server/internal/core"
	"thread-of-destiny/server/internal/httpx"
)

func TestEntryMarks(t *testing.T) {
	a := newDBApp(t)
	me, _ := newTestCouple(t, a)
	today := core.DayOf(a.Now())
	if _, err := a.DB.Exec(context.Background(), `update couples set started_on = $2 where id = $1`, *me.CoupleID, today.AddDate(0, 0, -10)); err != nil {
		t.Fatal(err)
	}
	call := func(h httpx.Handler, method, day, body string) *httptest.ResponseRecorder {
		t.Helper()
		req := httptest.NewRequest(method, "/api/days/"+day, strings.NewReader(body))
		req.SetPathValue("day", day)
		rec := httptest.NewRecorder()
		h.ServeHTTP(rec, req.WithContext(context.WithValue(req.Context(), core.CtxKey{}, me)))
		return rec
	}
	day := core.FormatDay(today)

	rec := call(a.HandlePutDraft, http.MethodPut, day, `{"body":" 쓰던 글","marks":[{"type":"italic","start":1,"end":3}]}`)
	var draft entryDraft
	if err := json.Unmarshal(rec.Body.Bytes(), &draft); err != nil || rec.Code != http.StatusOK {
		t.Fatalf("임시저장: %d %s", rec.Code, rec.Body)
	}
	if want := []core.Mark{{Type: "italic", Start: 0, End: 2}}; !slices.Equal(draft.Marks, want) {
		t.Fatalf("임시저장 서식: %+v", draft.Marks)
	}

	rec = call(a.HandlePutEntry, http.MethodPut, day, `{"body":"굵은 글","create":true,"clientToday":"`+day+`","marks":[{"type":"bold","start":0,"end":2}]}`)
	var saved entry
	if err := json.Unmarshal(rec.Body.Bytes(), &saved); err != nil || rec.Code != http.StatusOK {
		t.Fatalf("저장: %d %s", rec.Code, rec.Body)
	}
	if want := []core.Mark{{Type: "bold", Start: 0, End: 2}}; !slices.Equal(saved.Marks, want) {
		t.Fatalf("저장한 서식: %+v", saved.Marks)
	}

	rec = call(a.HandleGetDay, http.MethodGet, day, "")
	var got struct {
		Mine *entry `json:"mine"`
	}
	if err := json.Unmarshal(rec.Body.Bytes(), &got); err != nil || rec.Code != http.StatusOK || got.Mine == nil {
		t.Fatalf("조회: %d %s", rec.Code, rec.Body)
	}
	if !slices.Equal(got.Mine.Marks, saved.Marks) {
		t.Fatalf("조회한 서식: %+v", got.Mine.Marks)
	}

	// 서식을 모르는 예전 웹이 고치면 서식 없는 글이 된다.
	base, _ := json.Marshal(saved.UpdatedAt)
	rec = call(a.HandlePutEntry, http.MethodPut, day, `{"body":"고친 글","baseUpdatedAt":`+string(base)+`}`)
	if err := json.Unmarshal(rec.Body.Bytes(), &saved); err != nil || rec.Code != http.StatusOK {
		t.Fatalf("고치기: %d %s", rec.Code, rec.Body)
	}
	if saved.Marks == nil || len(saved.Marks) != 0 {
		t.Fatalf("서식이 비어야 한다: %+v", saved.Marks)
	}

	if rec := call(a.HandlePutEntry, http.MethodPut, day, `{"body":"글","marks":[{"type":"color","start":0,"end":1}]}`); rec.Code != http.StatusBadRequest {
		t.Fatalf("모르는 서식을 받아들였습니다: %d", rec.Code)
	}
}
