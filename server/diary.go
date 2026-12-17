package main

import (
	"context"
	"errors"
	"fmt"
	"net/http"
	"strings"
	"time"

	"github.com/jackc/pgx/v5"
)

type comment struct {
	ID        string    `json:"id"`
	AuthorID  string    `json:"authorId"`
	Body      string    `json:"body"`
	CreatedAt time.Time `json:"createdAt"`
	// 고친 적이 없으면 null이다.
	EditedAt *time.Time `json:"editedAt"`
	// 음성 댓글이면 있고 body는 비어 있다.
	Voice *voice `json:"voice"`
	// 댓글 쓴 사람의 상대가 하트를 눌렀으면 true다. 내 댓글에는 누를 수 없어서 누른 사람은 언제나 상대다.
	Liked   bool `json:"liked"`
	voiceID string
}

const commentCols = `id::text, user_id::text, body, created_at, edited_at, voice_id::text, voice_ms, voice_ext, voice_wave,
	exists (select 1 from comment_likes l where l.comment_id = comments.id)`

func scanComment(row pgx.Row) (comment, error) { return scanCommentWith(row) }

// scanCommentWith는 commentCols 뒤에 더 고른 열을 extra로 받는다.
func scanCommentWith(row pgx.Row, extra ...any) (comment, error) {
	var (
		c         comment
		voiceID   *string
		voiceMs   *int
		voiceExt  *string
		voiceWave []byte
	)
	if err := row.Scan(append([]any{&c.ID, &c.AuthorID, &c.Body, &c.CreatedAt, &c.EditedAt, &voiceID, &voiceMs, &voiceExt, &voiceWave, &c.Liked}, extra...)...); err != nil {
		return comment{}, err
	}
	if voiceID != nil && voiceMs != nil && voiceExt != nil {
		c.voiceID = *voiceID
		c.Voice = &voice{URL: voiceURL(*voiceID, *voiceExt), DurationMs: *voiceMs, Wave: voiceWave}
	}
	return c, nil
}

type entry struct {
	ID        string    `json:"id"`
	AuthorID  string    `json:"authorId"`
	Day       string    `json:"day"`
	Body      string    `json:"body"`
	Marks     []mark    `json:"marks"`
	Late      bool      `json:"late"`
	CreatedAt time.Time `json:"createdAt"`
	UpdatedAt time.Time `json:"updatedAt"`
	// 글쓴이 본인이고 쓴 날(한국 시간) 안일 때만 true다.
	Editable bool      `json:"editable"`
	Comments []comment `json:"comments"`
	Photos   []photo   `json:"photos"`
	// 두 사람이 누른 좋아요를 더한 수와, 그중 보는 사람이 누른 수
	Likes   int `json:"likes"`
	MyLikes int `json:"myLikes"`
	// 이 요청으로 새로 쌓인 실타래. 글을 그날 처음 남겼을 때만 있다.
	PointsEarned int `json:"pointsEarned,omitempty"`
	// 실타래를 더 받은 기념일 이름(예: 300일). 기념일이 아니면 없다.
	FeverTitle *string `json:"feverTitle,omitempty"`
}

const entryCols = `id::text, user_id::text, day, body, marks, late, created_at, updated_at`

func (a *app) scanEntry(row pgx.Row, viewerID string) (entry, error) {
	var (
		e entry
		d time.Time
	)
	if err := row.Scan(&e.ID, &e.AuthorID, &d, &e.Body, &e.Marks, &e.Late, &e.CreatedAt, &e.UpdatedAt); err != nil {
		return entry{}, err
	}
	e.Day = formatDay(d)
	e.Editable = e.AuthorID == viewerID && canEdit(e.CreatedAt, a.now())
	e.Comments = []comment{}
	e.Photos = []photo{}
	return e, nil
}

func (a *app) loadComments(ctx context.Context, e *entry) error {
	rows, err := a.db.Query(ctx, `select `+commentCols+` from comments where entry_id = $1 order by created_at`, e.ID)
	if err != nil {
		return err
	}
	list, err := pgx.CollectRows(rows, func(row pgx.CollectableRow) (comment, error) { return scanComment(row) })
	if err != nil {
		return err
	}
	e.Comments = list
	return nil
}

// GET /api/calendar?month=YYYY-MM — 캘린더가 날짜마다 누가 썼는지 표시하는 데 쓴다.
func (a *app) handleCalendar(w http.ResponseWriter, r *http.Request) {
	from, to, err := parseMonth(r.URL.Query().Get("month"))
	if err != nil {
		writeError(w, http.StatusBadRequest, err.Error())
		return
	}
	u := currentUser(r)
	rows, err := a.db.Query(r.Context(), `
		select e.day, bool_or(e.user_id = $2), bool_or(e.user_id <> $2)
		from entries e join users u on u.id = e.user_id
		where u.couple_id = $1 and e.day >= $3 and e.day < $4
		group by e.day order by e.day`, u.CoupleID, u.ID, from, to)
	if err != nil {
		a.internalError(w, r, err)
		return
	}
	type calendarDay struct {
		Day     string `json:"day"`
		Mine    bool   `json:"mine"`
		Partner bool   `json:"partner"`
	}
	days, err := pgx.CollectRows(rows, func(row pgx.CollectableRow) (calendarDay, error) {
		var (
			c calendarDay
			d time.Time
		)
		err := row.Scan(&d, &c.Mine, &c.Partner)
		c.Day = formatDay(d)
		return c, err
	})
	if err != nil {
		a.internalError(w, r, err)
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"days": days})
}

// GET /api/days/{day} — 그날 내 글과 상대 글을 댓글과 함께 돌려준다. 안 쓴 쪽은 null이다.
func (a *app) handleGetDay(w http.ResponseWriter, r *http.Request) {
	d, err := parseDay(r.PathValue("day"))
	if err != nil {
		writeError(w, http.StatusBadRequest, err.Error())
		return
	}
	ctx := r.Context()
	u := currentUser(r)
	rows, err := a.db.Query(ctx, `
		select `+prefixed("e.", entryCols)+` from entries e join users u on u.id = e.user_id
		where u.couple_id = $1 and e.day = $2`, u.CoupleID, d)
	if err != nil {
		a.internalError(w, r, err)
		return
	}
	list, err := pgx.CollectRows(rows, func(row pgx.CollectableRow) (entry, error) { return a.scanEntry(row, u.ID) })
	if err != nil {
		a.internalError(w, r, err)
		return
	}
	res := struct {
		Day     string      `json:"day"`
		Mine    *entry      `json:"mine"`
		Partner *entry      `json:"partner"`
		MyDraft *entryDraft `json:"myDraft"`
		// 글에 붙이려고 미리 올려 둔 내 사진. 없으면 빈 목록이다.
		MyDraftPhotos []photo `json:"myDraftPhotos"`
	}{Day: formatDay(d)}
	if res.MyDraftPhotos, err = loadDraftPhotos(ctx, a.db, u.ID, d); err != nil {
		a.internalError(w, r, err)
		return
	}
	draft, err := scanDraft(a.db.QueryRow(ctx, `select `+draftCols+` from entry_drafts where user_id = $1 and day = $2`, u.ID, d))
	switch {
	case err == nil:
		res.MyDraft = &draft
	case !errors.Is(err, pgx.ErrNoRows):
		a.internalError(w, r, err)
		return
	}
	for i := range list {
		if err := a.loadComments(ctx, &list[i]); err != nil {
			a.internalError(w, r, err)
			return
		}
		if err := a.loadPhotos(ctx, &list[i]); err != nil {
			a.internalError(w, r, err)
			return
		}
		if err := a.loadLikes(ctx, &list[i], u.ID); err != nil {
			a.internalError(w, r, err)
			return
		}
		if list[i].AuthorID == u.ID {
			res.Mine = &list[i]
		} else {
			res.Partner = &list[i]
		}
	}
	writeJSON(w, http.StatusOK, res)
}

// PUT /api/days/{day} — 그날 내 글을 쓰거나 고친다. 지난 날짜에 새로 쓰면 이용권을 하나 쓴다.
func (a *app) handlePutEntry(w http.ResponseWriter, r *http.Request) {
	target, err := parseDay(r.PathValue("day"))
	if err != nil {
		writeError(w, http.StatusBadRequest, err.Error())
		return
	}
	var body struct {
		Body string `json:"body"`
		// 서식을 모르는 예전 웹은 보내지 않는다. 그러면 서식 없는 글로 저장한다.
		Marks []mark `json:"marks"`
		// 다른 기기에서 먼저 쓰거나 고친 글을 모르고 덮어쓰지 않게, 새로 쓰면 create를, 고치면 읽어 둔 updatedAt을 보낸다.
		// 둘 다 없으면 예전 웹이 보낸 요청이라 따지지 않는다.
		Create        bool       `json:"create"`
		BaseUpdatedAt *time.Time `json:"baseUpdatedAt"`
		// 화면이 알고 있는 오늘(YYYY-MM-DD). 새로 쓸 때 서버의 오늘과 다르면 저장하지 않는다.
		ClientToday string `json:"clientToday"`
		// 고치면서 빼기로 한 사진과, 미리 올려 둔 사진 가운데 이 글에 붙일 사진
		RemovePhotoIDs []string `json:"removePhotoIds"`
		DraftPhotoIDs  []string `json:"draftPhotoIds"`
	}
	if err := readJSON(r, &body, 256<<10); err != nil {
		writeError(w, http.StatusBadRequest, "요청을 읽지 못했습니다")
		return
	}
	text, err := cleanBody(body.Body, entryMaxRunes)
	if err != nil {
		writeError(w, http.StatusBadRequest, err.Error())
		return
	}
	marks, err := cleanMarks(body.Body, text, body.Marks)
	if err != nil {
		writeError(w, http.StatusBadRequest, err.Error())
		return
	}
	if body.Create {
		changed, err := dayChanged(body.ClientToday, dayOf(a.now()))
		if err != nil {
			writeError(w, http.StatusBadRequest, err.Error())
			return
		}
		// 409는 화면이 다른 기기와 겹친 것으로 읽어서 따로 412를 쓴다.
		if changed {
			writeError(w, http.StatusPreconditionFailed, "날짜가 바뀌었어요. 화면을 새로 불러왔으니 다시 확인하고 남겨 주세요")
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
	// 같은 사람이 동시에 두 번 올려서 이용권을 겹쳐 쓰지 않게 사용자 행을 잠근다.
	var startedOn time.Time
	if err := tx.QueryRow(ctx, `select c.started_on from users u join couples c on c.id = u.couple_id where u.id = $1 for update of u`, u.ID).
		Scan(&startedOn); err != nil {
		a.internalError(w, r, err)
		return
	}

	existing, err := a.scanEntry(tx.QueryRow(ctx, `select `+entryCols+` from entries where user_id = $1 and day = $2`, u.ID, target), u.ID)
	created := false
	switch {
	case err == nil && body.Create:
		writeError(w, http.StatusConflict, "다른 기기에서 이 날 글을 먼저 남겼어요")
		return
	case err == nil && body.BaseUpdatedAt != nil && !existing.UpdatedAt.Equal(*body.BaseUpdatedAt):
		writeError(w, http.StatusConflict, "다른 기기에서 이 글을 먼저 고쳤어요")
		return
	case errors.Is(err, pgx.ErrNoRows) && body.BaseUpdatedAt != nil:
		writeError(w, http.StatusConflict, "고치던 글이 다른 기기에서 지워졌어요")
		return
	case err == nil:
		if !existing.Editable {
			writeError(w, http.StatusForbidden, "글은 쓴 날에만 고칠 수 있습니다")
			return
		}
		existing, err = a.scanEntry(tx.QueryRow(ctx, `update entries set body = $2, marks = $3, updated_at = now() where id = $1 returning `+entryCols, existing.ID, text, marks), u.ID)
	case errors.Is(err, pgx.ErrNoRows):
		late, checkErr := checkWritableDay(target, dayOf(a.now()), startedOn)
		if checkErr != nil {
			writeError(w, http.StatusBadRequest, checkErr.Error())
			return
		}
		if late {
			passes, passErr := a.passesOf(ctx, tx, u.ID, startedOn)
			if passErr != nil {
				a.internalError(w, r, passErr)
				return
			}
			if passes.Left == 0 {
				writeError(w, http.StatusForbidden, "지난 날짜 쓰기 이용권이 없습니다")
				return
			}
		}
		existing, err = a.scanEntry(tx.QueryRow(ctx, `insert into entries (user_id, day, body, marks, late) values ($1, $2, $3, $4, $5) returning `+entryCols,
			u.ID, target, text, marks, late), u.ID)
		created = true
	}
	if err != nil {
		a.internalError(w, r, err)
		return
	}
	if _, err := tx.Exec(ctx, `delete from entry_drafts where user_id = $1 and day = $2`, u.ID, target); err != nil {
		a.internalError(w, r, err)
		return
	}
	removedPhotos, err := attachDraftPhotos(ctx, tx, existing.ID, u.ID, target, body.RemovePhotoIDs, body.DraftPhotoIDs)
	// 409는 화면이 다른 기기와 겹친 것으로 읽어서 사진 문제는 422로 알린다.
	if errors.Is(err, errTooManyPhotos) || errors.Is(err, errDraftPhotoGone) {
		writeError(w, http.StatusUnprocessableEntity, err.Error())
		return
	}
	if err != nil {
		a.internalError(w, r, err)
		return
	}
	earned := 0
	var fever *anniversary
	if created {
		birthdays, bErr := a.coupleBirthdays(ctx, *u.CoupleID)
		if bErr != nil {
			a.internalError(w, r, bErr)
			return
		}
		fever = feverOf(startedOn, birthdays, target)
		if earned, err = grantEntryPoints(ctx, tx, u.ID, target, entryPoints(fever)); err != nil {
			a.internalError(w, r, err)
			return
		}
	}
	if err := tx.Commit(ctx); err != nil {
		a.internalError(w, r, err)
		return
	}
	for _, id := range removedPhotos {
		a.removePhotoFiles(id)
	}
	existing.PointsEarned = earned
	if earned > 0 && fever != nil {
		existing.FeverTitle = &fever.Title
	}
	if created {
		a.notifyPartner(u, pushNote{Kind: pushDiary, Title: u.Nickname, Body: entryNoteBody(target, dayOf(a.now())), Path: diaryPath(target, "partner"), Thread: "diary"})
	}
	a.respondEntry(w, r, existing)
}

// DELETE /api/days/{day} — 그날 내 글을 지운다. 고치기처럼 쓴 날에만 된다.
// 댓글, 사진, 좋아요는 함께 지워지고, 이용권으로 쓴 글이면 이용권 수가 돌아온다.
func (a *app) handleDeleteEntry(w http.ResponseWriter, r *http.Request) {
	target, err := parseDay(r.PathValue("day"))
	if err != nil {
		writeError(w, http.StatusBadRequest, err.Error())
		return
	}
	ctx := r.Context()
	u := currentUser(r)
	tx, err := a.db.Begin(ctx)
	if err != nil {
		a.internalError(w, r, err)
		return
	}
	defer tx.Rollback(ctx)
	existing, err := a.scanEntry(tx.QueryRow(ctx, `select `+entryCols+` from entries where user_id = $1 and day = $2 for update`, u.ID, target), u.ID)
	if errors.Is(err, pgx.ErrNoRows) {
		writeError(w, http.StatusNotFound, "글을 찾지 못했습니다")
		return
	}
	if err != nil {
		a.internalError(w, r, err)
		return
	}
	if !existing.Editable {
		writeError(w, http.StatusForbidden, "글은 쓴 날에만 지울 수 있습니다")
		return
	}
	rows, err := tx.Query(ctx, `select id::text from entry_photos where entry_id = $1`, existing.ID)
	if err != nil {
		a.internalError(w, r, err)
		return
	}
	photoIDs, err := pgx.CollectRows(rows, pgx.RowTo[string])
	if err != nil {
		a.internalError(w, r, err)
		return
	}
	voices, err := collectVoiceFiles(tx.Query(ctx, `select voice_id::text, voice_ext from comments where entry_id = $1 and voice_id is not null`, existing.ID))
	if err != nil {
		a.internalError(w, r, err)
		return
	}
	if _, err := tx.Exec(ctx, `delete from entries where id = $1`, existing.ID); err != nil {
		a.internalError(w, r, err)
		return
	}
	if err := tx.Commit(ctx); err != nil {
		a.internalError(w, r, err)
		return
	}
	for _, id := range photoIDs {
		a.removePhotoFiles(id)
	}
	a.removeVoiceFiles(voices)
	w.WriteHeader(http.StatusNoContent)
}

type entryDraft struct {
	Body    string    `json:"body"`
	Marks   []mark    `json:"marks"`
	SavedAt time.Time `json:"savedAt"`
}

const draftCols = `body, marks, saved_at`

func scanDraft(row pgx.Row) (entryDraft, error) {
	var d entryDraft
	return d, row.Scan(&d.Body, &d.Marks, &d.SavedAt)
}

// PUT /api/days/{day}/draft — 남기기 전의 글을 임시저장한다. 그날 임시저장은 하나라서 덮어쓴다.
func (a *app) handlePutDraft(w http.ResponseWriter, r *http.Request) {
	target, err := parseDay(r.PathValue("day"))
	if err != nil {
		writeError(w, http.StatusBadRequest, err.Error())
		return
	}
	var body struct {
		Body  string `json:"body"`
		Marks []mark `json:"marks"`
	}
	if err := readJSON(r, &body, 256<<10); err != nil {
		writeError(w, http.StatusBadRequest, "요청을 읽지 못했습니다")
		return
	}
	text, err := cleanBody(body.Body, entryMaxRunes)
	if err != nil {
		writeError(w, http.StatusBadRequest, err.Error())
		return
	}
	marks, err := cleanMarks(body.Body, text, body.Marks)
	if err != nil {
		writeError(w, http.StatusBadRequest, err.Error())
		return
	}
	u := currentUser(r)
	// 글을 쓸 수 없는 날짜(미래, 사귀기 전)에는 임시저장도 받지 않는다. 아무 날짜에나 행을 쌓지 못하게 한다.
	startedOn, err := a.startedOn(r.Context(), *u.CoupleID)
	if err != nil {
		a.internalError(w, r, err)
		return
	}
	if _, err := checkWritableDay(target, dayOf(a.now()), startedOn); err != nil {
		writeError(w, http.StatusBadRequest, err.Error())
		return
	}
	d, err := scanDraft(a.db.QueryRow(r.Context(), `
		insert into entry_drafts (user_id, day, body, marks) values ($1, $2, $3, $4)
		on conflict (user_id, day) do update set body = excluded.body, marks = excluded.marks, saved_at = now()
		returning `+draftCols, u.ID, target, text, marks))
	if err != nil {
		a.internalError(w, r, err)
		return
	}
	writeJSON(w, http.StatusOK, d)
}

// DELETE /api/days/{day}/draft — 임시저장한 글과 그날 미리 올려 둔 사진을 지운다. 없어도 성공으로 본다.
func (a *app) handleDeleteDraft(w http.ResponseWriter, r *http.Request) {
	target, err := parseDay(r.PathValue("day"))
	if err != nil {
		writeError(w, http.StatusBadRequest, err.Error())
		return
	}
	if _, err := a.db.Exec(r.Context(), `delete from entry_drafts where user_id = $1 and day = $2`, currentUser(r).ID, target); err != nil {
		a.internalError(w, r, err)
		return
	}
	if err := a.discardDraftPhotos(r.Context(), currentUser(r).ID, target); err != nil {
		a.internalError(w, r, err)
		return
	}
	w.WriteHeader(http.StatusNoContent)
}

// diaryPath는 끄적끄적 알림을 눌렀을 때 열 주소다. side는 받는 사람 기준으로 mine(내 글)이나 partner(상대 글)다.
func diaryPath(d day, side string) string {
	return "/?day=" + formatDay(d) + "&side=" + side
}

// commentPath는 댓글 알림 주소다. 화면이 그 댓글까지 내려가 잠깐 강조한다.
func commentPath(d day, side, commentID string) string {
	return diaryPath(d, side) + "&comment=" + commentID
}

// commentSide는 댓글 알림을 받는 사람(댓글 쓴 사람의 상대) 기준으로 댓글이 달린 글이 어느 쪽인지 고른다.
func commentSide(entryAuthorID, commenterID string) string {
	if entryAuthorID == commenterID {
		return "partner"
	}
	return "mine"
}

// 고친 글은 알리지 않는다. 처음 남겼을 때만 알린다.
func entryNoteBody(target, today day) string {
	if target.Equal(today) {
		return "오늘의 끄적끄적을 남겼어요"
	}
	return fmt.Sprintf("%d월 %d일 끄적끄적을 남겼어요", int(target.Month()), target.Day())
}

// POST /api/entries/{id}/comments — 두 사람 다 어느 글에든 댓글을 달 수 있다.
func (a *app) handleAddComment(w http.ResponseWriter, r *http.Request) {
	var body struct {
		Body string `json:"body"`
	}
	if err := readJSON(r, &body, 16<<10); err != nil {
		writeError(w, http.StatusBadRequest, "요청을 읽지 못했습니다")
		return
	}
	text, err := cleanBody(body.Body, commentMaxRunes)
	if err != nil {
		writeError(w, http.StatusBadRequest, err.Error())
		return
	}
	u := currentUser(r)
	var (
		c             comment
		entryDay      day
		entryAuthorID string
	)
	row := a.db.QueryRow(r.Context(), `
		insert into comments (entry_id, user_id, body)
		select e.id, $3, $4 from entries e join users w on w.id = e.user_id
		where e.id::text = $1 and w.couple_id = $2
		returning `+commentCols+`,
			(select e.day from entries e where e.id = comments.entry_id), (select e.user_id::text from entries e where e.id = comments.entry_id)`,
		r.PathValue("id"), u.CoupleID, u.ID, text)
	c, err = scanCommentWith(row, &entryDay, &entryAuthorID)
	if errors.Is(err, pgx.ErrNoRows) {
		writeError(w, http.StatusNotFound, "글을 찾지 못했습니다")
		return
	}
	if err != nil {
		a.internalError(w, r, err)
		return
	}
	a.notifyPartner(u, pushNote{Kind: pushComment, Title: u.Nickname + "님의 댓글", Body: clip(text), Path: commentPath(entryDay, commentSide(entryAuthorID, u.ID), c.ID), Thread: "diary"})
	writeJSON(w, http.StatusCreated, c)
}

// PUT /api/comments/{id} — 내 댓글만 고친다. 내용이 그대로면 고친 때를 남기지 않는다.
func (a *app) handleUpdateComment(w http.ResponseWriter, r *http.Request) {
	var body struct {
		Body string `json:"body"`
	}
	if err := readJSON(r, &body, 16<<10); err != nil {
		writeError(w, http.StatusBadRequest, "요청을 읽지 못했습니다")
		return
	}
	text, err := cleanBody(body.Body, commentMaxRunes)
	if err != nil {
		writeError(w, http.StatusBadRequest, err.Error())
		return
	}
	c, err := scanComment(a.db.QueryRow(r.Context(), `
		update comments set body = $3, edited_at = case when body = $3 then edited_at else now() end
		where id::text = $1 and user_id = $2 and voice_id is null
		returning `+commentCols, r.PathValue("id"), currentUser(r).ID, text))
	if errors.Is(err, pgx.ErrNoRows) {
		writeError(w, http.StatusNotFound, "댓글을 찾지 못했습니다")
		return
	}
	if err != nil {
		a.internalError(w, r, err)
		return
	}
	writeJSON(w, http.StatusOK, c)
}

// DELETE /api/comments/{id} — 내 댓글만 지운다.
func (a *app) handleDeleteComment(w http.ResponseWriter, r *http.Request) {
	var voiceID, voiceExt *string
	err := a.db.QueryRow(r.Context(), `delete from comments where id::text = $1 and user_id = $2 returning voice_id::text, voice_ext`,
		r.PathValue("id"), currentUser(r).ID).Scan(&voiceID, &voiceExt)
	if errors.Is(err, pgx.ErrNoRows) {
		writeError(w, http.StatusNotFound, "댓글을 찾지 못했습니다")
		return
	}
	if err != nil {
		a.internalError(w, r, err)
		return
	}
	if voiceID != nil && voiceExt != nil {
		a.removeVoiceFile(*voiceID, *voiceExt)
	}
	w.WriteHeader(http.StatusNoContent)
}

func prefixed(prefix, cols string) string {
	var out strings.Builder
	for i, col := range splitList(cols) {
		if i > 0 {
			out.WriteString(", ")
		}
		out.WriteString(prefix + col)
	}
	return out.String()
}
