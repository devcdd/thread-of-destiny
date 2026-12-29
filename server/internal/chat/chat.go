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
	"thread-of-destiny/server/internal/imaging"
	"thread-of-destiny/server/internal/media"
)

const (
	messageMaxRunes = 1000
	// 처음 열 때와 위로 올려 지난 대화를 받을 때 한 번에 주는 수
	pageSize = 50
	// 바뀐 메시지를 한 번에 주는 수. 더 있으면 hasMore로 알려서 이어 받게 한다.
	syncSize = 200
	// 검색 결과나 알림이 가리킨 오래된 메시지까지 한 번에 이어 주는 수와, 그 앞에 붙여 주는 수
	throughSize    = 1000
	throughContext = 20
	// 지운 메시지의 글 대신 남기는 말
	deletedBody = "삭제된 메시지입니다"
)

var (
	idPattern = regexp.MustCompile(`^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$`)
	effects   = []string{"fireworks", "moon", "sun", "hearts"}
)

// Message는 정하자가 질문 화면에 채팅 메시지를 그대로 실어 보낼 때 쓴다.
type Message = message

type message struct {
	ID       string `json:"id"`
	Seq      int64  `json:"seq"`
	Rev      int64  `json:"rev"`
	AuthorID string `json:"authorId"`
	Kind     string `json:"kind"`
	Body     string `json:"body"`
	// kind가 question이면 카드에 보일 질문이고, 아니면 이 메시지에 붙인 질문이다.
	QuestionID *string `json:"questionId"`
	GameID     *string `json:"gameId"`
	Effect     *string `json:"effect"`
	// 이미 있는 질문을 다시 공유한 카드인지
	IsShared bool `json:"isShared"`
	// 선물 종류나 연인 키우기 상품 id. 상품 id에는 콜론이 들어 있다.
	GiftItems []string     `json:"giftItems"`
	Photo     *media.Photo `json:"photo"`
	Voice     *media.Voice `json:"voice"`
	// 답장이면 원래 메시지다.
	ReplyTo *quote `json:"replyTo"`
	// 상대가 하트를 눌렀는지
	Liked     bool       `json:"liked"`
	CreatedAt time.Time  `json:"createdAt"`
	EditedAt  *time.Time `json:"editedAt"`
	DeletedAt *time.Time `json:"deletedAt"`
}

// quote는 답장 위에 보여 줄 원래 메시지의 앞부분이다. 화면이 아직 받지 않은 지난 대화일 수 있어서 답장에 같이 담는다.
type quote struct {
	ID        string  `json:"id"`
	AuthorID  string  `json:"authorId"`
	Kind      string  `json:"kind"`
	Body      string  `json:"body"`
	IsDeleted bool    `json:"isDeleted"`
	ThumbURL  *string `json:"thumbUrl"`
}

const messageCols = `id::text, seq, rev, user_id::text, kind, body, question_id::text, game_id, effect, is_shared, gift_items,
	photo_id::text, coalesce(photo_width, 0), coalesce(photo_height, 0), voice_id::text, coalesce(voice_ms, 0), coalesce(voice_ext, ''), voice_wave, liked,
	(select json_build_object('id', o.id, 'authorId', o.user_id, 'kind', o.kind, 'body', left(o.body, 100), 'isDeleted', o.deleted_at is not null, 'thumbUrl', o.photo_id)
		from chat_messages o where o.id = chat_messages.reply_to_id),
	created_at, edited_at, deleted_at`

// scanMessage는 messageCols 뒤에 더 고른 열을 extra로 받는다.
func scanMessage(row pgx.Row, extra ...any) (message, error) {
	var (
		m                message
		photoID, voiceID *string
		voiceExt         string
		photo            media.Photo
		voice            media.Voice
	)
	if err := row.Scan(append([]any{&m.ID, &m.Seq, &m.Rev, &m.AuthorID, &m.Kind, &m.Body, &m.QuestionID, &m.GameID, &m.Effect, &m.IsShared, &m.GiftItems,
		&photoID, &photo.Width, &photo.Height, &voiceID, &voice.DurationMs, &voiceExt, &voice.Wave, &m.Liked, &m.ReplyTo, &m.CreatedAt, &m.EditedAt, &m.DeletedAt}, extra...)...); err != nil {
		return m, err
	}
	if photoID != nil {
		photo.ID = *photoID
		photo.URL, photo.ThumbURL = media.PhotoURLs(*photoID)
		m.Photo = &photo
	}
	if voiceID != nil {
		voice.URL = media.VoiceURL(*voiceID, voiceExt)
		m.Voice = &voice
	}
	// 쿼리는 사진 id만 준다.
	if m.ReplyTo != nil && m.ReplyTo.ThumbURL != nil {
		_, thumb := media.PhotoURLs(*m.ReplyTo.ThumbURL)
		m.ReplyTo.ThumbURL = &thumb
	}
	return m, nil
}

func listMessages(ctx context.Context, db core.RowsQueryer, where string, args ...any) ([]message, error) {
	rows, err := db.Query(ctx, `select `+messageCols+` from chat_messages where `+where, args...)
	if err != nil {
		return nil, err
	}
	return pgx.CollectRows(rows, func(row pgx.CollectableRow) (message, error) { return scanMessage(row) })
}

// MessagesAbout은 questionID를 붙여 보낸 메시지를 보낸 차례로 준다. 질문 카드는 빼고 준다.
func MessagesAbout(ctx context.Context, db core.RowsQueryer, questionID string) ([]Message, error) {
	return listMessages(ctx, db, `question_id = $1 and kind <> 'question' and deleted_at is null order by seq`, questionID)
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
	// 마지막 공지. 내린 공지면 body가 비어 있고, 올린 적이 없으면 null이다.
	Notice *message `json:"notice"`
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
// 둘 다 없으면 가장 최근 대화를 준다. before에 through=<메시지 id>를 붙이면 그 메시지가 나올 때까지 이어서 준다. 메시지는 보낸 차례이고 since만 바뀐 차례다.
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
	if page.Notice, err = latestNotice(ctx, a.DB, *u.CoupleID); err != nil {
		return err
	}
	if isSync {
		page.Messages, err = listMessages(ctx, a.DB, `couple_id = $1 and rev > $2 order by rev limit $3`, u.CoupleID, since, syncSize+1)
		if err != nil {
			return err
		}
		if page.HasMore = len(page.Messages) > syncSize; page.HasMore {
			// 한 번에 바뀐 메시지는 번호가 같다. 그 사이를 자르면 다음에 since로 받을 때 나머지가 빠진다.
			cut := syncSize
			for cut > 1 && page.Messages[cut-1].Rev == page.Messages[syncSize].Rev {
				cut--
			}
			page.Messages = page.Messages[:cut]
			page.Rev = page.Messages[cut-1].Rev
		}
		return httpx.WriteJSON(w, http.StatusOK, page)
	}
	size := pageSize
	if through := r.URL.Query().Get("through"); isOlder && through != "" {
		var between int
		if err := a.DB.QueryRow(ctx, `select count(*) from chat_messages where couple_id = $1 and seq < $2
			and seq >= (select seq from chat_messages where couple_id = $1 and id::text = $3)`, u.CoupleID, before, through).Scan(&between); err != nil {
			return err
		}
		if between > 0 {
			size = min(max(between+throughContext, pageSize), throughSize)
		}
	}
	page.Messages, err = listMessages(ctx, a.DB, `couple_id = $1 and (not $2 or seq < $3) order by seq desc limit $4`, u.CoupleID, isOlder, before, size+1)
	if err != nil {
		return err
	}
	if page.HasMore = len(page.Messages) > size; page.HasMore {
		page.Messages = page.Messages[:size]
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

// AddGiftCard는 u가 상대에게 보낸 선물을 채팅에 카드로 올린다. 선물은 따로 알려서 새 메시지로 치지 않는다.
func (a *Service) AddGiftCard(ctx context.Context, tx pgx.Tx, u core.User, items []string, note string) error {
	rev, err := nextRev(ctx, tx, *u.CoupleID)
	if err != nil {
		return err
	}
	_, err = tx.Exec(ctx, `insert into chat_messages (id, couple_id, user_id, seq, rev, kind, body, gift_items, created_at)
		values (gen_random_uuid(), $1, $2, $3, $3, 'gift', $4, $5, clock_timestamp())`, u.CoupleID, u.ID, rev, note, items)
	return err
}

// DropQuestion은 지우려는 질문의 카드를 지운 자리로 남기고, 그 질문을 붙여 보낸 메시지에서는 질문만 뗀다. 질문을 지우기 전에 불러야 찾는다.
// 화면은 rev로 나눠 받아서, 같은 번호가 여럿이면 쪽이 갈리는 자리에서 빠진다. 그래서 메시지마다 번호를 따로 준다.
func (a *Service) DropQuestion(ctx context.Context, tx pgx.Tx, u core.User, questionID string) error {
	rev, err := nextRev(ctx, tx, *u.CoupleID)
	if err != nil {
		return err
	}
	_, err = tx.Exec(ctx, `with found as (
			select id, row_number() over (order by seq) - 1 as nth from chat_messages where couple_id = $1 and question_id = $2 and deleted_at is null
		), changed as (
			update chat_messages m set rev = $3 + found.nth,
				deleted_at = case when m.kind = 'question' then now() end,
				question_id = case when m.kind = 'question' then m.question_id end
			from found where m.id = found.id returning m.rev
		)
		update couples set chat_rev = greatest(chat_rev, (select max(rev) from changed)) where id = $1`, u.CoupleID, questionID, rev)
	return err
}

// POST /api/chat/messages — body로 글을, gameId와 questionId로 밸런스게임과 질문 카드를 보낸다. body와 questionId를 같이 보내면 그 질문을 붙인 글이다. id는 화면이 만들고, 같은 id를 다시 보내면 먼저 남긴 메시지를 그대로 준다.
func (a *Service) HandleSendMessage(w http.ResponseWriter, r *http.Request) error {
	var body struct {
		ID         string  `json:"id"`
		Body       string  `json:"body"`
		GameID     *string `json:"gameId"`
		QuestionID *string `json:"questionId"`
		Effect     *string `json:"effect"`
		ReplyToID  string  `json:"replyToId"`
	}
	if err := httpx.ReadJSON(r, &body, 16<<10); err != nil {
		return err
	}
	if body.Effect != nil && !slices.Contains(effects, *body.Effect) {
		return httpx.Error(http.StatusBadRequest, "없는 효과예요")
	}
	ctx, u := r.Context(), core.CurrentUser(r)
	d := draft{id: body.ID, kind: "text", effect: body.Effect, replyToID: body.ReplyToID}
	switch {
	case body.GameID != nil:
		// 답이 열리기 전에 올리면 카드에서 상대의 답이 드러난다.
		var opened bool
		if err := a.DB.QueryRow(ctx, `select count(*) = 2 from balance_answers where couple_id = $1 and game_id = $2`, u.CoupleID, *body.GameID).Scan(&opened); err != nil {
			return err
		}
		if !opened {
			return httpx.Error(http.StatusBadRequest, "둘 다 고른 게임만 공유할 수 있어요")
		}
		d.kind, d.gameID = "game", body.GameID
	case body.QuestionID != nil && body.Body == "":
		var exists bool
		if err := a.DB.QueryRow(ctx, `select exists (select 1 from questions where id::text = $1 and couple_id = $2)`, *body.QuestionID, u.CoupleID).Scan(&exists); err != nil {
			return err
		}
		if !exists {
			return httpx.Error(http.StatusNotFound, "질문을 찾지 못했어요")
		}
		d.kind, d.questionID, d.isShared = "question", body.QuestionID, true
	default:
		var err error
		if d.body, err = core.CleanBody(body.Body, messageMaxRunes); err != nil {
			return httpx.BadRequest(err)
		}
		d.questionID = body.QuestionID
	}
	return a.send(w, r, d)
}

// draft는 남기려는 메시지 하나다.
type draft struct {
	id, kind, body string
	// 답장할 메시지. 답장이 아니면 비어 있다.
	replyToID          string
	questionID, gameID *string
	effect             *string
	isShared           bool
	photo              *imaging.Photo
	voice              *voiceDraft
	// 커플의 채팅을 잠근 뒤 남겨도 되는지 본다. 같은 메시지를 다시 보낸 것이면 부르지 않는다.
	check func(ctx context.Context, tx pgx.Tx) error
}

func (a *Service) send(w http.ResponseWriter, r *http.Request, d draft) error {
	if !idPattern.MatchString(d.id) || (d.replyToID != "" && !idPattern.MatchString(d.replyToID)) {
		return httpx.Error(http.StatusBadRequest, "메시지를 보내지 못했어요. 다시 해 주세요")
	}
	ctx, u := r.Context(), core.CurrentUser(r)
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
	sent, err := scanMessage(tx.QueryRow(ctx, `select `+messageCols+` from chat_messages where id = $1 and couple_id = $2 and user_id = $3`, d.id, u.CoupleID, u.ID))
	if err == nil {
		return httpx.WriteJSON(w, http.StatusOK, sent)
	}
	if !errors.Is(err, pgx.ErrNoRows) {
		return err
	}
	if d.check != nil {
		if err := d.check(ctx, tx); err != nil {
			return err
		}
	}
	isAboutQuestion := d.questionID != nil && d.kind != "question"
	if isAboutQuestion {
		// 보관한 질문을 두고 다시 이야기하면 진행 중으로 돌아온다. 쓰는 사이에 지워진 질문이면 질문만 떼고 보낸다.
		tag, err := tx.Exec(ctx, `update questions set archived_at = null where id::text = $1 and couple_id = $2`, *d.questionID, u.CoupleID)
		if err != nil {
			return err
		}
		if tag.RowsAffected() == 0 {
			d.questionID = nil
		}
	}
	m, err := scanMessage(tx.QueryRow(ctx, `insert into chat_messages (id, couple_id, user_id, seq, rev, kind, body, question_id, game_id, effect, is_shared, reply_to_id, created_at)
		values ($1, $2, $3, $4, $4, $5, $6, $7, $8, $9, $10, (select o.id from chat_messages o where o.id = nullif($11, '')::uuid and o.couple_id = $2), clock_timestamp()) on conflict (id) do nothing returning `+messageCols,
		d.id, u.CoupleID, u.ID, rev, d.kind, d.body, d.questionID, d.gameID, d.effect, d.isShared, d.replyToID))
	if err != nil {
		return httpx.NoRows(err, http.StatusConflict, "메시지를 보내지 못했어요. 다시 해 주세요")
	}
	note, err := noteFor(ctx, tx, u, m)
	if err != nil {
		return err
	}
	// 파일을 다 쓴 뒤에 커밋한다. 커밋이 실패하면 파일은 지우고, 그 사이 서버가 꺼져 남은 파일은 정리 작업이 지운다.
	discard := func() {}
	if d.photo != nil || d.voice != nil {
		if m, discard, err = a.attach(ctx, tx, m.ID, d); err != nil {
			return err
		}
	}
	if err := tx.Commit(ctx); err != nil {
		discard()
		return err
	}
	a.notify(u, m.Seq, note)
	if isAboutQuestion {
		a.touchQuestions(r)
	}
	return httpx.WriteJSON(w, http.StatusCreated, m)
}

// touchQuestions는 질문에 붙은 메시지가 바뀌었을 때 상대가 보고 있는 질문 화면도 다시 받게 한다.
func (a *Service) touchQuestions(r *http.Request) {
	a.Changes.Bump(*core.CurrentUser(r).CoupleID, core.ClientIDOf(r), a.Now(), core.AreaDecide)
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
	var questionID *string
	err = a.changeMessage(w, r, func(ctx context.Context, tx pgx.Tx, u core.User, rev int64) (message, error) {
		m, err := scanMessage(tx.QueryRow(ctx, `update chat_messages set rev = $4, body = $5, edited_at = case when body = $5 then edited_at else now() end
			where id::text = $1 and couple_id = $2 and user_id = $3 and kind = 'text' and deleted_at is null returning `+messageCols,
			r.PathValue("id"), u.CoupleID, u.ID, rev, text))
		if err != nil {
			return m, err
		}
		questionID = m.QuestionID
		return m, touchReplies(ctx, tx, m)
	})
	if err == nil && questionID != nil {
		a.touchQuestions(r)
	}
	return err
}

// DELETE /api/chat/messages/{id} — 내가 보낸 메시지를 지운다. 되돌릴 수 없고 그 자리는 삭제된 메시지로 남는다.
// 질문을 만들 때 올라온 카드는 질문을 지울 때 같이 지워지고, 공지사항과 선물은 기록이라 지우지 못한다.
func (a *Service) HandleDeleteMessage(w http.ResponseWriter, r *http.Request) error {
	var (
		fixed            bool
		photoID, voiceID *string
		voiceExt         *string
		questionID       *string
	)
	err := a.changeMessage(w, r, func(ctx context.Context, tx pgx.Tx, u core.User, rev int64) (message, error) {
		if err := tx.QueryRow(ctx, `select photo_id::text, voice_id::text, voice_ext, question_id::text from chat_messages where id::text = $1 and couple_id = $2 and user_id = $3`,
			r.PathValue("id"), u.CoupleID, u.ID).Scan(&photoID, &voiceID, &voiceExt, &questionID); err != nil {
			return message{}, err
		}
		m, err := scanMessage(tx.QueryRow(ctx, `update chat_messages set rev = $4, kind = 'text', body = $5, question_id = null, game_id = null, effect = null, is_shared = false,
				photo_id = null, photo_width = null, photo_height = null, voice_id = null, voice_ms = null, voice_ext = null, voice_wave = null, reply_to_id = null, liked = false, edited_at = null, deleted_at = now()
			where id::text = $1 and couple_id = $2 and user_id = $3 and (kind in ('text', 'game', 'photo', 'voice') or is_shared) and deleted_at is null returning `+messageCols,
			r.PathValue("id"), u.CoupleID, u.ID, rev, deletedBody))
		if err != nil {
			return m, err
		}
		if err := touchReplies(ctx, tx, m); err != nil {
			return m, err
		}
		fixed, err = fixNote(ctx, tx, u, m)
		return m, err
	})
	if err != nil {
		return err
	}
	if photoID != nil {
		a.Media.RemovePhotoFiles(*photoID)
	}
	if voiceID != nil && voiceExt != nil {
		a.Media.RemoveVoiceFile(*voiceID, *voiceExt)
	}
	if questionID != nil {
		a.touchQuestions(r)
	}
	if fixed {
		a.Changes.Bump(*core.CurrentUser(r).CoupleID, "", a.Now(), core.AreaInbox)
	}
	return nil
}

// PUT /api/chat/messages/{id}/like — 상대 메시지에 하트를 켠다. 이미 켜져 있어도 그대로 둔다. 댓글 하트처럼 알림은 보내지 않는다.
func (a *Service) HandleLikeMessage(w http.ResponseWriter, r *http.Request) error {
	return a.setLiked(w, r, true)
}

// DELETE /api/chat/messages/{id}/like — 내가 켠 하트를 끈다. 켜져 있지 않아도 성공으로 본다.
func (a *Service) HandleUnlikeMessage(w http.ResponseWriter, r *http.Request) error {
	return a.setLiked(w, r, false)
}

func (a *Service) setLiked(w http.ResponseWriter, r *http.Request, liked bool) error {
	return a.changeMessage(w, r, func(ctx context.Context, tx pgx.Tx, u core.User, rev int64) (message, error) {
		return scanMessage(tx.QueryRow(ctx, `update chat_messages set rev = $4, liked = $5
			where id::text = $1 and couple_id = $2 and user_id <> $3 and deleted_at is null returning `+messageCols,
			r.PathValue("id"), u.CoupleID, u.ID, rev, liked))
	})
}

// touchReplies는 수정하거나 지운 m에 달린 답장도 바뀐 것으로 친다. 답장 위에 보이는 원래 메시지를 화면이 다시 받게 한다.
func touchReplies(ctx context.Context, tx pgx.Tx, m message) error {
	_, err := tx.Exec(ctx, `update chat_messages set rev = $2 where reply_to_id = $1`, m.ID, m.Rev)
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

// GET /api/chat/me — 받은 메시지의 authorId와 견줄 내 id. API key만 가진 쪽은 자기가 누구인지 다른 주소로 물을 수 없다.
func (a *Service) HandleMe(w http.ResponseWriter, r *http.Request) error {
	return httpx.WriteJSON(w, http.StatusOK, map[string]string{"id": core.CurrentUser(r).ID})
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

// Unread는 상대가 보냈는데 u가 아직 읽지 않은 메시지 수다. 질문을 만들 때 올라온 카드와 선물은 다른 배지가 세어서 뺀다.
func (a *Service) Unread(ctx context.Context, u core.User) (int, error) {
	var n int
	err := a.DB.QueryRow(ctx, `select count(*) from chat_messages m where m.couple_id = $1 and m.user_id <> $2 and m.deleted_at is null and (m.kind not in ('question', 'gift') or m.is_shared)
		and m.seq > coalesce((select read_seq from chat_reads where couple_id = $1 and user_id = $2), 0)`, u.CoupleID, u.ID).Scan(&n)
	return n, err
}
