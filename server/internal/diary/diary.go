package diary

import (
	"context"
	"errors"
	"fmt"
	"net/http"
	"strings"
	"time"

	"github.com/jackc/pgx/v5"

	"thread-of-destiny/server/internal/core"
	"thread-of-destiny/server/internal/httpx"
	"thread-of-destiny/server/internal/media"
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
	ID        string      `json:"id"`
	AuthorID  string      `json:"authorId"`
	Day       string      `json:"day"`
	Body      string      `json:"body"`
	Marks     []core.Mark `json:"marks"`
	Late      bool        `json:"late"`
	CreatedAt time.Time   `json:"createdAt"`
	UpdatedAt time.Time   `json:"updatedAt"`
	// 글쓴이 본인이고 쓴 날(한국 시간) 안일 때만 true다.
	Editable bool          `json:"editable"`
	Comments []comment     `json:"comments"`
	Photos   []media.Photo `json:"photos"`
	// 두 사람이 누른 좋아요를 더한 수와, 그중 보는 사람이 누른 수
	Likes   int `json:"likes"`
	MyLikes int `json:"myLikes"`
	// 이 요청으로 새로 쌓인 실타래. 글을 그날 처음 남겼을 때만 있다.
	PointsEarned int `json:"pointsEarned,omitempty"`
	// 실타래를 더 받은 기념일 이름(예: 300일). 기념일이 아니면 없다.
	FeverTitle *string `json:"feverTitle,omitempty"`
	// 이 요청으로 지운 그날 임시저장. 화면이 모르던 글이면 버리지 않고 따로 둘 수 있게 돌려준다.
	ReplacedDraft *entryDraft `json:"replacedDraft,omitempty"`
}

const entryCols = `id::text, user_id::text, day, body, marks, late, created_at, updated_at`

func (a *Service) scanEntry(row pgx.Row, viewerID string) (entry, error) {
	var (
		e entry
		d time.Time
	)
	if err := row.Scan(&e.ID, &e.AuthorID, &d, &e.Body, &e.Marks, &e.Late, &e.CreatedAt, &e.UpdatedAt); err != nil {
		return entry{}, err
	}
	e.Day = core.FormatDay(d)
	e.Editable = e.AuthorID == viewerID && core.CanEdit(e.CreatedAt, a.Now())
	e.Comments = []comment{}
	e.Photos = []media.Photo{}
	return e, nil
}

func (a *Service) loadComments(ctx context.Context, e *entry) error {
	rows, err := a.DB.Query(ctx, `select `+commentCols+` from comments where entry_id = $1 order by created_at`, e.ID)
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

// GET /api/calendar?month=YYYY-MM — 캘린더가 날짜마다 누가 글을 썼고 누가 오늘의 질문에 답했는지 표시하는 데 쓴다.
func (a *Service) HandleCalendar(w http.ResponseWriter, r *http.Request) error {
	from, to, err := core.ParseMonth(r.URL.Query().Get("month"))
	if err != nil {
		return httpx.BadRequest(err)
	}
	u := core.CurrentUser(r)
	rows, err := a.DB.Query(r.Context(), `
		select day, bool_or(wrote and mine), bool_or(wrote and not mine), bool_or(not wrote and mine), bool_or(not wrote and not mine)
		from (
			select e.day, true as wrote, e.user_id = $2 as mine from entries e join users u on u.id = e.user_id
			where u.couple_id = $1 and e.day >= $3 and e.day < $4
			union all
			select x.day, false, x.user_id = $2 from daily_answers x join users u on u.id = x.user_id
			where u.couple_id = $1 and x.day >= $3 and x.day < $4
		) t group by day order by day`, u.CoupleID, u.ID, from, to)
	if err != nil {
		return err
	}
	type calendarDay struct {
		Day     string `json:"day"`
		Mine    bool   `json:"mine"`
		Partner bool   `json:"partner"`
		// 그날 오늘의 질문에 답했는지. 글을 썼는지와 따로라서 답만 남긴 날은 mine, partner가 false다.
		MineAnswered    bool `json:"mineAnswered"`
		PartnerAnswered bool `json:"partnerAnswered"`
	}
	days, err := pgx.CollectRows(rows, func(row pgx.CollectableRow) (calendarDay, error) {
		var (
			c calendarDay
			d time.Time
		)
		err := row.Scan(&d, &c.Mine, &c.Partner, &c.MineAnswered, &c.PartnerAnswered)
		c.Day = core.FormatDay(d)
		return c, err
	})
	if err != nil {
		return err
	}
	return httpx.WriteJSON(w, http.StatusOK, map[string]any{"days": days})
}

// GET /api/days/{day} — 그날 내 글과 상대 글을 댓글과 함께 돌려준다. 안 쓴 쪽은 null이다.
func (a *Service) HandleGetDay(w http.ResponseWriter, r *http.Request) error {
	d, err := core.ParseDay(r.PathValue("day"))
	if err != nil {
		return httpx.BadRequest(err)
	}
	ctx := r.Context()
	u := core.CurrentUser(r)
	rows, err := a.DB.Query(ctx, `
		select `+prefixed("e.", entryCols)+` from entries e join users u on u.id = e.user_id
		where u.couple_id = $1 and e.day = $2`, u.CoupleID, d)
	if err != nil {
		return err
	}
	list, err := pgx.CollectRows(rows, func(row pgx.CollectableRow) (entry, error) { return a.scanEntry(row, u.ID) })
	if err != nil {
		return err
	}
	res := struct {
		Day     string      `json:"day"`
		Mine    *entry      `json:"mine"`
		Partner *entry      `json:"partner"`
		MyDraft *entryDraft `json:"myDraft"`
		// 글에 붙이려고 미리 올려 둔 내 사진. 없으면 빈 목록이다.
		MyDraftPhotos []media.Photo `json:"myDraftPhotos"`
		// 그날 오늘의 질문. 질문이 없는 날이면 null이다.
		Question *dailyQuestion `json:"question"`
		// 두 사람이 그날 질문에 남긴 답. 먼저 남긴 것부터 온다.
		Answers []dailyAnswer `json:"answers"`
	}{Day: core.FormatDay(d)}
	if res.Question, err = questionOf(ctx, a.DB, d); err != nil {
		return err
	}
	if res.Answers, err = a.answersOf(ctx, *u.CoupleID, u.ID, d); err != nil {
		return err
	}
	if res.MyDraftPhotos, err = loadDraftPhotos(ctx, a.DB, u.ID, d); err != nil {
		return err
	}
	draft, err := scanDraft(a.DB.QueryRow(ctx, `select `+draftCols+` from entry_drafts where user_id = $1 and day = $2`, u.ID, d))
	switch {
	case err == nil:
		res.MyDraft = &draft
	case !errors.Is(err, pgx.ErrNoRows):
		return err
	}
	for i := range list {
		if err := a.loadComments(ctx, &list[i]); err != nil {
			return err
		}
		if err := a.loadPhotos(ctx, &list[i]); err != nil {
			return err
		}
		if err := a.loadLikes(ctx, &list[i], u.ID); err != nil {
			return err
		}
		if list[i].AuthorID == u.ID {
			res.Mine = &list[i]
		} else {
			res.Partner = &list[i]
		}
	}
	return httpx.WriteJSON(w, http.StatusOK, res)
}

// PUT /api/days/{day} — 그날 내 글을 쓰거나 고친다. 지난 날짜에 새로 쓰면 이용권을 하나 쓴다.
func (a *Service) HandlePutEntry(w http.ResponseWriter, r *http.Request) error {
	target, err := core.ParseDay(r.PathValue("day"))
	if err != nil {
		return httpx.BadRequest(err)
	}
	var body struct {
		Body string `json:"body"`
		// 서식을 모르는 예전 웹은 보내지 않는다. 그러면 서식 없는 글로 저장한다.
		Marks []core.Mark `json:"marks"`
		// 다른 기기에서 먼저 쓰거나 고친 글을 모르고 덮어쓰지 않게, 새로 쓰면 create를, 고치면 읽어 둔 updatedAt을 보낸다.
		// 둘 다 없으면 예전 웹이 보낸 요청이라 따지지 않는다.
		Create        bool       `json:"create"`
		BaseUpdatedAt *time.Time `json:"baseUpdatedAt"`
		// 화면이 알고 있는 오늘(YYYY-MM-DD). 새로 쓸 때 서버의 오늘과 다르면 저장하지 않는다.
		ClientToday string `json:"clientToday"`
		// 고치면서 빼기로 한 사진과, 미리 올려 둔 사진 가운데 이 글에 붙일 사진
		RemovePhotoIDs []string `json:"removePhotoIds"`
		DraftPhotoIDs  []string `json:"draftPhotoIds"`
		// 빼고 붙인 뒤에 남는 사진의 차례
		PhotoOrder []string `json:"photoOrder"`
	}
	if err := httpx.ReadJSON(r, &body, 256<<10); err != nil {
		return err
	}
	text, err := core.CleanBody(body.Body, core.EntryMaxRunes)
	if err != nil {
		return httpx.BadRequest(err)
	}
	marks, err := core.CleanMarks(body.Body, text, body.Marks)
	if err != nil {
		return httpx.BadRequest(err)
	}
	if body.Create {
		changed, err := core.DayChanged(body.ClientToday, core.DayOf(a.Now()))
		if err != nil {
			return httpx.BadRequest(err)
		}
		// 409는 화면이 다른 기기와 겹친 것으로 읽어서 따로 412를 쓴다.
		if changed {
			return httpx.Error(http.StatusPreconditionFailed, "날짜가 바뀌었어요. 화면을 새로 불러왔으니 다시 확인하고 남겨 주세요")
		}
	}

	ctx := r.Context()
	u := core.CurrentUser(r)
	tx, err := a.DB.Begin(ctx)
	if err != nil {
		return err
	}
	defer tx.Rollback(ctx)
	// 같은 사람이 동시에 두 번 올려서 이용권을 겹쳐 쓰지 않게 사용자 행을 잠근다.
	var startedOn time.Time
	if err := tx.QueryRow(ctx, `select c.started_on from users u join couples c on c.id = u.couple_id where u.id = $1 for update of u`, u.ID).
		Scan(&startedOn); err != nil {
		return err
	}

	existing, err := a.scanEntry(tx.QueryRow(ctx, `select `+entryCols+` from entries where user_id = $1 and day = $2`, u.ID, target), u.ID)
	created := false
	switch {
	case err == nil && body.Create:
		return httpx.Error(http.StatusConflict, "다른 기기에서 이 날 글을 먼저 남겼어요")
	case err == nil && body.BaseUpdatedAt != nil && !existing.UpdatedAt.Equal(*body.BaseUpdatedAt):
		return httpx.Error(http.StatusConflict, "다른 기기에서 이 글을 먼저 수정했어요")
	case errors.Is(err, pgx.ErrNoRows) && body.BaseUpdatedAt != nil:
		return httpx.Error(http.StatusConflict, "수정하던 글이 다른 기기에서 지워졌어요")
	case err == nil:
		if !existing.Editable {
			return httpx.Error(http.StatusForbidden, "글은 쓴 날에만 수정할 수 있어요")
		}
		existing, err = a.scanEntry(tx.QueryRow(ctx, `update entries set body = $2, marks = $3, updated_at = now() where id = $1 returning `+entryCols,
			existing.ID, text, marks), u.ID)
	case errors.Is(err, pgx.ErrNoRows):
		late, checkErr := core.CheckWritableDay(target, core.DayOf(a.Now()), startedOn)
		if checkErr != nil {
			return httpx.BadRequest(checkErr)
		}
		if late {
			passes, passErr := a.PassesOf(ctx, tx, u.ID, startedOn)
			if passErr != nil {
				return passErr
			}
			if passes.Left == 0 {
				return httpx.Error(http.StatusForbidden, "지난 날짜 쓰기 이용권이 없어요")
			}
		}
		existing, err = a.scanEntry(tx.QueryRow(ctx, `insert into entries (user_id, day, body, marks, late) values ($1, $2, $3, $4, $5) returning `+entryCols,
			u.ID, target, text, marks, late), u.ID)
		created = true
	}
	if err != nil {
		return err
	}
	replaced, err := scanDraft(tx.QueryRow(ctx, `delete from entry_drafts where user_id = $1 and day = $2 returning `+draftCols, u.ID, target))
	switch {
	case err == nil:
		existing.ReplacedDraft = &replaced
	case !errors.Is(err, pgx.ErrNoRows):
		return err
	}
	removedPhotos, err := attachDraftPhotos(ctx, tx, existing.ID, u.ID, target, body.RemovePhotoIDs, body.DraftPhotoIDs, photosPerEntry(u))
	// 409는 화면이 다른 기기와 겹친 것으로 읽어서 사진 문제는 422로 알린다.
	if _, tooMany := errors.AsType[tooManyPhotosError](err); tooMany || errors.Is(err, errDraftPhotoGone) {
		return httpx.Error(http.StatusUnprocessableEntity, err.Error())
	}
	if err != nil {
		return err
	}
	if err := orderPhotos(ctx, tx, existing.ID, body.PhotoOrder); err != nil {
		return err
	}
	earned := 0
	var fever *core.Anniversary
	isPassReused := false
	if created && existing.Late {
		if isPassReused, err = takeReturnedPass(ctx, tx, u.ID); err != nil {
			return err
		}
	}
	if created && !isPassReused {
		birthdays, bErr := a.CoupleBirthdays(ctx, *u.CoupleID)
		if bErr != nil {
			return bErr
		}
		fever = core.FeverOf(startedOn, birthdays, target)
		if earned, err = core.GrantEntryPoints(ctx, tx, u.ID, target, core.EntryPoints(fever)); err != nil {
			return err
		}
	}
	if err := tx.Commit(ctx); err != nil {
		return err
	}
	for _, id := range removedPhotos {
		a.Media.RemovePhotoFiles(id)
	}
	existing.PointsEarned = earned
	if earned > 0 && fever != nil {
		existing.FeverTitle = &fever.Title
	}
	if created {
		a.NotifyPartner(u, core.PushNote{Kind: core.PushDiary, Title: u.Nickname, Body: entryNoteBody(target, core.DayOf(a.Now())), Path: diaryPath(target, "partner"), Thread: "diary"})
	}
	return a.respondEntry(w, r, existing)
}

// takeReturnedPass는 지금 쓴 이용권이 지운 글에서 돌아온 것인지 본다. 이용권 한 장으로 날짜를 바꿔 가며 쓰고 지워서 실타래를 거듭 받지 못하게 한다.
func takeReturnedPass(ctx context.Context, tx pgx.Tx, userID string) (bool, error) {
	tag, err := tx.Exec(ctx, `update users set returned_passes = returned_passes - 1 where id = $1 and returned_passes > 0`, userID)
	return tag.RowsAffected() > 0, err
}

// DELETE /api/days/{day} — 그날 내 글을 지운다. 고치기처럼 쓴 날에만 된다.
// 댓글, 사진, 좋아요는 함께 지워지고, 이용권으로 쓴 글이면 이용권 수가 돌아온다.
func (a *Service) HandleDeleteEntry(w http.ResponseWriter, r *http.Request) error {
	target, err := core.ParseDay(r.PathValue("day"))
	if err != nil {
		return httpx.BadRequest(err)
	}
	ctx := r.Context()
	u := core.CurrentUser(r)
	tx, err := a.DB.Begin(ctx)
	if err != nil {
		return err
	}
	defer tx.Rollback(ctx)
	// 글쓰기처럼 사용자 행을 먼저 잠가서 두 요청이 서로를 기다리지 않게 한다.
	if err := core.LockUser(ctx, tx, u.ID); err != nil {
		return err
	}
	existing, err := a.scanEntry(tx.QueryRow(ctx, `select `+entryCols+` from entries where user_id = $1 and day = $2 for update`, u.ID, target), u.ID)
	if err != nil {
		return httpx.NotFound(err, "글을 찾지 못했어요")
	}
	if !existing.Editable {
		return httpx.Error(http.StatusForbidden, "글은 쓴 날에만 지울 수 있어요")
	}
	rows, err := tx.Query(ctx, `select id::text from entry_photos where entry_id = $1`, existing.ID)
	if err != nil {
		return err
	}
	photoIDs, err := pgx.CollectRows(rows, pgx.RowTo[string])
	if err != nil {
		return err
	}
	voices, err := media.CollectVoiceFiles(tx.Query(ctx, `select voice_id::text, voice_ext from comments where entry_id = $1 and voice_id is not null`, existing.ID))
	if err != nil {
		return err
	}
	if _, err := tx.Exec(ctx, `delete from entries where id = $1`, existing.ID); err != nil {
		return err
	}
	if existing.Late {
		if _, err := tx.Exec(ctx, `update users set returned_passes = returned_passes + 1 where id = $1`, u.ID); err != nil {
			return err
		}
	}
	if err := tx.Commit(ctx); err != nil {
		return err
	}
	for _, id := range photoIDs {
		a.Media.RemovePhotoFiles(id)
	}
	a.Media.RemoveVoiceFiles(voices)
	return httpx.NoContent(w)
}

type entryDraft struct {
	Body    string      `json:"body"`
	Marks   []core.Mark `json:"marks"`
	SavedAt time.Time   `json:"savedAt"`
	// 이 요청으로 덮어쓴 임시저장. 저장 응답에만 있다.
	Replaced *entryDraft `json:"replaced,omitempty"`
}

const draftCols = `body, marks, saved_at`

func scanDraft(row pgx.Row) (entryDraft, error) {
	var d entryDraft
	return d, row.Scan(&d.Body, &d.Marks, &d.SavedAt)
}

// PUT /api/days/{day}/draft — 남기기 전의 글을 임시저장한다. 그날 임시저장은 하나라서 덮어쓴다.
// 다른 기기에서 저장한 글을 모르고 덮어써도 잃지 않게, 덮어쓴 글을 응답에 담는다.
func (a *Service) HandlePutDraft(w http.ResponseWriter, r *http.Request) error {
	target, err := core.ParseDay(r.PathValue("day"))
	if err != nil {
		return httpx.BadRequest(err)
	}
	var body struct {
		Body  string      `json:"body"`
		Marks []core.Mark `json:"marks"`
	}
	if err := httpx.ReadJSON(r, &body, 256<<10); err != nil {
		return err
	}
	text, err := core.CleanBody(body.Body, core.EntryMaxRunes)
	if err != nil {
		return httpx.BadRequest(err)
	}
	marks, err := core.CleanMarks(body.Body, text, body.Marks)
	if err != nil {
		return httpx.BadRequest(err)
	}
	ctx := r.Context()
	u := core.CurrentUser(r)
	// 글을 쓸 수 없는 날짜(미래, 사귀기 전)에는 임시저장도 받지 않는다. 아무 날짜에나 행을 쌓지 못하게 한다.
	startedOn, err := a.StartedOn(ctx, *u.CoupleID)
	if err != nil {
		return err
	}
	if _, err := core.CheckWritableDay(target, core.DayOf(a.Now()), startedOn); err != nil {
		return httpx.BadRequest(err)
	}
	tx, err := a.DB.Begin(ctx)
	if err != nil {
		return err
	}
	defer tx.Rollback(ctx)
	// 두 기기가 동시에 저장해도 나중 요청이 먼저 것을 읽고 덮어쓰게 사용자 행을 잠근다.
	if err := core.LockUser(ctx, tx, u.ID); err != nil {
		return err
	}
	replaced, err := scanDraft(tx.QueryRow(ctx, `select `+draftCols+` from entry_drafts where user_id = $1 and day = $2`, u.ID, target))
	hasReplaced := err == nil
	if err != nil && !errors.Is(err, pgx.ErrNoRows) {
		return err
	}
	d, err := scanDraft(tx.QueryRow(ctx, `
		insert into entry_drafts (user_id, day, body, marks) values ($1, $2, $3, $4)
		on conflict (user_id, day) do update set body = excluded.body, marks = excluded.marks, saved_at = now()
		returning `+draftCols, u.ID, target, text, marks))
	if err != nil {
		return err
	}
	if err := tx.Commit(ctx); err != nil {
		return err
	}
	if hasReplaced {
		d.Replaced = &replaced
	}
	return httpx.WriteJSON(w, http.StatusOK, d)
}

// DELETE /api/days/{day}/draft — 임시저장한 글과 그날 미리 올려 둔 사진을 지운다. 없어도 성공으로 본다.
func (a *Service) HandleDeleteDraft(w http.ResponseWriter, r *http.Request) error {
	target, err := core.ParseDay(r.PathValue("day"))
	if err != nil {
		return httpx.BadRequest(err)
	}
	if _, err := a.DB.Exec(r.Context(), `delete from entry_drafts where user_id = $1 and day = $2`, core.CurrentUser(r).ID, target); err != nil {
		return err
	}
	if err := a.discardDraftPhotos(r.Context(), core.CurrentUser(r).ID, target); err != nil {
		return err
	}
	return httpx.NoContent(w)
}

// diaryPath는 끄적끄적 알림을 눌렀을 때 열 주소다. side는 받는 사람 기준으로 mine(내 글)이나 partner(상대 글)다.
func diaryPath(d core.Day, side string) string {
	return "/?day=" + core.FormatDay(d) + "&side=" + side
}

// commentPath는 댓글 알림 주소다. 화면이 그 댓글까지 내려가 잠깐 강조한다.
func commentPath(d core.Day, side, commentID string) string {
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
func entryNoteBody(target, today core.Day) string {
	if target.Equal(today) {
		return "오늘의 끄적끄적을 남겼어요"
	}
	return fmt.Sprintf("%d월 %d일 끄적끄적을 남겼어요", int(target.Month()), target.Day())
}

// POST /api/entries/{id}/comments — 두 사람 다 어느 글에든 댓글을 달 수 있다.
func (a *Service) HandleAddComment(w http.ResponseWriter, r *http.Request) error {
	var body struct {
		Body string `json:"body"`
	}
	if err := httpx.ReadJSON(r, &body, 16<<10); err != nil {
		return err
	}
	text, err := core.CleanBody(body.Body, core.CommentMaxRunes)
	if err != nil {
		return httpx.BadRequest(err)
	}
	u := core.CurrentUser(r)
	var (
		c             comment
		entryDay      core.Day
		entryAuthorID string
	)
	row := a.DB.QueryRow(r.Context(), `
		insert into comments (entry_id, user_id, body)
		select e.id, $3, $4 from entries e join users w on w.id = e.user_id
		where e.id::text = $1 and w.couple_id = $2
		returning `+commentCols+`,
			(select e.day from entries e where e.id = comments.entry_id), (select e.user_id::text from entries e where e.id = comments.entry_id)`,
		r.PathValue("id"), u.CoupleID, u.ID, text)
	c, err = scanCommentWith(row, &entryDay, &entryAuthorID)
	if err != nil {
		return httpx.NotFound(err, "글을 찾지 못했어요")
	}
	a.NotifyPartner(u, core.PushNote{Kind: core.PushComment, Title: u.Nickname + "님의 댓글", Body: core.Clip(text), Path: commentPath(entryDay, commentSide(entryAuthorID, u.ID), c.ID), Thread: "diary"})
	return httpx.WriteJSON(w, http.StatusCreated, c)
}

// PUT /api/comments/{id} — 내 댓글만 고친다. 내용이 그대로면 고친 때를 남기지 않는다.
func (a *Service) HandleUpdateComment(w http.ResponseWriter, r *http.Request) error {
	var body struct {
		Body string `json:"body"`
	}
	if err := httpx.ReadJSON(r, &body, 16<<10); err != nil {
		return err
	}
	text, err := core.CleanBody(body.Body, core.CommentMaxRunes)
	if err != nil {
		return httpx.BadRequest(err)
	}
	c, err := scanComment(a.DB.QueryRow(r.Context(), `
		update comments set body = $3, edited_at = case when body = $3 then edited_at else now() end
		where id::text = $1 and user_id = $2 and voice_id is null
		returning `+commentCols, r.PathValue("id"), core.CurrentUser(r).ID, text))
	if err != nil {
		return httpx.NotFound(err, "댓글을 찾지 못했어요")
	}
	return httpx.WriteJSON(w, http.StatusOK, c)
}

// DELETE /api/comments/{id} — 내 댓글만 지운다.
func (a *Service) HandleDeleteComment(w http.ResponseWriter, r *http.Request) error {
	var voiceID, voiceExt *string
	err := a.DB.QueryRow(r.Context(), `delete from comments where id::text = $1 and user_id = $2 returning voice_id::text, voice_ext`,
		r.PathValue("id"), core.CurrentUser(r).ID).Scan(&voiceID, &voiceExt)
	if err != nil {
		return httpx.NotFound(err, "댓글을 찾지 못했어요")
	}
	if voiceID != nil && voiceExt != nil {
		a.Media.RemoveVoiceFile(*voiceID, *voiceExt)
	}
	return httpx.NoContent(w)
}

func prefixed(prefix, cols string) string {
	var out strings.Builder
	for i, col := range core.SplitList(cols) {
		if i > 0 {
			out.WriteString(", ")
		}
		out.WriteString(prefix + col)
	}
	return out.String()
}
