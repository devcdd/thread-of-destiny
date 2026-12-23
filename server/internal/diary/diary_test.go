package diary

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"slices"
	"strings"
	"sync"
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

// 다른 기기의 임시저장을 모르고 덮어써도 화면이 그 글을 살릴 수 있게 덮은 글을 돌려준다.
func TestReplacedDraft(t *testing.T) {
	a := newDBApp(t)
	me, _ := newTestCouple(t, a)
	today := core.DayOf(a.Now())
	if _, err := a.DB.Exec(context.Background(), `update couples set started_on = $2 where id = $1`, *me.CoupleID, today.AddDate(0, 0, -10)); err != nil {
		t.Fatal(err)
	}
	day := core.FormatDay(today)
	put := func(h httpx.Handler, body string, out any) {
		t.Helper()
		req := httptest.NewRequest(http.MethodPut, "/api/days/"+day, strings.NewReader(body))
		req.SetPathValue("day", day)
		rec := httptest.NewRecorder()
		h.ServeHTTP(rec, req.WithContext(context.WithValue(req.Context(), core.CtxKey{}, me)))
		if err := json.Unmarshal(rec.Body.Bytes(), out); err != nil || rec.Code != http.StatusOK {
			t.Fatalf("저장: %d %s", rec.Code, rec.Body)
		}
	}

	var first, second entryDraft
	put(a.HandlePutDraft, `{"body":"휴대폰에서 쓴 글","marks":[{"type":"bold","start":0,"end":3}]}`, &first)
	if first.Replaced != nil {
		t.Fatalf("덮은 글이 없는데 왔다: %+v", first.Replaced)
	}
	put(a.HandlePutDraft, `{"body":"PC에서 쓴 글"}`, &second)
	if second.Body != "PC에서 쓴 글" || second.Replaced == nil || second.Replaced.Body != "휴대폰에서 쓴 글" || len(second.Replaced.Marks) != 1 || !second.Replaced.SavedAt.Equal(first.SavedAt) {
		t.Fatalf("덮은 임시저장: %+v", second.Replaced)
	}

	var saved, edited entry
	put(a.HandlePutEntry, `{"body":"남긴 글","create":true,"clientToday":"`+day+`"}`, &saved)
	if saved.ReplacedDraft == nil || saved.ReplacedDraft.Body != "PC에서 쓴 글" || !saved.ReplacedDraft.SavedAt.Equal(second.SavedAt) {
		t.Fatalf("글을 남기며 지운 임시저장: %+v", saved.ReplacedDraft)
	}
	base, _ := json.Marshal(saved.UpdatedAt)
	put(a.HandlePutEntry, `{"body":"고친 글","baseUpdatedAt":`+string(base)+`}`, &edited)
	if edited.ReplacedDraft != nil {
		t.Fatalf("임시저장이 없는데 왔다: %+v", edited.ReplacedDraft)
	}
}

// 쓴 날이 지난 글은 고칠 수 없지만 지울 수는 있다. 상대는 지우지 못한다.
func TestDeletePastEntry(t *testing.T) {
	a := newDBApp(t)
	me, partner := newTestCouple(t, a)
	ctx := context.Background()
	past := core.DayOf(a.Now()).AddDate(0, 0, -5)
	day := core.FormatDay(past)
	var id string
	if err := a.DB.QueryRow(ctx, `insert into entries (user_id, day, body, created_at, updated_at) values ($1, $2, '지난 글', now() - interval '5 days', now() - interval '5 days') returning id::text`,
		me.ID, past).Scan(&id); err != nil {
		t.Fatal(err)
	}
	if _, err := a.DB.Exec(ctx, `insert into comments (entry_id, user_id, body) values ($1, $2, '상대 댓글')`, id, partner.ID); err != nil {
		t.Fatal(err)
	}
	call := func(h httpx.Handler, who core.User, method, body string) int {
		t.Helper()
		req := httptest.NewRequest(method, "/api/days/"+day, strings.NewReader(body))
		req.SetPathValue("day", day)
		rec := httptest.NewRecorder()
		h.ServeHTTP(rec, req.WithContext(context.WithValue(req.Context(), core.CtxKey{}, who)))
		return rec.Code
	}
	if code := call(a.HandlePutEntry, me, http.MethodPut, `{"body":"고친 글"}`); code != http.StatusForbidden {
		t.Fatalf("지난 글을 고쳤다: %d", code)
	}
	if code := call(a.HandleDeleteEntry, partner, http.MethodDelete, ""); code != http.StatusNotFound {
		t.Fatalf("상대가 지웠다: %d", code)
	}
	if code := call(a.HandleDeleteEntry, me, http.MethodDelete, ""); code != http.StatusNoContent {
		t.Fatalf("지난 글 지우기: %d", code)
	}
	var left int
	if err := a.DB.QueryRow(ctx, `select (select count(*) from entries) + (select count(*) from comments)`).Scan(&left); err != nil || left != 0 {
		t.Fatalf("지운 뒤 남은 글과 댓글: %d %v", left, err)
	}
}

// 이용권으로 쓴 글을 지우면 이용권은 돌아오지만, 날짜를 바꿔 가며 쓰고 지워도 이용권 한 장으로는 실타래를 한 번만 받는다.
func TestReturnedPassEarnsOnce(t *testing.T) {
	a := newDBApp(t)
	me, _ := newTestCouple(t, a)
	ctx := context.Background()
	today := core.DayOf(a.Now())
	if _, err := a.DB.Exec(ctx, `update couples set started_on = $2 where id = $1`, *me.CoupleID, today.AddDate(0, 0, -20)); err != nil {
		t.Fatal(err)
	}
	// 달이 바뀌는 때에 돌려도 이용권이 넉넉하게 더 준다.
	if _, err := a.DB.Exec(ctx, `insert into pass_grants (user_id, amount) values ($1, 3)`, me.ID); err != nil {
		t.Fatal(err)
	}
	call := func(h httpx.Handler, method string, daysAgo int, body string) *httptest.ResponseRecorder {
		t.Helper()
		day := core.FormatDay(today.AddDate(0, 0, -daysAgo))
		req := httptest.NewRequest(method, "/api/days/"+day, strings.NewReader(body))
		req.SetPathValue("day", day)
		rec := httptest.NewRecorder()
		h.ServeHTTP(rec, req.WithContext(context.WithValue(req.Context(), core.CtxKey{}, me)))
		return rec
	}
	write := func(daysAgo, wantPoints int) {
		t.Helper()
		var saved entry
		rec := call(a.HandlePutEntry, http.MethodPut, daysAgo, `{"body":"지난 날 이야기"}`)
		if err := json.Unmarshal(rec.Body.Bytes(), &saved); err != nil || rec.Code != http.StatusOK || !saved.Late || saved.PointsEarned != wantPoints {
			t.Fatalf("%d일 전 글: %d %s, 바란 실타래 %d", daysAgo, rec.Code, rec.Body, wantPoints)
		}
	}
	remove := func(daysAgo int) {
		t.Helper()
		if rec := call(a.HandleDeleteEntry, http.MethodDelete, daysAgo, ""); rec.Code != http.StatusNoContent {
			t.Fatalf("%d일 전 글 지우기: %d %s", daysAgo, rec.Code, rec.Body)
		}
	}
	write(5, core.PointsPerEntry)
	remove(5)
	write(6, 0)
	remove(6)
	write(7, 0)
	// 7일 전 글이 돌아온 이용권을 썼으니 다음 글은 새 이용권으로 쓴 것이다.
	write(8, core.PointsPerEntry)
}

func TestDailyQuestionAnswers(t *testing.T) {
	a := newDBApp(t)
	me, partner := newTestCouple(t, a)
	ctx := context.Background()
	today := core.DayOf(a.Now())
	day := core.FormatDay(today)
	if _, err := a.DB.Exec(ctx, `update couples set started_on = $2 where id = $1`, *me.CoupleID, today.AddDate(0, 0, -10)); err != nil {
		t.Fatal(err)
	}
	if _, err := a.DB.Exec(ctx, `insert into daily_questions (day, body, topic, depth) values ($1, '{상대:이/가} 요즘 제일 웃긴 순간은?', 'daily', 'light')`, today); err != nil {
		t.Fatal(err)
	}
	call := func(h httpx.Handler, who core.User, method string, values map[string]string, body string) *httptest.ResponseRecorder {
		t.Helper()
		req := httptest.NewRequest(method, "/", strings.NewReader(body))
		for k, v := range values {
			req.SetPathValue(k, v)
		}
		rec := httptest.NewRecorder()
		h.ServeHTTP(rec, req.WithContext(context.WithValue(req.Context(), core.CtxKey{}, who)))
		return rec
	}
	type dayRes struct {
		Mine     *entry         `json:"mine"`
		Question *dailyQuestion `json:"question"`
		Answers  []dailyAnswer  `json:"answers"`
	}
	read := func(who core.User, d string) dayRes {
		t.Helper()
		rec := call(a.HandleGetDay, who, http.MethodGet, map[string]string{"day": d}, "")
		var got dayRes
		if err := json.Unmarshal(rec.Body.Bytes(), &got); err != nil || rec.Code != http.StatusOK {
			t.Fatalf("조회: %d %s", rec.Code, rec.Body)
		}
		return got
	}
	add := func(who core.User, d, text string) *httptest.ResponseRecorder {
		t.Helper()
		return call(a.HandleAddAnswer, who, http.MethodPost, map[string]string{"day": d}, `{"body":"`+text+`"}`)
	}
	yesterday := core.FormatDay(today.AddDate(0, 0, -1))

	if got := read(me, day); got.Question == nil || got.Question.Body != "{상대:이/가} 요즘 제일 웃긴 순간은?" || got.Answers == nil || len(got.Answers) != 0 {
		t.Fatalf("오늘 질문: %+v", got)
	}
	if got := read(me, yesterday); got.Question != nil {
		t.Fatalf("질문이 없는 날에 질문이 왔다: %+v", got.Question)
	}

	var first dailyAnswer
	if rec := add(me, day, "첫 답"); rec.Code != http.StatusCreated || json.Unmarshal(rec.Body.Bytes(), &first) != nil || !first.Editable {
		t.Fatalf("답 남기기: %d %s", rec.Code, rec.Body)
	}
	if rec := add(me, day, "두 번째 답"); rec.Code != http.StatusConflict {
		t.Fatalf("한 질문에 두 번 답했다: %d %s", rec.Code, rec.Body)
	}
	if rec := add(partner, day, "상대 답"); rec.Code != http.StatusCreated {
		t.Fatalf("상대 답: %d %s", rec.Code, rec.Body)
	}
	// 답 알림과 받은 소식은 그날의 답 창을 여는 주소로 간다.
	a.Notifying.Wait()
	var notePath string
	if err := a.DB.QueryRow(ctx, `select path from inbox_items where user_id = $1 and from_user_id = $2`, me.ID, partner.ID).Scan(&notePath); err != nil || notePath != answersPath(today) {
		t.Fatalf("답 소식 주소: %q %v", notePath, err)
	}
	got := read(me, day)
	if len(got.Answers) != 2 || got.Answers[0].Body != "첫 답" || got.Answers[1].AuthorID != partner.ID || got.Answers[1].Editable {
		t.Fatalf("답 목록: %+v", got.Answers)
	}
	// 답은 끄적끄적 글과 따로라 그날 글은 여전히 비어 있다.
	if got.Mine != nil {
		t.Fatalf("답이 글로 들어갔다: %+v", got.Mine)
	}

	// 상대 답에만 하트를 누르고, 두 번 켜도 그대로다. 모르는 커플은 누르지 못한다.
	stranger, _ := newTestCouple(t, a)
	liked := func(who core.User) bool { return read(who, day).Answers[0].Liked }
	for range 2 {
		if rec := call(a.HandleLikeAnswer, partner, http.MethodPut, map[string]string{"id": first.ID}, ""); rec.Code != http.StatusOK {
			t.Fatalf("답 하트: %d %s", rec.Code, rec.Body)
		}
	}
	if !liked(me) || !liked(partner) {
		t.Fatal("하트를 켰는데 답에 보이지 않는다")
	}
	if rec := call(a.HandleLikeAnswer, me, http.MethodPut, map[string]string{"id": first.ID}, ""); rec.Code != http.StatusBadRequest {
		t.Fatalf("내 답에 하트를 눌렀다: %d", rec.Code)
	}
	if rec := call(a.HandleLikeAnswer, stranger, http.MethodPut, map[string]string{"id": first.ID}, ""); rec.Code != http.StatusNotFound {
		t.Fatalf("남의 답에 하트를 눌렀다: %d", rec.Code)
	}
	if rec := call(a.HandleUnlikeAnswer, partner, http.MethodDelete, map[string]string{"id": first.ID}, ""); rec.Code != http.StatusOK || liked(me) {
		t.Fatalf("하트 끄기: %d %s", rec.Code, rec.Body)
	}

	if rec := call(a.HandleUpdateAnswer, me, http.MethodPut, map[string]string{"id": first.ID}, `{"body":"고친 답"}`); rec.Code != http.StatusOK || !strings.Contains(rec.Body.String(), "고친 답") {
		t.Fatalf("답 고치기: %d %s", rec.Code, rec.Body)
	}
	if rec := call(a.HandleUpdateAnswer, partner, http.MethodPut, map[string]string{"id": first.ID}, `{"body":"남의 답"}`); rec.Code != http.StatusNotFound {
		t.Fatalf("상대 답을 고쳤다: %d", rec.Code)
	}
	if rec := call(a.HandleDeleteAnswer, partner, http.MethodDelete, map[string]string{"id": first.ID}, ""); rec.Code != http.StatusNotFound {
		t.Fatalf("상대 답을 지웠다: %d", rec.Code)
	}
	if rec := call(a.HandleDeleteAnswer, me, http.MethodDelete, map[string]string{"id": first.ID}, ""); rec.Code != http.StatusNoContent {
		t.Fatalf("답 지우기: %d %s", rec.Code, rec.Body)
	}
	if got := read(partner, day); len(got.Answers) != 1 || got.Answers[0].Body != "상대 답" {
		t.Fatalf("지운 뒤 목록: %+v", got.Answers)
	}

	// 어제 남긴 답은 고칠 수 없지만 지울 수는 있다.
	var old dailyAnswer
	if err := a.DB.QueryRow(ctx, `insert into daily_answers (user_id, day, body, created_at) values ($1, $2, '어제 답', now() - interval '2 days') returning id::text`,
		me.ID, today).Scan(&old.ID); err != nil {
		t.Fatal(err)
	}
	if rec := call(a.HandleUpdateAnswer, me, http.MethodPut, map[string]string{"id": old.ID}, `{"body":"x"}`); rec.Code != http.StatusForbidden {
		t.Fatalf("지난 답을 고쳤다: %d", rec.Code)
	}
	if rec := call(a.HandleDeleteAnswer, partner, http.MethodDelete, map[string]string{"id": old.ID}, ""); rec.Code != http.StatusNotFound {
		t.Fatalf("상대가 지난 답을 지웠다: %d", rec.Code)
	}
	if rec := call(a.HandleDeleteAnswer, me, http.MethodDelete, map[string]string{"id": old.ID}, ""); rec.Code != http.StatusNoContent {
		t.Fatalf("지난 답 지우기: %d %s", rec.Code, rec.Body)
	}

	if rec := add(me, yesterday, "답"); rec.Code != http.StatusBadRequest {
		t.Fatalf("질문 없는 날에 답을 받아들였다: %d %s", rec.Code, rec.Body)
	}
	if rec := add(me, day, " "); rec.Code != http.StatusBadRequest {
		t.Fatalf("빈 답을 받아들였다: %d", rec.Code)
	}

	// 지웠으면 다시 답할 수 있고, 두 기기에서 한꺼번에 보내도 하나만 남는다.
	codes := make([]int, 5)
	var wg sync.WaitGroup
	for i := range codes {
		wg.Go(func() { codes[i] = add(me, day, "다시 남긴 답").Code })
	}
	wg.Wait()
	slices.Sort(codes)
	if want := []int{http.StatusCreated, http.StatusConflict, http.StatusConflict, http.StatusConflict, http.StatusConflict}; !slices.Equal(codes, want) {
		t.Fatalf("한꺼번에 보낸 답: %v", codes)
	}

	// 여러 번 답할 수 있던 때 남긴 답은 모두 그대로 보이고, 더 남기지는 못한다.
	if _, err := a.DB.Exec(ctx, `insert into daily_answers (user_id, day, body) values ($1, $2, '예전에 더 남긴 답')`, partner.ID, today); err != nil {
		t.Fatal(err)
	}
	if got := read(me, day); len(got.Answers) != 3 {
		t.Fatalf("예전 답이 빠졌다: %+v", got.Answers)
	}
	if rec := add(partner, day, "또 답"); rec.Code != http.StatusConflict {
		t.Fatalf("예전 답이 있는데 더 답했다: %d", rec.Code)
	}
}

// 답만 남긴 날도 달력에 나오고, 글을 쓴 날과 구별된다.
func TestCalendarMarksAnswers(t *testing.T) {
	a := newDBApp(t)
	me, partner := newTestCouple(t, a)
	other, _ := newTestCouple(t, a)
	ctx := context.Background()
	exec := func(sql string, args ...any) {
		t.Helper()
		if _, err := a.DB.Exec(ctx, sql, args...); err != nil {
			t.Fatal(err)
		}
	}
	exec(`insert into entries (user_id, day, body) values ($1, '2026-12-01', '글'), ($2, '2026-12-03', '글')`, me.ID, partner.ID)
	exec(`insert into daily_answers (user_id, day, body) values ($1, '2026-12-01', '답'), ($1, '2026-12-02', '답'), ($1, '2026-12-02', '또 답'),
		($2, '2026-12-01', '답'), ($3, '2026-12-04', '남의 답'), ($1, '2027-01-01', '다음 달 답')`, partner.ID, me.ID, other.ID)

	req := httptest.NewRequest(http.MethodGet, "/api/calendar?month=2026-12", nil)
	rec := httptest.NewRecorder()
	httpx.Handler(a.HandleCalendar).ServeHTTP(rec, req.WithContext(context.WithValue(req.Context(), core.CtxKey{}, me)))
	type mark struct {
		Day                                          string
		Mine, Partner, MineAnswered, PartnerAnswered bool
	}
	var got struct {
		Days []mark `json:"days"`
	}
	if err := json.Unmarshal(rec.Body.Bytes(), &got); err != nil || rec.Code != http.StatusOK {
		t.Fatalf("달력: %d %s", rec.Code, rec.Body)
	}
	want := []mark{
		{Day: "2026-12-01", Mine: true, MineAnswered: true, PartnerAnswered: true},
		{Day: "2026-12-02", PartnerAnswered: true},
		{Day: "2026-12-03", Partner: true},
	}
	if !slices.Equal(got.Days, want) {
		t.Fatalf("달력 표시: %+v", got.Days)
	}
}

// 예전에 질문 답하기를 켜고 남긴 끄적끄적 글은 서버를 켤 때 답으로 옮겨진다.
func TestDailyAnswersMigration(t *testing.T) {
	a := newDBApp(t)
	me, _ := newTestCouple(t, a)
	ctx := context.Background()
	today := core.DayOf(a.Now())
	if _, err := a.DB.Exec(ctx, `alter table entries add column if not exists answers_question boolean not null default false`); err != nil {
		t.Fatal(err)
	}
	var answerID string
	if err := a.DB.QueryRow(ctx, `insert into entries (user_id, day, body, answers_question) values ($1, $2, '질문에 답한 글', true) returning id::text`, me.ID, today).Scan(&answerID); err != nil {
		t.Fatal(err)
	}
	if _, err := a.DB.Exec(ctx, `insert into entries (user_id, day, body) values ($1, $2, '그냥 글')`, me.ID, today.AddDate(0, 0, -1)); err != nil {
		t.Fatal(err)
	}
	if _, err := a.DB.Exec(ctx, core.SchemaSQL); err != nil {
		t.Fatal(err)
	}
	var body string
	if err := a.DB.QueryRow(ctx, `select body from daily_answers where id::text = $1 and user_id = $2 and day = $3`, answerID, me.ID, today).Scan(&body); err != nil || body != "질문에 답한 글" {
		t.Fatalf("옮긴 답: %q %v", body, err)
	}
	var left int
	if err := a.DB.QueryRow(ctx, `select count(*) from entries where user_id = $1`, me.ID).Scan(&left); err != nil || left != 1 {
		t.Fatalf("남은 글 수: %d %v", left, err)
	}
	var hasColumn bool
	if err := a.DB.QueryRow(ctx, `select exists (select 1 from information_schema.columns where table_schema = current_schema() and table_name = 'entries' and column_name = 'answers_question')`).Scan(&hasColumn); err != nil || hasColumn {
		t.Fatalf("answers_question 열이 남았다: %v", err)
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
