package main

import (
	"context"
	"errors"
	"net/http"
	"strings"
	"time"

	"github.com/jackc/pgx/v5"
)

type questionSummary struct {
	ID              string    `json:"id"`
	Title           string    `json:"title"`
	Kind            string    `json:"kind"`
	Mode            string    `json:"mode"`
	AuthorID        string    `json:"authorId"`
	CreatedAt       time.Time `json:"createdAt"`
	MineAnswered    bool      `json:"mineAnswered"`
	PartnerAnswered bool      `json:"partnerAnswered"`
	// 상대가 나를 찔렀고 내가 아직 답하지 않았을 때만 있다.
	PokedAt      *time.Time `json:"pokedAt"`
	MessageCount int        `json:"messageCount"`
	PinnedAt     *time.Time `json:"pinnedAt"`
	ArchivedAt   *time.Time `json:"archivedAt"`
}

type questionOption struct {
	ID       string `json:"id"`
	Label    string `json:"label"`
	AuthorID string `json:"authorId"`
}

type questionAnswer struct {
	OptionID  *string   `json:"optionId"`
	Body      *string   `json:"body"`
	UpdatedAt time.Time `json:"updatedAt"`
}

type questionMessage struct {
	ID        string    `json:"id"`
	AuthorID  string    `json:"authorId"`
	Body      string    `json:"body"`
	CreatedAt time.Time `json:"createdAt"`
}

type questionDetail struct {
	questionSummary
	Options []questionOption `json:"options"`
	Mine    *questionAnswer  `json:"mine"`
	// 각자 답하기에서 아직 공개 전이면 null이다. 상대가 답했는지는 partnerAnswered로 본다.
	Partner   *questionAnswer   `json:"partner"`
	Revealed  bool              `json:"revealed"`
	CanChange bool              `json:"canChange"`
	MyPokeAt  *time.Time        `json:"myPokeAt"`
	Messages  []questionMessage `json:"messages"`
}

// summaryCols는 $1에 보는 사람 id를 받는다.
const summaryCols = `q.id::text, q.title, q.kind, q.mode, q.author_id::text, q.created_at,
	exists (select 1 from question_answers a where a.question_id = q.id and a.user_id = $1),
	exists (select 1 from question_answers a where a.question_id = q.id and a.user_id <> $1),
	(select p.created_at from question_pokes p where p.question_id = q.id and p.from_user_id <> $1),
	(select count(*) from question_messages m where m.question_id = q.id)::int,
	q.pinned_at, q.archived_at`

func scanSummary(row pgx.Row) (questionSummary, error) {
	var s questionSummary
	err := row.Scan(&s.ID, &s.Title, &s.Kind, &s.Mode, &s.AuthorID, &s.CreatedAt, &s.MineAnswered, &s.PartnerAnswered, &s.PokedAt, &s.MessageCount, &s.PinnedAt, &s.ArchivedAt)
	if s.MineAnswered {
		s.PokedAt = nil
	}
	return s, err
}

func likePattern(q string) string {
	return "%" + strings.NewReplacer(`\`, `\\`, "%", `\%`, "_", `\_`).Replace(q) + "%"
}

// GET /api/questions?q=&archived=true — 질문 제목이나 선택지로 찾는다.
// 기본은 보관하지 않은 질문을 고정한 것부터, 그다음 최근에 만든 것부터 준다. archived=true면 보관함을 최근에 보관한 것부터 준다.
func (a *app) handleListQuestions(w http.ResponseWriter, r *http.Request) {
	u := currentUser(r)
	q := strings.TrimSpace(r.URL.Query().Get("q"))
	archived := r.URL.Query().Get("archived") == "true"
	// 보관하면 고정이 풀려서, 두 목록 모두 이 정렬 하나로 된다.
	rows, err := a.db.Query(r.Context(), `select `+summaryCols+` from questions q
		where q.couple_id = $2 and (q.archived_at is not null) = $5 and ($3 = '' or q.title ilike $4 or exists (
			select 1 from question_options o where o.question_id = q.id and o.label ilike $4))
		order by q.pinned_at desc nulls last, q.archived_at desc nulls last, q.created_at desc limit 200`, u.ID, u.CoupleID, q, likePattern(q), archived)
	if err != nil {
		a.internalError(w, r, err)
		return
	}
	list, err := pgx.CollectRows(rows, func(row pgx.CollectableRow) (questionSummary, error) { return scanSummary(row) })
	if err != nil {
		a.internalError(w, r, err)
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"questions": list})
}

// POST /api/questions
func (a *app) handleCreateQuestion(w http.ResponseWriter, r *http.Request) {
	var body struct {
		Title   string   `json:"title"`
		Kind    string   `json:"kind"`
		Mode    string   `json:"mode"`
		Options []string `json:"options"`
	}
	if err := readJSON(r, &body, 16<<10); err != nil {
		writeError(w, http.StatusBadRequest, "요청을 읽지 못했습니다")
		return
	}
	title, err := cleanBody(body.Title, questionTitleMaxRunes)
	if err != nil {
		writeError(w, http.StatusBadRequest, "질문을 적어 주세요")
		return
	}
	if !validKind(body.Kind) || !validMode(body.Mode) {
		writeError(w, http.StatusBadRequest, "질문 종류나 답하는 방식이 올바르지 않습니다")
		return
	}
	var options []string
	if body.Kind == "choice" {
		if options, err = cleanOptions(body.Options); err != nil {
			writeError(w, http.StatusBadRequest, err.Error())
			return
		}
		if len(options) < 2 {
			writeError(w, http.StatusBadRequest, "선택지를 두 개 이상 적어 주세요")
			return
		}
	}

	ctx := r.Context()
	u := currentUser(r)
	tx, err := a.db.Begin(ctx)
	if err != nil {
		a.internalError(w, r, err)
		return
	}
	defer tx.Rollback(ctx)
	var id string
	if err := tx.QueryRow(ctx, `insert into questions (couple_id, author_id, title, kind, mode) values ($1, $2, $3, $4, $5) returning id::text`,
		u.CoupleID, u.ID, title, body.Kind, body.Mode).Scan(&id); err != nil {
		a.internalError(w, r, err)
		return
	}
	for _, label := range options {
		if _, err := tx.Exec(ctx, `insert into question_options (question_id, author_id, label) values ($1, $2, $3)`, id, u.ID, label); err != nil {
			a.internalError(w, r, err)
			return
		}
	}
	if err := tx.Commit(ctx); err != nil {
		a.internalError(w, r, err)
		return
	}
	a.notifyPartner(u, pushNote{Kind: pushQuestion, Title: u.Nickname + "님의 새 질문", Body: clip(title), Path: "/decide/" + id, Thread: "decide"})
	a.respondQuestion(w, r, id, http.StatusCreated)
}

var errQuestionNotFound = errors.New("질문을 찾지 못했습니다")

func (a *app) loadQuestion(ctx context.Context, id string, u user) (questionDetail, error) {
	var d questionDetail
	s, err := scanSummary(a.db.QueryRow(ctx, `select `+summaryCols+` from questions q where q.id::text = $2 and q.couple_id = $3`, u.ID, id, u.CoupleID))
	if errors.Is(err, pgx.ErrNoRows) {
		return d, errQuestionNotFound
	}
	if err != nil {
		return d, err
	}
	d.questionSummary = s
	d.Revealed = answersRevealed(s.Mode, s.MineAnswered, s.PartnerAnswered)
	d.CanChange = canChangeAnswer(s.Mode, s.MineAnswered, s.PartnerAnswered)

	rows, err := a.db.Query(ctx, `select id::text, label, author_id::text from question_options where question_id = $1 order by created_at, label`, s.ID)
	if err != nil {
		return d, err
	}
	if d.Options, err = pgx.CollectRows(rows, func(row pgx.CollectableRow) (questionOption, error) {
		var o questionOption
		return o, row.Scan(&o.ID, &o.Label, &o.AuthorID)
	}); err != nil {
		return d, err
	}

	rows, err = a.db.Query(ctx, `select user_id::text, option_id::text, body, updated_at from question_answers where question_id = $1`, s.ID)
	if err != nil {
		return d, err
	}
	type ownedAnswer struct {
		userID string
		questionAnswer
	}
	answers, err := pgx.CollectRows(rows, func(row pgx.CollectableRow) (ownedAnswer, error) {
		var o ownedAnswer
		return o, row.Scan(&o.userID, &o.OptionID, &o.Body, &o.UpdatedAt)
	})
	if err != nil {
		return d, err
	}
	for i := range answers {
		switch {
		case answers[i].userID == u.ID:
			d.Mine = &answers[i].questionAnswer
		case d.Revealed:
			d.Partner = &answers[i].questionAnswer
		}
	}

	if err := a.db.QueryRow(ctx, `select created_at from question_pokes where question_id = $1 and from_user_id = $2`, s.ID, u.ID).
		Scan(&d.MyPokeAt); err != nil && !errors.Is(err, pgx.ErrNoRows) {
		return d, err
	}

	rows, err = a.db.Query(ctx, `select id::text, user_id::text, body, created_at from question_messages where question_id = $1 order by created_at`, s.ID)
	if err != nil {
		return d, err
	}
	d.Messages, err = pgx.CollectRows(rows, func(row pgx.CollectableRow) (questionMessage, error) {
		var m questionMessage
		return m, row.Scan(&m.ID, &m.AuthorID, &m.Body, &m.CreatedAt)
	})
	return d, err
}

func (a *app) respondQuestion(w http.ResponseWriter, r *http.Request, id string, status int) {
	d, err := a.loadQuestion(r.Context(), id, currentUser(r))
	if errors.Is(err, errQuestionNotFound) {
		writeError(w, http.StatusNotFound, err.Error())
		return
	}
	if err != nil {
		a.internalError(w, r, err)
		return
	}
	writeJSON(w, status, d)
}

// GET /api/questions/{id}
func (a *app) handleGetQuestion(w http.ResponseWriter, r *http.Request) {
	a.respondQuestion(w, r, r.PathValue("id"), http.StatusOK)
}

// withQuestion은 질문이 이 커플의 것인지 확인한 뒤 next를 부르고, 끝나면 바뀐 질문을 돌려준다.
func (a *app) withQuestion(w http.ResponseWriter, r *http.Request, next func(d questionDetail) (int, error)) {
	u := currentUser(r)
	d, err := a.loadQuestion(r.Context(), r.PathValue("id"), u)
	if errors.Is(err, errQuestionNotFound) {
		writeError(w, http.StatusNotFound, err.Error())
		return
	}
	if err != nil {
		a.internalError(w, r, err)
		return
	}
	if status, err := next(d); err != nil {
		a.statusError(w, r, status, err)
		return
	}
	a.respondQuestion(w, r, d.ID, http.StatusOK)
}

// PUT /api/questions/{id}/answer — 선택형은 optionId를, 서술형은 body를 보낸다.
func (a *app) handleAnswerQuestion(w http.ResponseWriter, r *http.Request) {
	var body struct {
		OptionID string `json:"optionId"`
		Body     string `json:"body"`
	}
	if err := readJSON(r, &body, 16<<10); err != nil {
		writeError(w, http.StatusBadRequest, "요청을 읽지 못했습니다")
		return
	}
	u := currentUser(r)
	a.withQuestion(w, r, func(d questionDetail) (int, error) {
		if !d.CanChange {
			return http.StatusForbidden, errors.New("서로 답을 확인한 뒤에는 바꿀 수 없어요")
		}
		var (
			optionID *string
			text     *string
		)
		if d.Kind == "choice" {
			found := false
			for _, o := range d.Options {
				found = found || o.ID == body.OptionID
			}
			if !found {
				return http.StatusBadRequest, errors.New("선택지를 골라 주세요")
			}
			optionID = &body.OptionID
		} else {
			cleaned, err := cleanBody(body.Body, entryMaxRunes)
			if err != nil {
				return http.StatusBadRequest, err
			}
			text = &cleaned
		}
		ctx := r.Context()
		// xmax가 0이면 새로 넣은 행이다. 답을 바꿀 때는 알리지 않고 처음 답했을 때만 알린다.
		var first bool
		if err := a.db.QueryRow(ctx, `
			insert into question_answers (question_id, user_id, option_id, body) values ($1, $2, $3, $4)
			on conflict (question_id, user_id) do update set option_id = excluded.option_id, body = excluded.body, updated_at = now()
			returning xmax = 0`,
			d.ID, u.ID, optionID, text).Scan(&first); err != nil {
			return http.StatusInternalServerError, err
		}
		// 답했으니 상대가 나를 찌른 표시는 지운다.
		if _, err := a.db.Exec(ctx, `delete from question_pokes where question_id = $1 and from_user_id <> $2`, d.ID, u.ID); err != nil {
			return http.StatusInternalServerError, err
		}
		if first {
			a.notifyPartner(u, pushNote{Kind: pushAnswer, Title: u.Nickname + " · " + clip(d.Title), Body: answerNoteBody(d, optionID, text), Path: "/decide/" + d.ID, Thread: "decide"})
		}
		return 0, nil
	})
}

// answerNoteBody는 상대에게 보낼 답 알림 문장이다. 각자 답하기는 둘 다 답할 때까지 답을 숨기므로 내용을 넣지 않는다.
func answerNoteBody(d questionDetail, optionID, text *string) string {
	if d.Mode == "each" {
		if d.PartnerAnswered {
			return "답했어요. 이제 서로의 답이 열렸어요"
		}
		return "답했어요. 나도 답하면 서로의 답이 열려요"
	}
	if text != nil {
		return clip(*text)
	}
	for _, o := range d.Options {
		if optionID != nil && o.ID == *optionID {
			return clip(o.Label)
		}
	}
	return "답했어요"
}

// POST /api/questions/{id}/options — 답하는 사람도 선택지를 더할 수 있다.
func (a *app) handleAddOption(w http.ResponseWriter, r *http.Request) {
	var body struct {
		Label string `json:"label"`
	}
	if err := readJSON(r, &body, 4<<10); err != nil {
		writeError(w, http.StatusBadRequest, "요청을 읽지 못했습니다")
		return
	}
	u := currentUser(r)
	a.withQuestion(w, r, func(d questionDetail) (int, error) {
		if d.Kind != "choice" {
			return http.StatusBadRequest, errors.New("선택형 질문에만 선택지를 더할 수 있어요")
		}
		labels, err := cleanOptions([]string{body.Label})
		if err != nil {
			return http.StatusBadRequest, err
		}
		if len(labels) == 0 {
			return http.StatusBadRequest, errors.New("선택지를 적어 주세요")
		}
		if len(d.Options) >= optionMaxCount {
			return http.StatusBadRequest, errors.New("선택지는 10개까지 둘 수 있어요")
		}
		_, err = a.db.Exec(r.Context(), `insert into question_options (question_id, author_id, label) values ($1, $2, $3) on conflict do nothing`,
			d.ID, u.ID, labels[0])
		return http.StatusInternalServerError, err
	})
}

// POST /api/questions/{id}/messages — 같이 정하기 질문 안의 채팅이다. 일반 채팅은 두지 않는다.
func (a *app) handleAddQuestionMessage(w http.ResponseWriter, r *http.Request) {
	var body struct {
		Body string `json:"body"`
	}
	if err := readJSON(r, &body, 16<<10); err != nil {
		writeError(w, http.StatusBadRequest, "요청을 읽지 못했습니다")
		return
	}
	u := currentUser(r)
	a.withQuestion(w, r, func(d questionDetail) (int, error) {
		if d.Mode != "together" {
			return http.StatusBadRequest, errors.New("같이 정하기 질문에서만 대화할 수 있어요")
		}
		text, err := cleanBody(body.Body, messageMaxRunes)
		if err != nil {
			return http.StatusBadRequest, err
		}
		if _, err = a.db.Exec(r.Context(), `insert into question_messages (question_id, user_id, body) values ($1, $2, $3)`, d.ID, u.ID, text); err != nil {
			return http.StatusInternalServerError, err
		}
		a.notifyPartner(u, pushNote{Kind: pushChat, Title: u.Nickname + " · " + clip(d.Title), Body: clip(text), Path: "/decide/" + d.ID + "/chat", Thread: "decide-" + d.ID})
		return 0, nil
	})
}

// POST /api/questions/{id}/poke — 답하지 않은 상대를 콕 찌른다.
func (a *app) handlePoke(w http.ResponseWriter, r *http.Request) {
	u := currentUser(r)
	a.withQuestion(w, r, func(d questionDetail) (int, error) {
		if err := checkPoke(d.PartnerAnswered, d.MyPokeAt, a.now()); err != nil {
			return http.StatusConflict, err
		}
		_, err := a.db.Exec(r.Context(), `
			insert into question_pokes (question_id, from_user_id) values ($1, $2)
			on conflict (question_id, from_user_id) do update set created_at = now()`, d.ID, u.ID)
		if err != nil {
			return http.StatusInternalServerError, err
		}
		a.notifyPartner(u, pushNote{Kind: pushPoke, Title: u.Nickname, Body: "콕 찔렀어요. 답을 기다리고 있어요: " + clip(d.Title), Path: "/decide/" + d.ID, Thread: "decide"})
		return 0, nil
	})
}

// PUT /api/questions/{id}/pinned — 질문을 목록 맨 위에 고정하거나 푼다. 보관한 질문은 고정하지 않는다.
func (a *app) handlePinQuestion(w http.ResponseWriter, r *http.Request) {
	var body struct {
		Pinned bool `json:"pinned"`
	}
	if err := readJSON(r, &body, 1<<10); err != nil {
		writeError(w, http.StatusBadRequest, "요청을 읽지 못했습니다")
		return
	}
	a.withQuestion(w, r, func(d questionDetail) (int, error) {
		if body.Pinned && d.ArchivedAt != nil {
			return http.StatusBadRequest, errors.New("보관한 질문은 고정할 수 없습니다")
		}
		// 이미 고정한 질문을 다시 고정해도 순서를 바꾸지 않는다.
		_, err := a.db.Exec(r.Context(), `update questions set pinned_at = case when $2 then coalesce(pinned_at, now()) end where id::text = $1`, d.ID, body.Pinned)
		if err != nil {
			return http.StatusInternalServerError, err
		}
		return 0, nil
	})
}

// PUT /api/questions/{id}/archived — 질문을 보관함으로 옮기거나 꺼낸다. 보관하면 고정이 풀린다.
func (a *app) handleArchiveQuestion(w http.ResponseWriter, r *http.Request) {
	var body struct {
		Archived bool `json:"archived"`
	}
	if err := readJSON(r, &body, 1<<10); err != nil {
		writeError(w, http.StatusBadRequest, "요청을 읽지 못했습니다")
		return
	}
	a.withQuestion(w, r, func(d questionDetail) (int, error) {
		_, err := a.db.Exec(r.Context(), `update questions
			set archived_at = case when $2 then coalesce(archived_at, now()) end,
				pinned_at = case when $2 then null else pinned_at end
			where id::text = $1`, d.ID, body.Archived)
		if err != nil {
			return http.StatusInternalServerError, err
		}
		return 0, nil
	})
}

// waitingQuestions는 내가 아직 답하지 않은 질문 수다. 앱바 배지에 쓴다. 보관한 질문은 세지 않는다.
func (a *app) waitingQuestions(ctx context.Context, u user) (int, error) {
	var n int
	err := a.db.QueryRow(ctx, `select count(*) from questions q where q.couple_id = $1 and q.archived_at is null
		and not exists (select 1 from question_answers a where a.question_id = q.id and a.user_id = $2)`, u.CoupleID, u.ID).Scan(&n)
	return n, err
}
