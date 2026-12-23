package diary

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"testing"
	"time"

	"thread-of-destiny/server/internal/core"
	"thread-of-destiny/server/internal/httpx"
)

func TestStatsCounts(t *testing.T) {
	a := newDBApp(t)
	me, partner := newTestCouple(t, a)
	other, otherPartner := newTestCouple(t, a)
	ctx := context.Background()
	exec := func(sql string, args ...any) {
		t.Helper()
		if _, err := a.DB.Exec(ctx, sql, args...); err != nil {
			t.Fatal(err)
		}
	}
	write := func(author core.User, days ...string) {
		t.Helper()
		for _, day := range days {
			exec(`insert into entries (user_id, day, body) values ($1, $2, '가나다')`, author.ID, day)
		}
	}
	// 나는 사흘을 이어 쓰고 하루 걸러 하루 더 썼다. 둘 다 쓴 날은 2일과 3일, 5일이고 그중 이틀이 이어진다.
	write(me, "2026-12-01", "2026-12-02", "2026-12-03", "2026-12-05")
	write(partner, "2026-12-02", "2026-12-03", "2026-12-05", "2026-12-10")
	write(other, "2026-12-01", "2026-12-04")
	write(otherPartner, "2026-12-01", "2026-12-04")

	exec(`insert into daily_answers (user_id, day, body) values ($1, '2026-12-01', '답'), ($1, '2026-12-01', '또 답'), ($1, '2026-12-07', '답'),
		($2, '2026-12-01', '답'), ($2, '2026-12-08', '답'), ($3, '2026-12-07', '남의 답')`, me.ID, partner.ID, other.ID)

	// 상대 글에 내가 글 댓글 둘과 음성 댓글 하나를 달고, 상대가 그 가운데 둘에 하트를 눌렀다.
	exec(`insert into comments (entry_id, user_id, body) select id, $1, '댓글' from entries where user_id = $2 and day in ('2026-12-02', '2026-12-03')`, me.ID, partner.ID)
	addVoiceComment(t, a, partner, me, "2026-12-10", time.Date(2026, 12, 10, 12, 0, 0, 0, time.UTC))
	exec(`insert into comment_likes (comment_id, user_id)
		select c.id, $2 from comments c join entries e on e.id = c.entry_id where c.user_id = $1 and e.day <> '2026-12-03'`, me.ID, partner.ID)
	exec(`insert into entry_likes (entry_id, user_id, count) select id, $2, 7 from entries where user_id = $1 and day = '2026-12-01'`, me.ID, partner.ID)
	// 내 일정 하나와, 내가 상대의 일정으로 대신 등록한 것 하나.
	exec(`insert into schedules (couple_id, author_id, registered_by, title, starts_on, ends_on) values
		($1, $2, null, '운동', '2026-12-01', '2026-12-01'), ($1, $3, $2, '치과', '2026-12-02', '2026-12-02')`, me.CoupleID, me.ID, partner.ID)
	// 놀도감에 본 날을 적어 저절로 생긴 일정은 등록한 일정으로 세지 않는다.
	exec(`insert into schedules (couple_id, author_id, title, starts_on, ends_on, together, from_dex) values ($1, $2, '호프', '2026-12-03', '2026-12-03', true, true)`, me.CoupleID, me.ID)
	exec(`insert into answer_likes (answer_id, user_id) select id, $2 from daily_answers where user_id = $1 and day = '2026-12-01'`, me.ID, partner.ID)

	req := httptest.NewRequest(http.MethodGet, "/api/stats", nil)
	rec := httptest.NewRecorder()
	httpx.Handler(a.HandleStats).ServeHTTP(rec, req.WithContext(context.WithValue(req.Context(), core.CtxKey{}, me)))
	var got struct {
		Mine           personStats `json:"mine"`
		Partner        personStats `json:"partner"`
		BothDays       int         `json:"bothDays"`
		BothStreak     int         `json:"bothStreak"`
		BothAnswerDays int         `json:"bothAnswerDays"`
		AnswerDays     int         `json:"answerDays"`
	}
	if err := json.Unmarshal(rec.Body.Bytes(), &got); err != nil || rec.Code != http.StatusOK {
		t.Fatalf("통계: %d %s", rec.Code, rec.Body)
	}
	if m := got.Mine; m.Entries != 4 || m.Chars != 12 || m.LongestStreak != 3 || m.Answers != 3 || m.Comments != 3 || m.Voices != 1 ||
		m.CommentLikesReceived != 2 || m.AnswerLikesReceived != 2 || m.LikesReceived != 7 || m.FirstDay == nil || *m.FirstDay != "2026-12-01" {
		t.Errorf("내 통계: %+v", m)
	}
	if p := got.Partner; p.Entries != 4 || p.LongestStreak != 2 || p.Answers != 2 || p.Comments != 0 || p.CommentLikesReceived != 0 || p.AnswerLikesReceived != 0 || p.LikesReceived != 0 {
		t.Errorf("상대 통계: %+v", p)
	}
	if got.Mine.Schedules != 2 || got.Partner.Schedules != 0 {
		t.Errorf("대신 등록한 일정은 등록한 사람의 수로 세야 한다: 나 %d, 상대 %d", got.Mine.Schedules, got.Partner.Schedules)
	}
	if got.BothDays != 3 || got.BothStreak != 2 || got.BothAnswerDays != 1 || got.AnswerDays != 3 {
		t.Errorf("둘 다 쓴 날 %d, 둘 다 이어 쓴 날 %d, 둘 다 답한 질문 %d, 답이 있는 질문 %d", got.BothDays, got.BothStreak, got.BothAnswerDays, got.AnswerDays)
	}
}

func TestStatsEmpty(t *testing.T) {
	a := newDBApp(t)
	me, _ := newTestCouple(t, a)
	req := httptest.NewRequest(http.MethodGet, "/api/stats", nil)
	rec := httptest.NewRecorder()
	httpx.Handler(a.HandleStats).ServeHTTP(rec, req.WithContext(context.WithValue(req.Context(), core.CtxKey{}, me)))
	var got struct {
		Mine       personStats `json:"mine"`
		BothStreak int         `json:"bothStreak"`
	}
	if err := json.Unmarshal(rec.Body.Bytes(), &got); err != nil || rec.Code != http.StatusOK {
		t.Fatalf("통계: %d %s", rec.Code, rec.Body)
	}
	if got.Mine.LongestStreak != 0 || got.Mine.Answers != 0 || got.BothStreak != 0 || got.Mine.FirstDay != nil {
		t.Errorf("아무것도 안 남겼으면 모두 0이어야 한다: %+v", got)
	}
}
