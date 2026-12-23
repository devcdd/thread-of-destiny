package decide

import (
	"context"
	"errors"
	"fmt"
	"net/http"
	"slices"
	"strings"
	"time"

	"github.com/jackc/pgx/v5"

	"thread-of-destiny/server/internal/core"
	"thread-of-destiny/server/internal/httpx"
)

type questionSummary struct {
	ID        string    `json:"id"`
	Title     string    `json:"title"`
	Kind      string    `json:"kind"`
	Mode      string    `json:"mode"`
	AuthorID  string    `json:"authorId"`
	CreatedAt time.Time `json:"createdAt"`
	// 상대가 답한 뒤에 질문 글을 고친 때
	EditedAt        *time.Time `json:"editedAt"`
	MineAnswered    bool       `json:"mineAnswered"`
	PartnerAnswered bool       `json:"partnerAnswered"`
	// false면 만든 사람은 묻기만 한 질문이다.
	AuthorAnswers bool `json:"authorAnswers"`
	// 내가 답할 차례다. 탭 배지에 세는 질문이다.
	AwaitsMe bool `json:"awaitsMe"`
	// 상대의 답이 남았다. 묻기만 한 상대는 기다리지 않는다.
	AwaitsPartner bool `json:"awaitsPartner"`
	// 상대가 나를 찔렀고 내가 아직 답하지 않았을 때만 있다.
	PokedAt *time.Time `json:"pokedAt"`
	// 찔린 내가 이따 답하겠다고 한 때
	LaterAt *time.Time `json:"laterAt"`
	// 내가 찌른 상대가 이따 답하겠다고 한 때. 있으면 답할 때까지 다시 찌를 수 없다.
	PartnerLaterAt *time.Time `json:"partnerLaterAt"`
	MessageCount   int        `json:"messageCount"`
	PinnedAt       *time.Time `json:"pinnedAt"`
	ArchivedAt     *time.Time `json:"archivedAt"`
	// 고르기 질문에 둘 다 답했을 때만 있다. 같은 선택지를 골랐으면 true다. 각자 답하기도 둘 다 답하면 답이 열려서 알려도 된다.
	Matched *bool `json:"matched"`
	// 답이 갈린 뒤에 고른 결론. 아직 고르지 않았거나 둘이 같은 답을 골랐으면 null이다.
	Decision *questionDecision `json:"decision"`
	// 정해진 선택지의 글자. 둘이 같이 고른 것이거나, 결론으로 고른 것이거나, 묻기만 한 질문에 상대가 고른 것이다.
	Result *string `json:"result"`
	// 내가 이 질문의 대화를 마지막으로 본 뒤에 상대가 남긴 메시지 수
	UnreadCount int `json:"unreadCount"`
	// 목록에서 들어갈 묶음. listSections 가운데 하나다.
	Section string `json:"section"`
}

type questionDecision struct {
	OptionID string    `json:"optionId"`
	By       *string   `json:"by"`
	At       time.Time `json:"at"`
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
	// 같이 정하기에서 상대도 답한 뒤에 답을 바꿨을 때만 있다.
	ChangedAt *time.Time `json:"changedAt"`
}

type questionMessage struct {
	ID        string     `json:"id"`
	AuthorID  string     `json:"authorId"`
	Body      string     `json:"body"`
	CreatedAt time.Time  `json:"createdAt"`
	EditedAt  *time.Time `json:"editedAt"`
	// 지운 때. 있으면 Body는 deletedMessageBody다.
	DeletedAt *time.Time `json:"deletedAt"`
}

// 지운 메시지의 글 대신 남기는 말. deletedAt을 모르는 예전 화면도 빈 말풍선 대신 이 말을 보여 준다.
const deletedMessageBody = "지운 메시지예요"

type questionDetail struct {
	questionSummary
	Options []questionOption `json:"options"`
	Mine    *questionAnswer  `json:"mine"`
	// 각자 답하기에서 아직 공개 전이면 null이다. 상대가 답했는지는 partnerAnswered로 본다.
	Partner   *questionAnswer `json:"partner"`
	Revealed  bool            `json:"revealed"`
	CanChange bool            `json:"canChange"`
	// 내가 만든 질문이고 상대가 아직 답하지 않았으면 고치거나 지울 수 있다.
	CanEdit bool `json:"canEdit"`
	// 내가 만든 질문이면 상대가 답한 뒤에도 질문 글은 고칠 수 있다.
	CanEditTitle bool              `json:"canEditTitle"`
	MyPokeAt     *time.Time        `json:"myPokeAt"`
	Messages     []questionMessage `json:"messages"`
}

func (a questionAnswer) sameAs(b questionAnswer) bool {
	return sameText(a.OptionID, b.OptionID) && sameText(a.Body, b.Body)
}

func sameText(a, b *string) bool {
	if a == nil || b == nil {
		return a == b
	}
	return *a == *b
}

func (s questionSummary) form() questionForm {
	return questionForm{Kind: s.Kind, Mode: s.Mode, AuthorAnswers: s.AuthorAnswers}
}

func (d questionDetail) labelOf(optionID string) (string, bool) {
	for _, o := range d.Options {
		if o.ID == optionID {
			return o.Label, true
		}
	}
	return "", false
}

// answerText는 답을 글자로 준다. 고르기면 고른 선택지, 직접 쓰기면 쓴 글이다.
func (d questionDetail) answerText(a questionAnswer) (string, bool) {
	if a.OptionID != nil {
		return d.labelOf(*a.OptionID)
	}
	if a.Body != nil {
		return *a.Body, true
	}
	return "", false
}

// unreadMessages는 질문 q의 대화에서 $1(보는 사람)이 마지막으로 본 뒤에 상대가 남긴 메시지를 고른다. 한 번도 보지 않았으면 상대 메시지 전부다.
const unreadMessages = `from question_messages m where m.question_id = q.id and m.user_id <> $1 and m.deleted_at is null
	and m.created_at > coalesce((select r.read_at from question_reads r where r.question_id = q.id and r.user_id = $1), '-infinity')`

// answeredCond는 질문 q에 who가 답했는지 보는 조건이다. chatIsAnswer인 질문은 대화를 남긴 것도 답으로 본다. 묻기만 한 사람이 대화에 남긴 말은 답이 아니다.
func answeredCond(who string) string {
	return `(exists (select 1 from question_answers a where a.question_id = q.id and a.user_id ` + who + `)
		or q.kind = 'text' and q.mode = 'together' and exists (select 1 from question_messages m
			where m.question_id = q.id and m.user_id ` + who + ` and m.deleted_at is null and (q.author_answers or m.user_id <> q.author_id)))`
}

// 아래 조건과 칸은 모두 $1에 보는 사람 id를 받는다.
var (
	mineAnswered    = answeredCond("= $1")
	partnerAnswered = answeredCond("<> $1")
	// 내가 만든 질문은 상대가 답하기 전까지 내 차례로 세지 않는다. 물어보자마자 내 배지가 느는 것을 막는다.
	awaitsMe      = `(not ` + mineAnswered + ` and (q.author_id <> $1 or q.author_answers and ` + partnerAnswered + `))`
	awaitsPartner = `(not ` + partnerAnswered + ` and (q.author_id = $1 or q.author_answers))`
	// 내가 답할 차례이거나 상대가 남긴 새 대화가 있다. 배지에 세는 질문이고 목록에서는 me 묶음이다.
	needsMe = `(` + awaitsMe + ` or exists (select 1 ` + unreadMessages + `))`
	section = `case when q.archived_at is not null then 'archived' when ` + needsMe + ` then 'me' when q.pinned_at is not null then 'pinned'
		when ` + awaitsPartner + ` then 'partner' else 'done' end`
)

// listSections는 목록에 묶음이 보이는 차례다. 고정한 질문도 내가 볼 것이 있으면 me에 들어가서, 묶음에 적힌 수가 배지와 늘 같다.
const listSections = `array['pinned', 'me', 'partner', 'done', 'archived']`

var summaryCols = `q.id::text, q.title, q.kind, q.mode, q.author_id::text, q.created_at, q.edited_at,
	` + mineAnswered + `, ` + partnerAnswered + `, q.author_answers, ` + awaitsMe + `, ` + awaitsPartner + `,
	(select p.created_at from question_pokes p where p.question_id = q.id and p.from_user_id <> $1),
	(select p.later_at from question_pokes p where p.question_id = q.id and p.from_user_id <> $1),
	(select p.later_at from question_pokes p where p.question_id = q.id and p.from_user_id = $1),
	(select count(*) from question_messages m where m.question_id = q.id and m.deleted_at is null)::int,
	q.pinned_at, q.archived_at,
	(select count(a.option_id) = 2 and count(distinct a.option_id) = 1 from question_answers a where a.question_id = q.id),
	(select count(*) ` + unreadMessages + `)::int, ` + section + `,
	q.decided_option_id::text, q.decided_by::text, q.decided_at,
	(select o.label from question_options o where o.id = coalesce((select (array_agg(a.option_id))[1] from question_answers a
		where a.question_id = q.id having count(distinct a.option_id) = 1
			and (count(*) = 2 or not q.author_answers and bool_and(a.user_id <> q.author_id))), q.decided_option_id))`

func scanSummary(row pgx.Row) (questionSummary, error) {
	var (
		s                    questionSummary
		matched              bool
		decidedID, decidedBy *string
		decidedAt            *time.Time
	)
	err := row.Scan(&s.ID, &s.Title, &s.Kind, &s.Mode, &s.AuthorID, &s.CreatedAt, &s.EditedAt, &s.MineAnswered, &s.PartnerAnswered, &s.AuthorAnswers, &s.AwaitsMe, &s.AwaitsPartner, &s.PokedAt, &s.LaterAt, &s.PartnerLaterAt, &s.MessageCount, &s.PinnedAt, &s.ArchivedAt, &matched, &s.UnreadCount, &s.Section,
		&decidedID, &decidedBy, &decidedAt, &s.Result)
	if s.MineAnswered {
		s.PokedAt, s.LaterAt = nil, nil
	}
	if s.PartnerAnswered {
		s.PartnerLaterAt = nil
	}
	if s.Kind == "choice" && s.MineAnswered && s.PartnerAnswered {
		s.Matched = &matched
	}
	if decidedID != nil && decidedAt != nil {
		s.Decision = &questionDecision{OptionID: *decidedID, By: decidedBy, At: *decidedAt}
	}
	return s, err
}

func likePattern(q string) string {
	return "%" + strings.NewReplacer(`\`, `\\`, "%", `\%`, "_", `\_`).Replace(q) + "%"
}

// questionsPage는 목록을 한 번에 주는 수다. 더 있으면 nextOffset으로 이어 받는다.
const questionsPage = 200

// searchCond는 찾는 말($2, 빈 말이면 모두)이 질문, 선택지, 글로 쓴 답, 대화 가운데 하나에 있는지다. $3은 likePattern이다.
// 각자 답하기에서 아직 열리지 않은 상대의 답은 찾는 것만으로도 드러나서 뺀다.
const searchCond = `($2 = '' or q.title ilike $3
	or exists (select 1 from question_options o where o.question_id = q.id and o.label ilike $3)
	or exists (select 1 from question_messages m where m.question_id = q.id and m.deleted_at is null and m.body ilike $3)
	or exists (select 1 from question_answers a where a.question_id = q.id and a.body ilike $3 and (a.user_id = $1 or q.mode = 'together'
		or exists (select 1 from question_answers mine where mine.question_id = q.id and mine.user_id = $1))))`

// GET /api/questions?q=&archived=true&offset=N — 질문과 선택지, 글로 쓴 답, 대화로 찾는다.
// 찾을 때는 보고 있지 않은 쪽(진행 중이면 보관함)에 있는 수를 첫 쪽의 elsewhere로 같이 준다.
// 기본은 보관하지 않은 질문을 listSections 차례로 묶어서, 묶음 안에서는 최근에 만든 것부터 준다. archived=true면 보관함을 최근에 보관한 것부터 준다.
// 쪽을 넘기는 사이에 차례가 바뀔 수 있지만, 바뀌면 화면이 받은 쪽을 모두 다시 받아서 offset으로 넘긴다.
func (a *Service) HandleListQuestions(w http.ResponseWriter, r *http.Request) error {
	offset, err := httpx.ReadOffset(r)
	if err != nil {
		return err
	}
	u := core.CurrentUser(r)
	q := strings.TrimSpace(r.URL.Query().Get("q"))
	archived := r.URL.Query().Get("archived") == "true"
	// 보관하면 고정이 풀려서, 두 목록 모두 이 정렬 하나로 된다. 한 개 더 받아서 다음 쪽이 있는지 본다.
	rows, err := a.DB.Query(r.Context(), `select `+summaryCols+` from questions q
		where q.couple_id = $4 and (q.archived_at is not null) = $5 and `+searchCond+`
		order by array_position(`+listSections+`, `+section+`), q.pinned_at desc nulls last, q.archived_at desc nulls last, q.created_at desc, q.id
		limit $6 offset $7`, u.ID, q, likePattern(q), u.CoupleID, archived, questionsPage+1, offset)
	if err != nil {
		return err
	}
	list, err := pgx.CollectRows(rows, func(row pgx.CollectableRow) (questionSummary, error) { return scanSummary(row) })
	if err != nil {
		return err
	}
	var next *int
	if len(list) > questionsPage {
		list = list[:questionsPage]
		n := offset + questionsPage
		next = &n
	}
	elsewhere := 0
	if q != "" && offset == 0 {
		if err := a.DB.QueryRow(r.Context(), `select count(*) from questions q where q.couple_id = $4 and (q.archived_at is null) = $5 and `+searchCond,
			u.ID, q, likePattern(q), u.CoupleID, archived).Scan(&elsewhere); err != nil {
			return err
		}
	}
	return httpx.WriteJSON(w, http.StatusOK, map[string]any{"questions": list, "nextOffset": next, "elsewhere": elsewhere})
}

// POST /api/questions — 고르기 질문은 answer에 만든 사람이 같이 고른 선택지의 글자를 보낼 수 있다. 보내면 내 답으로 같이 적는다.
// 선택지는 보낸 차례대로 보인다. authorAnswers가 false면 만든 사람은 묻기만 하고, 비우면 같이 답한다.
func (a *Service) HandleCreateQuestion(w http.ResponseWriter, r *http.Request) error {
	var body struct {
		Title         string   `json:"title"`
		Kind          string   `json:"kind"`
		Mode          string   `json:"mode"`
		Options       []string `json:"options"`
		Answer        *string  `json:"answer"`
		AuthorAnswers *bool    `json:"authorAnswers"`
	}
	if err := httpx.ReadJSON(r, &body, 16<<10); err != nil {
		return err
	}
	title, err := core.CleanBody(body.Title, questionTitleMaxRunes)
	if err != nil {
		return httpx.Error(http.StatusBadRequest, "질문을 적어 주세요")
	}
	form, err := cleanForm(body.Kind, body.Mode, body.AuthorAnswers, body.Answer != nil)
	if err != nil {
		return httpx.BadRequest(err)
	}
	var options []string
	if form.Kind == "choice" {
		if options, err = cleanOptions(body.Options); err != nil {
			return httpx.BadRequest(err)
		}
		if len(options) < 2 {
			return httpx.Error(http.StatusBadRequest, "선택지를 두 개 이상 적어 주세요")
		}
		if body.Answer != nil && !slices.Contains(options, strings.TrimSpace(*body.Answer)) {
			return httpx.Error(http.StatusBadRequest, "내 답은 선택지 가운데서 골라 주세요")
		}
	}

	ctx := r.Context()
	u := core.CurrentUser(r)
	tx, err := a.DB.Begin(ctx)
	if err != nil {
		return err
	}
	defer tx.Rollback(ctx)
	var id string
	if err := tx.QueryRow(ctx, `insert into questions (couple_id, author_id, title, kind, mode, author_answers) values ($1, $2, $3, $4, $5, $6) returning id::text`,
		u.CoupleID, u.ID, title, form.Kind, form.Mode, form.AuthorAnswers).Scan(&id); err != nil {
		return err
	}
	for _, label := range options {
		// 목록은 created_at 차례라서, 한 트랜잭션 안에서도 늘어나는 clock_timestamp로 적은 차례를 남긴다.
		var optionID string
		if err := tx.QueryRow(ctx, `insert into question_options (question_id, author_id, label, created_at) values ($1, $2, $3, clock_timestamp()) returning id::text`,
			id, u.ID, label).Scan(&optionID); err != nil {
			return err
		}
		if body.Answer != nil && label == strings.TrimSpace(*body.Answer) {
			if _, err := tx.Exec(ctx, `insert into question_answers (question_id, user_id, option_id) values ($1, $2, $3)`, id, u.ID, optionID); err != nil {
				return err
			}
		}
	}
	if err := tx.Commit(ctx); err != nil {
		return err
	}
	a.NotifyPartner(u, core.PushNote{Kind: core.PushQuestion, Title: u.Nickname + "님의 새 질문", Body: core.Clip(title), Path: "/decide/" + id, Thread: "decide"})
	return a.respondQuestion(w, r, id, http.StatusCreated)
}

var errQuestionNotFound = httpx.Error(http.StatusNotFound, "질문을 찾지 못했어요")

func loadQuestion(ctx context.Context, db core.Reader, id string, u core.User) (questionDetail, error) {
	var d questionDetail
	s, err := scanSummary(db.QueryRow(ctx, `select `+summaryCols+` from questions q where q.id::text = $2 and q.couple_id = $3`, u.ID, id, u.CoupleID))
	if errors.Is(err, pgx.ErrNoRows) {
		return d, errQuestionNotFound
	}
	if err != nil {
		return d, err
	}
	d.questionSummary = s
	d.Revealed = answersRevealed(s.Mode, s.MineAnswered, s.PartnerAnswered)
	d.CanChange = canChangeAnswer(s.Mode, s.MineAnswered, s.PartnerAnswered)

	rows, err := db.Query(ctx, `select id::text, label, author_id::text from question_options where question_id = $1 order by created_at, label`, s.ID)
	if err != nil {
		return d, err
	}
	if d.Options, err = pgx.CollectRows(rows, func(row pgx.CollectableRow) (questionOption, error) {
		var o questionOption
		return o, row.Scan(&o.ID, &o.Label, &o.AuthorID)
	}); err != nil {
		return d, err
	}

	rows, err = db.Query(ctx, `select user_id::text, option_id::text, body, updated_at, changed_at from question_answers where question_id = $1`, s.ID)
	if err != nil {
		return d, err
	}
	type ownedAnswer struct {
		userID string
		questionAnswer
	}
	answers, err := pgx.CollectRows(rows, func(row pgx.CollectableRow) (ownedAnswer, error) {
		var o ownedAnswer
		return o, row.Scan(&o.userID, &o.OptionID, &o.Body, &o.UpdatedAt, &o.ChangedAt)
	})
	if err != nil {
		return d, err
	}
	d.CanEditTitle = s.AuthorID == u.ID
	d.CanEdit = canEditQuestion(s.AuthorID, u.ID, false)
	for i := range answers {
		if answers[i].userID == u.ID {
			d.Mine = &answers[i].questionAnswer
			continue
		}
		d.CanEdit = canEditQuestion(s.AuthorID, u.ID, true)
		if d.Revealed {
			d.Partner = &answers[i].questionAnswer
		}
	}

	if err := db.QueryRow(ctx, `select created_at from question_pokes where question_id = $1 and from_user_id = $2`, s.ID, u.ID).
		Scan(&d.MyPokeAt); err != nil && !errors.Is(err, pgx.ErrNoRows) {
		return d, err
	}

	rows, err = db.Query(ctx, `select id::text, user_id::text, body, created_at, edited_at, deleted_at from question_messages where question_id = $1 order by created_at`, s.ID)
	if err != nil {
		return d, err
	}
	d.Messages, err = pgx.CollectRows(rows, func(row pgx.CollectableRow) (questionMessage, error) {
		var m questionMessage
		return m, row.Scan(&m.ID, &m.AuthorID, &m.Body, &m.CreatedAt, &m.EditedAt, &m.DeletedAt)
	})
	return d, err
}

func (a *Service) respondQuestion(w http.ResponseWriter, r *http.Request, id string, status int) error {
	d, err := loadQuestion(r.Context(), a.DB, id, core.CurrentUser(r))
	if err != nil {
		return err
	}
	return httpx.WriteJSON(w, status, d)
}

// GET /api/questions/{id}
func (a *Service) HandleGetQuestion(w http.ResponseWriter, r *http.Request) error {
	return a.respondQuestion(w, r, r.PathValue("id"), http.StatusOK)
}

// withQuestion은 질문이 이 커플의 것인지 확인한 뒤 next를 부르고, 끝나면 바뀐 질문을 돌려준다.
func (a *Service) withQuestion(w http.ResponseWriter, r *http.Request, next func(d questionDetail) error) error {
	d, err := loadQuestion(r.Context(), a.DB, r.PathValue("id"), core.CurrentUser(r))
	if err != nil {
		return err
	}
	if err := next(d); err != nil {
		return err
	}
	return a.respondQuestion(w, r, d.ID, http.StatusOK)
}

// changeQuestion은 질문 행을 잠근 채 next를 부르고, 끝나면 바뀐 질문을 돌려준다. 두 사람이 같은 질문을 동시에 바꾸면 뒤에 온 쪽은 앞의 것이 반영된 질문을 받는다.
// next가 돌려준 notify는 커밋한 뒤에 부른다. 먼저 알리면 상대 화면이 바뀌기 전 질문을 받아 간다.
func (a *Service) changeQuestion(w http.ResponseWriter, r *http.Request, next func(tx pgx.Tx, d questionDetail) (notify func(), err error)) error {
	ctx, u, id := r.Context(), core.CurrentUser(r), r.PathValue("id")
	tx, err := a.DB.Begin(ctx)
	if err != nil {
		return err
	}
	defer tx.Rollback(ctx)
	if _, err := tx.Exec(ctx, `select 1 from questions where id::text = $1 and couple_id = $2 for update`, id, u.CoupleID); err != nil {
		return err
	}
	d, err := loadQuestion(ctx, tx, id, u)
	if err != nil {
		return err
	}
	notify, err := next(tx, d)
	if err != nil {
		return err
	}
	if err := tx.Commit(ctx); err != nil {
		return err
	}
	if notify != nil {
		notify()
	}
	return a.respondQuestion(w, r, d.ID, http.StatusOK)
}

var (
	errEditLocked   = httpx.Error(http.StatusConflict, "상대가 답한 질문은 질문 글만 수정할 수 있어요")
	errDeleteLocked = httpx.Error(http.StatusConflict, "상대가 답한 질문은 지울 수 없어요")
)

// checkEditable은 만든 사람이 아니면 403을, 상대가 이미 답했으면 locked를 준다.
func checkEditable(d questionDetail, u core.User, locked error) error {
	if d.AuthorID != u.ID {
		return httpx.Error(http.StatusForbidden, "내가 만든 질문만 수정하거나 지울 수 있어요")
	}
	if !d.CanEdit {
		return locked
	}
	return nil
}

// PUT /api/questions/{id} — 만든 사람이 상대가 답하기 전까지 질문과 선택지, 종류를 고친다. 상대에게 다시 알리지 않는다.
// title만 보내면 질문 글만 고친다. 이것은 상대가 답한 뒤에도 되고, 그때는 고친 때를 남겨 상대도 바뀐 것을 알게 한다.
// options는 고르기 질문에만 쓴다. 있던 선택지는 id를 같이 보내야 목록의 자리와 그 선택지를 고른 내 답이 남는다.
// kind와 mode를 비우면 종류를 그대로 둔다. 고르기와 직접 쓰기 사이를 바꾸면 내가 먼저 한 답은 지워진다.
func (a *Service) HandleUpdateQuestion(w http.ResponseWriter, r *http.Request) error {
	var body struct {
		Title         string         `json:"title"`
		Options       []editedOption `json:"options"`
		Kind          string         `json:"kind"`
		Mode          string         `json:"mode"`
		AuthorAnswers *bool          `json:"authorAnswers"`
	}
	if err := httpx.ReadJSON(r, &body, 16<<10); err != nil {
		return err
	}
	title, err := core.CleanBody(body.Title, questionTitleMaxRunes)
	if err != nil {
		return httpx.Error(http.StatusBadRequest, "질문을 적어 주세요")
	}
	u := core.CurrentUser(r)
	isTitleOnly := body.Options == nil && body.Kind == "" && body.Mode == ""
	return a.changeQuestion(w, r, func(tx pgx.Tx, d questionDetail) (func(), error) {
		if err := checkEditable(d, u, errEditLocked); err != nil && !(isTitleOnly && d.CanEditTitle) {
			return nil, err
		}
		form := d.form()
		if body.Kind != "" || body.Mode != "" {
			if form, err = cleanForm(body.Kind, body.Mode, body.AuthorAnswers, d.Mine != nil && body.Kind == d.Kind); err != nil {
				return nil, httpx.BadRequest(err)
			}
		}
		// 답을 가리는 종류로 바꾸면 나눈 대화를 둘 다 볼 수 없게 된다.
		if form != d.form() && d.MessageCount > 0 {
			return nil, httpx.Error(http.StatusConflict, "대화를 나눈 질문은 종류를 바꿀 수 없어요")
		}
		var options []editedOption
		if form.Kind == "choice" && !isTitleOnly {
			if options, err = cleanEditedOptions(body.Options, d.Options); err != nil {
				return nil, httpx.BadRequest(err)
			}
			if len(options) < 2 {
				return nil, httpx.Error(http.StatusBadRequest, "선택지를 두 개 이상 적어 주세요")
			}
		}
		ctx := r.Context()
		// 고른 답은 글로, 쓴 답은 선택지로 옮길 수 없다. 상대는 아직 답하지 않았으니 만든 사람의 답만 해당한다.
		if form.Kind != d.Kind {
			if _, err := tx.Exec(ctx, `delete from question_answers where question_id = $1`, d.ID); err != nil {
				return nil, err
			}
		}
		if _, err := tx.Exec(ctx, `update questions set title = $2, kind = $3, mode = $4, author_answers = $5,
				edited_at = case when $6 and title <> $2 then now() else edited_at end where id = $1`,
			d.ID, title, form.Kind, form.Mode, form.AuthorAnswers, d.PartnerAnswered); err != nil {
			return nil, err
		}
		if isTitleOnly {
			return nil, nil
		}
		if err := replaceOptions(ctx, tx, d, u, options); err != nil {
			return nil, err
		}
		after, err := loadQuestion(ctx, tx, d.ID, u)
		if err != nil {
			return nil, err
		}
		isFixed, err := fixAnswerNotes(ctx, tx, u, d, after)
		if err != nil || !isFixed {
			return nil, err
		}
		return func() { a.Changes.Bump(*u.CoupleID, "", a.Now(), core.AreaInbox) }, nil
	})
}

// replaceOptions는 options에 없는 선택지를 지우고, 남은 것의 글자를 고치고, 새것을 적은 차례대로 뒤에 붙인다.
// 지운 선택지를 고른 답은 같이 지워진다. 상대는 아직 답하지 않았으니 만든 사람의 답만 해당한다.
func replaceOptions(ctx context.Context, tx pgx.Tx, d questionDetail, u core.User, options []editedOption) error {
	// nil로 보내면 null이 되어 아무것도 지우지 못한다.
	kept := []string{}
	labelOf := map[string]string{}
	for _, o := range d.Options {
		labelOf[o.ID] = o.Label
	}
	var changed []editedOption
	for _, o := range options {
		if o.ID == "" {
			continue
		}
		kept = append(kept, o.ID)
		if labelOf[o.ID] != o.Label {
			changed = append(changed, o)
		}
	}
	if _, err := tx.Exec(ctx, `delete from question_options where question_id::text = $1 and not (id::text = any($2))`, d.ID, kept); err != nil {
		return err
	}
	// 두 선택지의 글자를 맞바꾸면 (question_id, label) 유일 조건에 걸려서, 먼저 겹칠 수 없는 id로 비켜 둔다. id는 선택지 최대 글자 수보다 길다.
	for _, o := range changed {
		if _, err := tx.Exec(ctx, `update question_options set label = id::text where id::text = $1`, o.ID); err != nil {
			return err
		}
	}
	for _, o := range changed {
		if _, err := tx.Exec(ctx, `update question_options set label = $2 where id::text = $1`, o.ID, o.Label); err != nil {
			return err
		}
	}
	for _, o := range options {
		if o.ID != "" {
			continue
		}
		if _, err := tx.Exec(ctx, `insert into question_options (question_id, author_id, label, created_at) values ($1, $2, $3, clock_timestamp())`, d.ID, u.ID, o.Label); err != nil {
			return err
		}
	}
	return nil
}

// DELETE /api/questions/{id} — 만든 사람이 상대가 답하기 전까지 지운다. 상대에게 이미 간 알림과 소식은 그대로 두고, 그 주소로 열면 찾지 못했다고 답한다.
func (a *Service) HandleDeleteQuestion(w http.ResponseWriter, r *http.Request) error {
	u := core.CurrentUser(r)
	d, err := loadQuestion(r.Context(), a.DB, r.PathValue("id"), u)
	if err != nil {
		return err
	}
	if err := checkEditable(d, u, errDeleteLocked); err != nil {
		return err
	}
	tag, err := a.DB.Exec(r.Context(), `delete from questions q where q.id::text = $1 and q.author_id::text = $2
		and not exists (select 1 from question_answers a where a.question_id = q.id and a.user_id::text <> $2)`, d.ID, u.ID)
	if err != nil {
		return err
	}
	if tag.RowsAffected() == 0 {
		return errDeleteLocked
	}
	return httpx.NoContent(w)
}

// PUT /api/questions/{id}/answer — 선택형은 optionId를, 서술형은 body를 보낸다.
func (a *Service) HandleAnswerQuestion(w http.ResponseWriter, r *http.Request) error {
	var body struct {
		OptionID string `json:"optionId"`
		Body     string `json:"body"`
	}
	if err := httpx.ReadJSON(r, &body, 16<<10); err != nil {
		return err
	}
	u := core.CurrentUser(r)
	return a.changeQuestion(w, r, func(tx pgx.Tx, d questionDetail) (func(), error) {
		if !d.CanChange {
			return nil, httpx.Error(http.StatusForbidden, "서로 답을 확인한 뒤에는 바꿀 수 없어요")
		}
		var answer questionAnswer
		if d.Kind == "choice" {
			if _, found := d.labelOf(body.OptionID); !found {
				return nil, httpx.Error(http.StatusBadRequest, "선택지를 골라 주세요")
			}
			answer.OptionID = &body.OptionID
		} else {
			cleaned, err := core.CleanBody(body.Body, core.EntryMaxRunes)
			if err != nil {
				return nil, httpx.BadRequest(err)
			}
			answer.Body = &cleaned
		}
		ctx, before := r.Context(), d.Mine
		// 각자 답하기는 열리기 전에만 바꿀 수 있어서 상대가 아는 답이 달라지는 일이 없다.
		isShownChanged := d.Mode == "together" && before != nil && !before.sameAs(answer)
		// 상대가 답할 차례면 답하러 와서 지금 답을 본다. 이미 답했거나 묻기만 한 상대는 옛 답을 알고 있어서 알린다.
		tellsChange := isShownChanged && !d.AwaitsPartner
		if _, err := tx.Exec(ctx, `
			insert into question_answers (question_id, user_id, option_id, body) values ($1, $2, $3, $4)
			on conflict (question_id, user_id) do update set option_id = excluded.option_id, body = excluded.body, updated_at = now(),
				changed_at = case when $5 then now() else question_answers.changed_at end`,
			d.ID, u.ID, answer.OptionID, answer.Body, tellsChange); err != nil {
			return nil, err
		}
		if err := dropPoke(ctx, tx, d, u); err != nil {
			return nil, err
		}
		if isShownChanged {
			if err := correctAnswerNotes(ctx, tx, u, d, *before, answer); err != nil {
				return nil, err
			}
		}
		// 답을 바꿔서 둘이 같아졌으면 그 답으로 정해진 것이라, 그 전에 고른 결론은 거둔다.
		if d.Decision != nil && d.Partner != nil && d.Partner.sameAs(answer) {
			if err := dropDecision(ctx, tx, d, *answer.OptionID); err != nil {
				return nil, err
			}
		}
		return func() {
			if before == nil {
				a.NotifyPartner(u, answerNote(u, d, answerNoteBody(d, answer.OptionID, answer.Body)))
			}
			if isShownChanged {
				a.Changes.Bump(*u.CoupleID, "", a.Now(), core.AreaInbox)
			}
			if tellsChange {
				a.edits.Add(batchKey(d.ID, u.ID), answerEdit{from: u, questionID: d.ID, before: *before}, a.Now(), a.sendAnswerEdit)
			}
		}, nil
	})
}

// dropPoke는 u가 답했으니 상대가 u를 찌른 표시를 지운다.
func dropPoke(ctx context.Context, db core.Execer, d questionDetail, u core.User) error {
	_, err := db.Exec(ctx, `delete from question_pokes where question_id = $1 and from_user_id <> $2`, d.ID, u.ID)
	return err
}

// PUT /api/questions/{id}/decision — 둘의 답이 갈렸을 때 결론을 하나 고른다. 각자 고른 답은 그대로 두고, 두 사람 모두 결론을 고르고 바꿀 수 있다.
// baseOptionId는 고를 때 화면에 보이던 결론이다. 그사이 상대가 다른 결론을 골랐으면 덮어쓰지 않고 409로 알려 주어, 상대가 고른 것을 보고 다시 고르게 한다.
func (a *Service) HandleDecideQuestion(w http.ResponseWriter, r *http.Request) error {
	var body struct {
		OptionID     string  `json:"optionId"`
		BaseOptionID *string `json:"baseOptionId"`
	}
	if err := httpx.ReadJSON(r, &body, 4<<10); err != nil {
		return err
	}
	u := core.CurrentUser(r)
	return a.changeQuestion(w, r, func(tx pgx.Tx, d questionDetail) (func(), error) {
		label, found := d.labelOf(body.OptionID)
		if !found {
			return nil, httpx.Error(http.StatusBadRequest, "선택지를 골라 주세요")
		}
		var current *string
		if d.Decision != nil {
			current = &d.Decision.OptionID
		}
		if err := checkDecision(d.Matched, current, body.BaseOptionID, body.OptionID); err != nil {
			return nil, httpx.Error(http.StatusConflict, err.Error())
		}
		// 둘이 같은 결론을 동시에 골랐으면 먼저 고른 것으로 이미 정해졌으니 또 알리지 않는다.
		if sameText(current, &body.OptionID) {
			return nil, nil
		}
		ctx := r.Context()
		if _, err := tx.Exec(ctx, `update questions set decided_option_id = $2, decided_by = $3, decided_at = now() where id = $1`, d.ID, body.OptionID, u.ID); err != nil {
			return nil, err
		}
		if err := dropDecisionNotes(ctx, tx, d); err != nil {
			return nil, err
		}
		return func() {
			if d.Decision != nil {
				a.Changes.Bump(*u.CoupleID, "", a.Now(), core.AreaInbox)
			}
			a.NotifyPartner(u, answerNote(u, d, decisionNoteBody(d, label)))
		}, nil
	})
}

// dropDecision은 고른 결론을 거둔다. 둘이 같이 고른 답이 결론과 같으면 결론을 알린 소식은 여전히 맞는 말이라 남긴다.
func dropDecision(ctx context.Context, tx pgx.Tx, d questionDetail, matchedOptionID string) error {
	if _, err := tx.Exec(ctx, `update questions set decided_option_id = null, decided_by = null, decided_at = null where id = $1`, d.ID); err != nil {
		return err
	}
	if d.Decision.OptionID == matchedOptionID {
		return nil
	}
	return dropDecisionNotes(ctx, tx, d)
}

// answerNoteBody는 상대에게 보낼 답 알림 문장이다. 각자 답하기는 둘 다 답할 때까지 답을 숨기므로 내용을 넣지 않는다.
func answerNoteBody(d questionDetail, optionID, text *string) string {
	if d.Mode == "each" {
		if d.PartnerAnswered {
			return "답했어요. 이제 서로의 답이 열렸어요"
		}
		return "답했어요. 나도 답하면 서로의 답이 열려요"
	}
	if body, ok := d.answerText(questionAnswer{OptionID: optionID, Body: text}); ok {
		return core.Clip(body)
	}
	return "답했어요"
}

// POST /api/questions/{id}/options — 답하는 사람도 선택지를 더할 수 있다.
func (a *Service) HandleAddOption(w http.ResponseWriter, r *http.Request) error {
	var body struct {
		Label string `json:"label"`
	}
	if err := httpx.ReadJSON(r, &body, 4<<10); err != nil {
		return err
	}
	u := core.CurrentUser(r)
	return a.changeQuestion(w, r, func(tx pgx.Tx, d questionDetail) (func(), error) {
		if d.Kind != "choice" {
			return nil, httpx.Error(http.StatusBadRequest, "선택형 질문에만 선택지를 더할 수 있어요")
		}
		labels, err := cleanOptions([]string{body.Label})
		if err != nil {
			return nil, httpx.BadRequest(err)
		}
		if len(labels) == 0 {
			return nil, httpx.Error(http.StatusBadRequest, "선택지를 적어 주세요")
		}
		if len(d.Options) >= optionMaxCount {
			return nil, httpx.Error(http.StatusBadRequest, "선택지는 10개까지 둘 수 있어요")
		}
		tag, err := tx.Exec(r.Context(), `insert into question_options (question_id, author_id, label, created_at) values ($1, $2, $3, clock_timestamp()) on conflict do nothing`,
			d.ID, u.ID, labels[0])
		if err != nil || tag.RowsAffected() == 0 || !d.PartnerAnswered {
			return nil, err
		}
		return func() {
			a.added.Add(batchKey(d.ID, u.ID), addedOption{from: u, questionID: d.ID, label: labels[0]}, a.Now(), a.sendAddedOptions)
		}, nil
	})
}

// chatPath는 대화 알림 주소다. 대화 화면이 그 메시지까지 올라가 잠깐 강조한다.
func chatPath(questionID, messageID string) string {
	return "/decide/" + questionID + "/chat?message=" + messageID
}

// POST /api/questions/{id}/messages — 질문 안의 채팅이다. 같이 정하기는 언제나, 각자 답하기는 서로의 답이 열린 뒤에 쓴다. 일반 채팅은 두지 않는다.
// 보관한 질문이면 진행 중으로 돌아온다.
func (a *Service) HandleAddQuestionMessage(w http.ResponseWriter, r *http.Request) error {
	var body struct {
		Body string `json:"body"`
	}
	if err := httpx.ReadJSON(r, &body, 16<<10); err != nil {
		return err
	}
	u := core.CurrentUser(r)
	return a.changeQuestion(w, r, func(tx pgx.Tx, d questionDetail) (func(), error) {
		// 각자 답하기는 열리기 전에 대화하면 서로의 답을 묻고 답할 수 있어서 막는다. 같이 정하기는 늘 열려 있다.
		if !d.Revealed {
			return nil, httpx.Error(http.StatusBadRequest, "서로의 답이 열린 뒤에 대화할 수 있어요")
		}
		text, err := core.CleanBody(body.Body, messageMaxRunes)
		if err != nil {
			return nil, httpx.BadRequest(err)
		}
		ctx := r.Context()
		var messageID string
		// 잠금을 기다린 사이에 상대가 본 것으로 적었으면 now()는 그보다 앞서서, 새 대화가 이미 읽은 것이 된다.
		if err := tx.QueryRow(ctx, `insert into question_messages (question_id, user_id, body, created_at) values ($1, $2, $3, clock_timestamp()) returning id::text`,
			d.ID, u.ID, text).Scan(&messageID); err != nil {
			return nil, err
		}
		if chatIsAnswer(d.Kind, d.Mode) {
			if err := dropPoke(ctx, tx, d, u); err != nil {
				return nil, err
			}
		}
		// 보관함에 두면 배지에도 세지 않아서 상대가 새 대화를 놓친다.
		if _, err := tx.Exec(ctx, `update questions set archived_at = null where id = $1`, d.ID); err != nil {
			return nil, err
		}
		return func() {
			a.NotifyPartner(u, core.PushNote{Kind: core.PushChat, Title: u.Nickname + " · " + core.Clip(d.Title), Body: core.Clip(text), Path: chatPath(d.ID, messageID), Thread: "decide-" + d.ID})
		}, nil
	})
}

// PUT /api/questions/{id}/messages/{messageId} — 내가 보낸 메시지만 수정한다. 내용이 그대로면 수정한 때를 남기지 않는다. 상대에게 알리지 않는다.
func (a *Service) HandleUpdateQuestionMessage(w http.ResponseWriter, r *http.Request) error {
	var body struct {
		Body string `json:"body"`
	}
	if err := httpx.ReadJSON(r, &body, 16<<10); err != nil {
		return err
	}
	text, err := core.CleanBody(body.Body, messageMaxRunes)
	if err != nil {
		return httpx.BadRequest(err)
	}
	u := core.CurrentUser(r)
	return a.withQuestion(w, r, func(d questionDetail) error {
		tag, err := a.DB.Exec(r.Context(), `
			update question_messages set body = $4, edited_at = case when body = $4 then edited_at else now() end
			where id::text = $1 and question_id::text = $2 and user_id = $3 and deleted_at is null`, r.PathValue("messageId"), d.ID, u.ID, text)
		return httpx.Affected(tag, err, "메시지를 찾지 못했어요")
	})
}

// DELETE /api/questions/{id}/messages/{messageId} — 내가 보낸 메시지의 글을 지운다. 되돌릴 수 없고 그 자리는 지운 메시지로 남는다. 상대의 종 목록에 남은 그 메시지도 뺀다.
func (a *Service) HandleDeleteQuestionMessage(w http.ResponseWriter, r *http.Request) error {
	u, messageID := core.CurrentUser(r), r.PathValue("messageId")
	return a.changeQuestion(w, r, func(tx pgx.Tx, d questionDetail) (func(), error) {
		ctx := r.Context()
		tag, err := tx.Exec(ctx, `update question_messages set body = $4, edited_at = null, deleted_at = now()
			where id::text = $1 and question_id::text = $2 and user_id = $3 and deleted_at is null`, messageID, d.ID, u.ID, deletedMessageBody)
		if err := httpx.Affected(tag, err, "메시지를 찾지 못했어요"); err != nil {
			return nil, err
		}
		tag, err = tx.Exec(ctx, `delete from inbox_items where from_user_id::text = $1 and kind = $2 and path = $3`, u.ID, core.PushChat, chatPath(d.ID, messageID))
		if err != nil || tag.RowsAffected() == 0 {
			return nil, err
		}
		return func() { a.Changes.Bump(*u.CoupleID, "", a.Now(), core.AreaInbox) }, nil
	})
}

// POST /api/questions/{id}/read — 이 질문의 대화를 지금까지 본 것으로 적는다. 대화 화면이 새 대화를 받을 때마다 부르고, 질문 화면은 하나뿐인 새 대화를 한 줄로 다 보여 줬을 때 부른다.
func (a *Service) HandleReadQuestion(w http.ResponseWriter, r *http.Request) error {
	u := core.CurrentUser(r)
	return a.withQuestion(w, r, func(d questionDetail) error {
		_, err := a.DB.Exec(r.Context(), `
			insert into question_reads (question_id, user_id) values ($1, $2)
			on conflict (question_id, user_id) do update set read_at = now()`, d.ID, u.ID)
		return err
	})
}

// POST /api/questions/{id}/poke — 내가 답했거나 묻기만 했는데 상대가 아직 답하지 않았으면 콕 찌른다.
func (a *Service) HandlePoke(w http.ResponseWriter, r *http.Request) error {
	u := core.CurrentUser(r)
	return a.changeQuestion(w, r, func(tx pgx.Tx, d questionDetail) (func(), error) {
		if err := checkPoke(d.questionSummary, d.MyPokeAt, a.Now()); err != nil {
			return nil, httpx.Error(http.StatusConflict, err.Error())
		}
		_, err := tx.Exec(r.Context(), `
			insert into question_pokes (question_id, from_user_id) values ($1, $2)
			on conflict (question_id, from_user_id) do update set created_at = now()`, d.ID, u.ID)
		if err != nil {
			return nil, err
		}
		return func() {
			a.NotifyPartner(u, core.PushNote{Kind: core.PushPoke, Title: u.Nickname, Body: questionPokeBody(d.Title, 1), Path: questionPath(d.ID), Thread: "decide",
				Merge: &core.InboxMerge{Key: "question-poke-" + d.ID, Count: 1, Body: func(total int) string { return questionPokeBody(d.Title, total) }}})
		}, nil
	})
}

func questionPokeBody(title string, count int) string {
	poked := "콕 찔렀어요"
	if count > 1 {
		poked = fmt.Sprintf("%d번 찔렀어요", count)
	}
	return poked + ". 답을 기다리고 있어요: " + core.Clip(title)
}

// POST /api/questions/{id}/later — 찔린 사람이 이따 답하겠다고 알린다. 답할 때까지 상대는 이 질문을 다시 찌를 수 없다.
func (a *Service) HandleAnswerLater(w http.ResponseWriter, r *http.Request) error {
	u := core.CurrentUser(r)
	return a.changeQuestion(w, r, func(tx pgx.Tx, d questionDetail) (func(), error) {
		if d.MineAnswered {
			return nil, httpx.Error(http.StatusConflict, "이미 답한 질문이에요")
		}
		if d.PokedAt == nil {
			return nil, httpx.Error(http.StatusConflict, "콕 찔린 질문에만 남길 수 있어요")
		}
		// 두 번 눌러도 한 번만 알린다.
		if d.LaterAt != nil {
			return nil, nil
		}
		if _, err := tx.Exec(r.Context(), `update question_pokes set later_at = now() where question_id = $1 and from_user_id <> $2`, d.ID, u.ID); err != nil {
			return nil, err
		}
		return func() {
			a.NotifyPartner(u, core.PushNote{Kind: core.PushAnswer, Title: u.Nickname, Body: "이따 답한다고 했어요: " + core.Clip(d.Title), Path: questionPath(d.ID), Thread: "decide"})
		}, nil
	})
}

// PUT /api/questions/{id}/pinned — 질문을 목록 맨 위에 고정하거나 푼다. 보관한 질문은 고정하지 않는다.
func (a *Service) HandlePinQuestion(w http.ResponseWriter, r *http.Request) error {
	var body struct {
		Pinned bool `json:"pinned"`
	}
	if err := httpx.ReadJSON(r, &body, 1<<10); err != nil {
		return err
	}
	return a.withQuestion(w, r, func(d questionDetail) error {
		if body.Pinned && d.ArchivedAt != nil {
			return httpx.Error(http.StatusBadRequest, "보관한 질문은 고정할 수 없어요")
		}
		// 이미 고정한 질문을 다시 고정해도 순서를 바꾸지 않는다.
		_, err := a.DB.Exec(r.Context(), `update questions set pinned_at = case when $2 then coalesce(pinned_at, now()) end where id::text = $1`, d.ID, body.Pinned)
		if err != nil {
			return err
		}
		return nil
	})
}

// PUT /api/questions/{id}/archived — 질문을 보관함으로 옮기거나 꺼낸다. 보관하면 고정이 풀린다.
func (a *Service) HandleArchiveQuestion(w http.ResponseWriter, r *http.Request) error {
	var body struct {
		Archived bool `json:"archived"`
	}
	if err := httpx.ReadJSON(r, &body, 1<<10); err != nil {
		return err
	}
	return a.withQuestion(w, r, func(d questionDetail) error {
		_, err := a.DB.Exec(r.Context(), `update questions
			set archived_at = case when $2 then coalesce(archived_at, now()) end,
				pinned_at = case when $2 then null else pinned_at end
			where id::text = $1`, d.ID, body.Archived)
		if err != nil {
			return err
		}
		return nil
	})
}

// WaitingQuestions는 내가 들여다볼 것이 남은 질문 수다. 내가 답할 차례이거나 상대가 남긴 새 대화가 있는 질문을 한 번씩 센다.
// 앱바 배지에 쓴다. 보관한 질문은 세지 않는다.
func (a *Service) WaitingQuestions(ctx context.Context, u core.User) (int, error) {
	var n int
	err := a.DB.QueryRow(ctx, `select count(*) from questions q where q.couple_id = $2 and q.archived_at is null and `+needsMe, u.ID, u.CoupleID).Scan(&n)
	return n, err
}
