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

func TestDailyQuestionAnswer(t *testing.T) {
	a := newDBApp(t)
	me, _ := newTestCouple(t, a)
	ctx := context.Background()
	today := core.DayOf(a.Now())
	day := core.FormatDay(today)
	if _, err := a.DB.Exec(ctx, `update couples set started_on = $2 where id = $1`, *me.CoupleID, today.AddDate(0, 0, -10)); err != nil {
		t.Fatal(err)
	}
	if _, err := a.DB.Exec(ctx, `insert into daily_questions (day, body, topic, depth) values ($1, '{상대:이/가} 요즘 제일 웃긴 순간은?', 'daily', 'light')`, today); err != nil {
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
	type dayRes struct {
		Mine     *entry         `json:"mine"`
		Question *dailyQuestion `json:"question"`
	}
	read := func(d string) dayRes {
		t.Helper()
		rec := call(a.HandleGetDay, http.MethodGet, d, "")
		var got dayRes
		if err := json.Unmarshal(rec.Body.Bytes(), &got); err != nil || rec.Code != http.StatusOK {
			t.Fatalf("조회: %d %s", rec.Code, rec.Body)
		}
		return got
	}
	yesterday := core.FormatDay(today.AddDate(0, 0, -1))

	if got := read(day); got.Question == nil || got.Question.Body != "{상대:이/가} 요즘 제일 웃긴 순간은?" {
		t.Fatalf("오늘 질문: %+v", got.Question)
	}
	if got := read(yesterday); got.Question != nil {
		t.Fatalf("질문이 없는 날에 질문이 왔다: %+v", got.Question)
	}

	rec := call(a.HandlePutEntry, http.MethodPut, day, `{"body":"답","create":true,"clientToday":"`+day+`","answersQuestion":true}`)
	var saved entry
	if err := json.Unmarshal(rec.Body.Bytes(), &saved); err != nil || rec.Code != http.StatusOK || !saved.AnswersQuestion {
		t.Fatalf("답 남기기: %d %s", rec.Code, rec.Body)
	}

	// 모르는 예전 웹이 고쳐도 답한 표시는 남는다.
	base, _ := json.Marshal(saved.UpdatedAt)
	rec = call(a.HandlePutEntry, http.MethodPut, day, `{"body":"고친 답","baseUpdatedAt":`+string(base)+`}`)
	if err := json.Unmarshal(rec.Body.Bytes(), &saved); err != nil || rec.Code != http.StatusOK || !saved.AnswersQuestion {
		t.Fatalf("예전 웹 고치기: %d %s", rec.Code, rec.Body)
	}
	base, _ = json.Marshal(saved.UpdatedAt)
	rec = call(a.HandlePutEntry, http.MethodPut, day, `{"body":"질문 뺀 글","baseUpdatedAt":`+string(base)+`,"answersQuestion":false}`)
	if err := json.Unmarshal(rec.Body.Bytes(), &saved); err != nil || rec.Code != http.StatusOK || saved.AnswersQuestion {
		t.Fatalf("체크 끄기: %d %s", rec.Code, rec.Body)
	}
	if got := read(day); got.Mine == nil || got.Mine.AnswersQuestion {
		t.Fatalf("조회한 글: %+v", got.Mine)
	}

	if rec := call(a.HandlePutEntry, http.MethodPut, yesterday, `{"body":"글","create":true,"clientToday":"`+day+`","answersQuestion":true}`); rec.Code != http.StatusBadRequest {
		t.Fatalf("질문 없는 날에 답을 받아들였다: %d %s", rec.Code, rec.Body)
	}
}

func TestDailyQuestionsSeed(t *testing.T) {
	var list []seedQuestion
	if err := json.Unmarshal(dailyQuestionsSeed, &list); err != nil || len(list) == 0 {
		t.Fatalf("시드 질문을 읽지 못했다: %v", err)
	}
	seen := map[string]bool{}
	for i, q := range list {
		d, err := core.ParseDay(q.Day)
		if err != nil {
			t.Fatalf("%d번째 날짜: %v", i, err)
		}
		if i > 0 {
			prev, _ := core.ParseDay(list[i-1].Day)
			if !d.Equal(prev.AddDate(0, 0, 1)) {
				t.Fatalf("%s 다음 날이 %s다. 날짜가 비거나 겹쳤다", list[i-1].Day, q.Day)
			}
		}
		if seen[q.Body] {
			t.Fatalf("같은 질문이 두 번 있다: %s", q.Body)
		}
		seen[q.Body] = true
		if !strings.HasSuffix(q.Body, "?") {
			t.Errorf("물음표로 끝나지 않는다: %s", q.Body)
		}
	}
}
