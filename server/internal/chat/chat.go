package chat

import (
	"context"
	"errors"
	"net/http"
	"regexp"
	"slices"
	"strconv"
	"time"

	"github.com/jackc/pgx/v5"

	"thread-of-destiny/server/internal/core"
	"thread-of-destiny/server/internal/httpx"
)

const (
	messageMaxRunes = 1000
	// 처음 열 때와 위로 올려 지난 대화를 받을 때 한 번에 주는 수
	pageSize = 50
	// 바뀐 메시지를 한 번에 주는 수. 더 있으면 hasMore로 알려서 이어 받게 한다.
	syncSize = 200
	// 지운 메시지의 글 대신 남기는 말
	deletedBody = "지운 메시지예요"
)

var (
	idPattern = regexp.MustCompile(`^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$`)
	effects   = []string{"fireworks", "moon", "sun", "hearts"}
)

type message struct {
	ID         string     `json:"id"`
	Seq        int64      `json:"seq"`
	Rev        int64      `json:"rev"`
	AuthorID   string     `json:"authorId"`
	Kind       string     `json:"kind"`
	Body       string     `json:"body"`
	QuestionID *string    `json:"questionId"`
	GameID     *string    `json:"gameId"`
	Effect     *string    `json:"effect"`
	CreatedAt  time.Time  `json:"createdAt"`
	EditedAt   *time.Time `json:"editedAt"`
	DeletedAt  *time.Time `json:"deletedAt"`
}

const messageCols = `id::text, seq, rev, user_id::text, kind, body, question_id::text, game_id, effect, created_at, edited_at, deleted_at`

func scanMessage(row pgx.Row) (message, error) {
	var m message
	err := row.Scan(&m.ID, &m.Seq, &m.Rev, &m.AuthorID, &m.Kind, &m.Body, &m.QuestionID, &m.GameID, &m.Effect, &m.CreatedAt, &m.EditedAt, &m.DeletedAt)
	return m, err
}

func listMessages(ctx context.Context, db core.RowsQueryer, where string, args ...any) ([]message, error) {
	rows, err := db.Query(ctx, `select `+messageCols+` from chat_messages where `+where, args...)
	if err != nil {
		return nil, err
	}
	return pgx.CollectRows(rows, func(row pgx.CollectableRow) (message, error) { return scanMessage(row) })
}

type chatPage struct {
	// 어느 커플의 채팅인지. 새 상대와 이어지면 번호를 처음부터 세어서, 화면이 이 값이 달라지면 받아 둔 것을 버린다.
	Room string `json:"room"`
	// 다음에 since로 보낼 번호
	Rev      int64     `json:"rev"`
	Messages []message `json:"messages"`
	// 이어서 받을 것이 더 있는지. since면 더 바뀐 것이, 아니면 더 오래된 것이 있다는 뜻이다.
	HasMore        bool  `json:"hasMore"`
	PartnerReadSeq int64 `json:"partnerReadSeq"`
	MyReadSeq      int64 `json:"myReadSeq"`
}

func readNumber(r *http.Request, name string) (int64, bool, error) {
	raw := r.URL.Query().Get(name)
	if raw == "" {
		return 0, false, nil
	}
	n, err := strconv.ParseInt(raw, 10, 64)
	if err != nil || n < 0 {
		return 0, false, httpx.Error(http.StatusBadRequest, name+"는 0 이상의 정수여야 해요")
	}
	return n, true, nil
}

// GET /api/chat/messages?since=N|before=N — since를 주면 그 번호 뒤에 새로 오거나 바뀐 메시지를, before를 주면 그 차례보다 앞선 대화를 준다.
// 둘 다 없으면 가장 최근 대화를 준다. 메시지는 보낸 차례이고 since만 바뀐 차례다.
func (a *Service) HandleListMessages(w http.ResponseWriter, r *http.Request) error {
	since, isSync, err := readNumber(r, "since")
	if err != nil {
		return err
	}
	before, isOlder, err := readNumber(r, "before")
	if err != nil {
		return err
	}
	ctx, u := r.Context(), core.CurrentUser(r)
	page := chatPage{Room: *u.CoupleID}
	// 번호를 먼저 읽는다. 뒤에 읽으면 그 사이에 온 메시지가 빠진 채 번호만 넘어간다.
	if err := a.DB.QueryRow(ctx, `select c.chat_rev,
			coalesce((select read_seq from chat_reads where couple_id = c.id and user_id <> $2), 0),
			coalesce((select read_seq from chat_reads where couple_id = c.id and user_id = $2), 0)
		from couples c where c.id = $1`, u.CoupleID, u.ID).Scan(&page.Rev, &page.PartnerReadSeq, &page.MyReadSeq); err != nil {
		return err
	}
	if isSync {
		page.Messages, err = listMessages(ctx, a.DB, `couple_id = $1 and rev > $2 order by rev limit $3`, u.CoupleID, since, syncSize+1)
		if err != nil {
			return err
		}
		if page.HasMore = len(page.Messages) > syncSize; page.HasMore {
			page.Messages = page.Messages[:syncSize]
			page.Rev = page.Messages[syncSize-1].Rev
		}
		return httpx.WriteJSON(w, http.StatusOK, page)
	}
	page.Messages, err = listMessages(ctx, a.DB, `couple_id = $1 and (not $2 or seq < $3) order by seq desc limit $4`, u.CoupleID, isOlder, before, pageSize+1)
	if err != nil {
		return err
	}
	if page.HasMore = len(page.Messages) > pageSize; page.HasMore {
		page.Messages = page.Messages[:pageSize]
	}
	slices.Reverse(page.Messages)
	return httpx.WriteJSON(w, http.StatusOK, page)
}

// nextRev는 커플 행을 잠그고 채팅 번호를 올린다. 커밋할 때까지 같은 커플의 다른 변경은 기다린다.
func nextRev(ctx context.Context, tx pgx.Tx, coupleID string) (int64, error) {
	var rev int64
	err := tx.QueryRow(ctx, `update couples set chat_rev = chat_rev + 1 where id = $1 returning chat_rev`, coupleID).Scan(&rev)
	return rev, err
}

// AddQuestionCard는 u가 만든 정하자 질문을 채팅에 카드로 올린다. 질문은 따로 알리고 배지에도 세어서 새 대화로 치지 않는다.
func (a *Service) AddQuestionCard(ctx context.Context, tx pgx.Tx, u core.User, questionID string) error {
	rev, err := nextRev(ctx, tx, *u.CoupleID)
	if err != nil {
		return err
	}
	_, err = tx.Exec(ctx, `insert into chat_messages (id, couple_id, user_id, seq, rev, kind, question_id, created_at)
		values (gen_random_uuid(), $1, $2, $3, $3, 'question', $4, clock_timestamp())`, u.CoupleID, u.ID, rev, questionID)
	return err
}

// DropQuestionCard는 지우려는 질문의 카드를 지운 자리로 남긴다. 질문을 지우기 전에 불러야 카드를 찾는다.
func (a *Service) DropQuestionCard(ctx context.Context, tx pgx.Tx, u core.User, questionID string) error {
	rev, err := nextRev(ctx, tx, *u.CoupleID)
	if err != nil {
		return err
	}
	_, err = tx.Exec(ctx, `update chat_messages set rev = $3, deleted_at = now() where couple_id = $1 and question_id = $2 and deleted_at is null`, u.CoupleID, questionID, rev)
	return err
}

// POST /api/chat/messages — body로 글을, gameId로 밸런스게임 카드를 보낸다. id는 화면이 만들고, 같은 id를 다시 보내면 먼저 남긴 메시지를 그대로 준다.
func (a *Service) HandleSendMessage(w http.ResponseWriter, r *http.Request) error {
	var body struct {
		ID     string  `json:"id"`
		Body   string  `json:"body"`
		GameID *string `json:"gameId"`
		Effect *string `json:"effect"`
	}
	if err := httpx.ReadJSON(r, &body, 16<<10); err != nil {
		return err
	}
	if !idPattern.MatchString(body.ID) {
		return httpx.Error(http.StatusBadRequest, "메시지를 보내지 못했어요. 다시 써 주세요")
	}
	if body.Effect != nil && !slices.Contains(effects, *body.Effect) {
		return httpx.Error(http.StatusBadRequest, "없는 효과예요")
	}
	ctx, u := r.Context(), core.CurrentUser(r)
	kind, text := "text", ""
	if body.GameID != nil {
		kind = "game"
		// 답이 열리기 전에 올리면 카드에서 상대의 답이 드러난다.
		var opened bool
		if err := a.DB.QueryRow(ctx, `select count(*) = 2 from balance_answers where couple_id = $1 and game_id = $2`, u.CoupleID, *body.GameID).Scan(&opened); err != nil {
			return err
		}
		if !opened {
			return httpx.Error(http.StatusBadRequest, "둘 다 고른 게임만 이야기할 수 있어요")
		}
	} else {
		var err error
		if text, err = core.CleanBody(body.Body, messageMaxRunes); err != nil {
			return httpx.BadRequest(err)
		}
	}

	tx, err := a.DB.Begin(ctx)
	if err != nil {
		return err
	}
	defer tx.Rollback(ctx)
	// 번호부터 올려 줄을 세운다. 같은 메시지를 겹쳐 보내도 뒤에 온 쪽이 앞의 것을 본다.
	rev, err := nextRev(ctx, tx, *u.CoupleID)
	if err != nil {
		return err
	}
	sent, err := scanMessage(tx.QueryRow(ctx, `select `+messageCols+` from chat_messages where id = $1 and couple_id = $2 and user_id = $3`, body.ID, u.CoupleID, u.ID))
	if err == nil {
		return httpx.WriteJSON(w, http.StatusOK, sent)
	}
	if !errors.Is(err, pgx.ErrNoRows) {
		return err
	}
	m, err := scanMessage(tx.QueryRow(ctx, `insert into chat_messages (id, couple_id, user_id, seq, rev, kind, body, game_id, effect, created_at)
		values ($1, $2, $3, $4, $4, $5, $6, $7, $8, clock_timestamp()) on conflict (id) do nothing returning `+messageCols,
		body.ID, u.CoupleID, u.ID, rev, kind, text, body.GameID, body.Effect))
	if err != nil {
		return httpx.NoRows(err, http.StatusConflict, "메시지를 보내지 못했어요. 다시 써 주세요")
	}
	note, err := noteFor(ctx, tx, u, m)
	if err != nil {
		return err
	}
	if err := tx.Commit(ctx); err != nil {
		return err
	}
	a.notify(u, m.Seq, note)
	return httpx.WriteJSON(w, http.StatusCreated, m)
}

// PUT /api/chat/messages/{id} — 내가 보낸 글만 수정한다. 내용이 그대로면 수정한 때를 남기지 않는다. 상대에게 알리지 않는다.
func (a *Service) HandleUpdateMessage(w http.ResponseWriter, r *http.Request) error {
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
	return a.changeMessage(w, r, func(ctx context.Context, tx pgx.Tx, u core.User, rev int64) (message, error) {
		return scanMessage(tx.QueryRow(ctx, `update chat_messages set rev = $4, body = $5, edited_at = case when body = $5 then edited_at else now() end
			where id::text = $1 and couple_id = $2 and user_id = $3 and kind = 'text' and deleted_at is null returning `+messageCols,
			r.PathValue("id"), u.CoupleID, u.ID, rev, text))
	})
}

// DELETE /api/chat/messages/{id} — 내가 보낸 메시지를 지운다. 되돌릴 수 없고 그 자리는 지운 메시지로 남는다. 질문 카드는 질문을 지울 때 같이 지워진다.
func (a *Service) HandleDeleteMessage(w http.ResponseWriter, r *http.Request) error {
	fixed := false
	err := a.changeMessage(w, r, func(ctx context.Context, tx pgx.Tx, u core.User, rev int64) (message, error) {
		m, err := scanMessage(tx.QueryRow(ctx, `update chat_messages set rev = $4, body = $5, game_id = null, effect = null, edited_at = null, deleted_at = now()
			where id::text = $1 and couple_id = $2 and user_id = $3 and kind <> 'question' and deleted_at is null returning `+messageCols,
			r.PathValue("id"), u.CoupleID, u.ID, rev, deletedBody))
		if err != nil {
			return m, err
		}
		fixed, err = fixNote(ctx, tx, u, m)
		return m, err
	})
	if err == nil && fixed {
		a.Changes.Bump(*core.CurrentUser(r).CoupleID, "", a.Now(), core.AreaInbox)
	}
	return err
}

func (a *Service) changeMessage(w http.ResponseWriter, r *http.Request, next func(ctx context.Context, tx pgx.Tx, u core.User, rev int64) (message, error)) error {
	ctx, u := r.Context(), core.CurrentUser(r)
	tx, err := a.DB.Begin(ctx)
	if err != nil {
		return err
	}
	defer tx.Rollback(ctx)
	rev, err := nextRev(ctx, tx, *u.CoupleID)
	if err != nil {
		return err
	}
	m, err := next(ctx, tx, u, rev)
	if err != nil {
		return httpx.NoRows(err, http.StatusNotFound, "메시지를 찾지 못했어요")
	}
	if err := tx.Commit(ctx); err != nil {
		return err
	}
	return httpx.WriteJSON(w, http.StatusOK, m)
}

// POST /api/chat/read — seq까지 읽은 것으로 적는다. 읽은 대화를 알린 줄은 종 목록에서도 뺀다.
func (a *Service) HandleRead(w http.ResponseWriter, r *http.Request) error {
	var body struct {
		Seq int64 `json:"seq"`
	}
	if err := httpx.ReadJSON(r, &body, 1<<10); err != nil {
		return err
	}
	ctx, u := r.Context(), core.CurrentUser(r)
	// 아직 오지 않은 차례까지 읽었다고 적으면 앞으로 올 메시지가 처음부터 읽은 것이 된다.
	if _, err := a.DB.Exec(ctx, `insert into chat_reads (couple_id, user_id, read_seq)
		select c.id, $2, least($3, c.chat_rev) from couples c where c.id = $1
		on conflict (couple_id, user_id) do update set read_seq = greatest(chat_reads.read_seq, excluded.read_seq)`, u.CoupleID, u.ID, body.Seq); err != nil {
		return err
	}
	tag, err := a.DB.Exec(ctx, `delete from inbox_items where user_id = $1 and merge_key = $2`, u.ID, noteKey(u))
	if err != nil {
		return err
	}
	if tag.RowsAffected() > 0 {
		a.Changes.Bump(*u.CoupleID, "", a.Now(), core.AreaInbox)
	}
	return httpx.NoContent(w)
}

// Unread는 상대가 보냈는데 u가 아직 읽지 않은 메시지 수다. 질문 카드는 정하자 배지가 세어서 뺀다.
func (a *Service) Unread(ctx context.Context, u core.User) (int, error) {
	var n int
	err := a.DB.QueryRow(ctx, `select count(*) from chat_messages m where m.couple_id = $1 and m.user_id <> $2 and m.deleted_at is null and m.kind <> 'question'
		and m.seq > coalesce((select read_seq from chat_reads where couple_id = $1 and user_id = $2), 0)`, u.CoupleID, u.ID).Scan(&n)
	return n, err
}
