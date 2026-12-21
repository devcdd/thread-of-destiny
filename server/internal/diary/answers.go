package diary

import (
	"context"
	"fmt"
	"net/http"
	"time"

	"github.com/jackc/pgx/v5"

	"thread-of-destiny/server/internal/core"
	"thread-of-destiny/server/internal/httpx"
)

const (
	answerMaxRunes = 1000
	// 한 사람이 한 질문에 남길 수 있는 답 수. 같은 답을 잘못 여러 번 보내 목록이 끝없이 늘지 않게 막는다.
	answersPerDayMax = 20
)

type dailyAnswer struct {
	ID        string    `json:"id"`
	AuthorID  string    `json:"authorId"`
	Day       string    `json:"day"`
	Body      string    `json:"body"`
	CreatedAt time.Time `json:"createdAt"`
	UpdatedAt time.Time `json:"updatedAt"`
	// 끄적끄적 글처럼 쓴 사람이 쓴 날(한국 시간) 안에만 고치고 지운다.
	Editable bool `json:"editable"`
}

const answerCols = `id::text, user_id::text, day, body, created_at, updated_at`

func (a *Service) scanAnswer(row pgx.Row, viewerID string) (dailyAnswer, error) {
	var (
		ans dailyAnswer
		d   time.Time
	)
	if err := row.Scan(&ans.ID, &ans.AuthorID, &d, &ans.Body, &ans.CreatedAt, &ans.UpdatedAt); err != nil {
		return dailyAnswer{}, err
	}
	ans.Day = core.FormatDay(d)
	ans.Editable = ans.AuthorID == viewerID && core.CanEdit(ans.CreatedAt, a.Now())
	return ans, nil
}

func (a *Service) answersOf(ctx context.Context, coupleID, viewerID string, d core.Day) ([]dailyAnswer, error) {
	rows, err := a.DB.Query(ctx, `
		select `+prefixed("x.", answerCols)+` from daily_answers x join users u on u.id = x.user_id
		where u.couple_id = $1 and x.day = $2 order by x.created_at, x.id`, coupleID, d)
	if err != nil {
		return nil, err
	}
	return pgx.CollectRows(rows, func(row pgx.CollectableRow) (dailyAnswer, error) { return a.scanAnswer(row, viewerID) })
}

func readAnswerBody(r *http.Request) (string, error) {
	var body struct {
		Body string `json:"body"`
	}
	if err := httpx.ReadJSON(r, &body, 32<<10); err != nil {
		return "", err
	}
	text, err := core.CleanBody(body.Body, answerMaxRunes)
	if err != nil {
		return "", httpx.BadRequest(err)
	}
	return text, nil
}

// POST /api/days/{day}/answers — 그날 오늘의 질문에 답을 하나 더 남긴다. 지난 날 질문에도 이용권 없이 답한다.
func (a *Service) HandleAddAnswer(w http.ResponseWriter, r *http.Request) error {
	target, err := core.ParseDay(r.PathValue("day"))
	if err != nil {
		return httpx.BadRequest(err)
	}
	text, err := readAnswerBody(r)
	if err != nil {
		return err
	}
	ctx := r.Context()
	u := core.CurrentUser(r)
	question, err := questionOf(ctx, a.DB, target)
	if err != nil {
		return err
	}
	if question == nil {
		return httpx.Error(http.StatusBadRequest, "이 날은 오늘의 질문이 없어요")
	}
	tx, err := a.DB.Begin(ctx)
	if err != nil {
		return err
	}
	defer tx.Rollback(ctx)
	// 같은 사람이 동시에 여러 번 보내도 답 수 제한을 넘지 않게 사용자 행을 잠근다.
	var startedOn time.Time
	if err := tx.QueryRow(ctx, `select c.started_on from users u join couples c on c.id = u.couple_id where u.id = $1 for update of u`, u.ID).
		Scan(&startedOn); err != nil {
		return err
	}
	if _, err := core.CheckWritableDay(target, core.DayOf(a.Now()), startedOn); err != nil {
		return httpx.BadRequest(err)
	}
	var count int
	if err := tx.QueryRow(ctx, `select count(*) from daily_answers where user_id = $1 and day = $2`, u.ID, target).Scan(&count); err != nil {
		return err
	}
	if count >= answersPerDayMax {
		return httpx.Error(http.StatusBadRequest, fmt.Sprintf("한 질문에는 답을 %d개까지 남길 수 있어요", answersPerDayMax))
	}
	ans, err := a.scanAnswer(tx.QueryRow(ctx, `insert into daily_answers (user_id, day, body) values ($1, $2, $3) returning `+answerCols, u.ID, target, text), u.ID)
	if err != nil {
		return err
	}
	if err := tx.Commit(ctx); err != nil {
		return err
	}
	a.NotifyPartner(u, core.PushNote{Kind: core.PushDiary, Title: u.Nickname, Body: answerNoteBody(target, core.DayOf(a.Now())), Path: answersPath(target), Thread: "diary"})
	return httpx.WriteJSON(w, http.StatusCreated, ans)
}

// answersPath는 답 알림을 눌렀을 때 열 주소다. 답은 글 칸에 없어서 화면이 그날의 답 창을 바로 연다.
func answersPath(d core.Day) string {
	return diaryPath(d, "partner") + "&answers=1"
}

func answerNoteBody(target, today core.Day) string {
	if target.Equal(today) {
		return "오늘의 질문에 답했어요"
	}
	return fmt.Sprintf("%d월 %d일 질문에 답했어요", int(target.Month()), target.Day())
}

// PUT /api/answers/{id} — 내 답만 쓴 날 안에 고친다.
func (a *Service) HandleUpdateAnswer(w http.ResponseWriter, r *http.Request) error {
	text, err := readAnswerBody(r)
	if err != nil {
		return err
	}
	ctx := r.Context()
	u := core.CurrentUser(r)
	existing, err := a.scanAnswer(a.DB.QueryRow(ctx, `select `+answerCols+` from daily_answers where id::text = $1 and user_id = $2`, r.PathValue("id"), u.ID), u.ID)
	if err != nil {
		return httpx.NotFound(err, "답을 찾지 못했어요")
	}
	if !existing.Editable {
		return httpx.Error(http.StatusForbidden, "답은 남긴 날에만 수정할 수 있어요")
	}
	ans, err := a.scanAnswer(a.DB.QueryRow(ctx, `update daily_answers set body = $2, updated_at = now() where id = $1 returning `+answerCols, existing.ID, text), u.ID)
	if err != nil {
		return httpx.NotFound(err, "답을 찾지 못했어요")
	}
	return httpx.WriteJSON(w, http.StatusOK, ans)
}

// DELETE /api/answers/{id} — 내 답만 쓴 날 안에 지운다.
func (a *Service) HandleDeleteAnswer(w http.ResponseWriter, r *http.Request) error {
	ctx := r.Context()
	u := core.CurrentUser(r)
	existing, err := a.scanAnswer(a.DB.QueryRow(ctx, `select `+answerCols+` from daily_answers where id::text = $1 and user_id = $2`, r.PathValue("id"), u.ID), u.ID)
	if err != nil {
		return httpx.NotFound(err, "답을 찾지 못했어요")
	}
	if !existing.Editable {
		return httpx.Error(http.StatusForbidden, "답은 남긴 날에만 지울 수 있어요")
	}
	tag, err := a.DB.Exec(ctx, `delete from daily_answers where id = $1`, existing.ID)
	if err := httpx.Affected(tag, err, "답을 찾지 못했어요"); err != nil {
		return err
	}
	return httpx.NoContent(w)
}
