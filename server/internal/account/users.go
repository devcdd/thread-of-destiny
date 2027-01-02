package account

import (
	"context"
	"errors"
	"fmt"
	"log"
	"net/http"
	"strings"
	"time"

	"github.com/jackc/pgx/v5"

	"thread-of-destiny/server/internal/core"
	"thread-of-destiny/server/internal/geo"
	"thread-of-destiny/server/internal/httpx"
	"thread-of-destiny/server/internal/media"
)

type coupleInfo struct {
	StartedOn string `json:"startedOn"`
	// 초대를 받아 이어진 날. 이 값을 남기기 전에 이어진 커플은 없다.
	LinkedOn string `json:"linkedOn,omitempty"`
	// 이어진 뒤 처음 여는 화면을 아직 보지 않았는지
	JustLinked bool `json:"justLinked"`
	// 내가 끄적끄적을 한 번이라도 남겼는지. 화면은 첫 글을 남긴 다음에 알림 권한을 묻는다.
	HasWritten bool `json:"hasWritten"`
	// 신청해 둔 연결 끊기. 신청하지 않았으면 없다.
	Unlink *unlinkInfo `json:"unlink,omitempty"`
}

type meResponse struct {
	User    core.User      `json:"user"`
	Partner *core.User     `json:"partner"`
	Couple  *coupleInfo    `json:"couple"`
	Passes  *core.PassInfo `json:"passes"`
	// 내가 답할 차례인 소곤소곤 질문 수
	WaitingQuestions int `json:"waitingQuestions"`
	// 소곤소곤 채팅에서 아직 읽지 않은 메시지 수
	UnreadChats int `json:"unreadChats"`
	// 화면이 오늘을 따로 계산하지 않게 서버가 한국 시간 기준 오늘을 알려 준다.
	Today string `json:"today"`
	// 어드민 화면을 열 수 있는 계정인지. 화면은 이 값으로 설정에 어드민 메뉴를 띄운다.
	IsAdmin bool `json:"isAdmin"`
	// 설정에서 끈 알림 종류. pushKinds 가운데 고른다.
	PushMuted []string `json:"pushMuted"`
	// 살금살금 모드. 켜 두면 내가 무엇을 해도 상대에게 푸시가 가지 않는다.
	QuietMode bool `json:"quietMode"`
	// 상대가 일정 알림을 꺼 뒀는지. 함께하는 일정에 알림을 달 때 상대에게는 울리지 않는다고 미리 알린다.
	PartnerReminderMuted bool `json:"partnerReminderMuted"`
	// 밤에는 조용히 받기. 켜 두면 밤에 온 것은 푸시 없이 받은 소식에만 남는다.
	NightQuiet bool `json:"nightQuiet"`
	// 내 위치와 상대 위치. 등록하지 않았으면 null이다.
	Location        *geo.UserLocation `json:"location"`
	PartnerLocation *geo.UserLocation `json:"partnerLocation"`
	// 두 사람 모두 위치를 등록했을 때만 있는 둘 사이 거리(km)
	DistanceKm *float64 `json:"distanceKm"`
}

// GET /api/me
func (a *Service) HandleMe(w http.ResponseWriter, r *http.Request) error {
	ctx := r.Context()
	u := core.CurrentUser(r)
	res := meResponse{User: u, Today: core.FormatDay(core.DayOf(a.Now()))}
	if err := a.DB.QueryRow(ctx, `select push_muted, quiet_mode, night_quiet, exists (
			select 1 from users p where p.couple_id = u.couple_id and p.id <> u.id and $2 = any(p.push_muted)
		) from users u where id = $1`, u.ID, core.PushReminder).Scan(&res.PushMuted, &res.QuietMode, &res.NightQuiet, &res.PartnerReminderMuted); err != nil {
		return err
	}
	res.IsAdmin = a.IsAdmin(u)
	locations, err := a.Geo.LocationsOf(ctx, u)
	if err != nil {
		return err
	}
	res.Location, res.PartnerLocation, res.DistanceKm = locations.Mine, locations.Partner, locations.DistanceKm
	if u.CoupleID != nil {
		partner, err := a.PartnerOf(ctx, u)
		if err != nil && !errors.Is(err, pgx.ErrNoRows) {
			return err
		}
		if err == nil {
			res.Partner = &partner
		}
		couple, started, err := a.coupleInfoOf(ctx, u)
		if err != nil {
			return err
		}
		passes, err := a.PassesOf(ctx, a.DB, u.ID, started)
		if err != nil {
			return err
		}
		waiting, err := a.Decide.WaitingQuestions(ctx, u)
		if err != nil {
			return err
		}
		res.Couple = &couple
		res.Passes = &passes
		res.WaitingQuestions = waiting
		if res.UnreadChats, err = a.Chat.Unread(ctx, u); err != nil {
			return err
		}
	}
	return httpx.WriteJSON(w, http.StatusOK, res)
}

func (a *Service) coupleInfoOf(ctx context.Context, u core.User) (coupleInfo, core.Day, error) {
	var (
		info     coupleInfo
		started  core.Day
		linkedAt *time.Time
		unlinkAt *time.Time
		unlinkBy string
	)
	err := a.DB.QueryRow(ctx, `select c.started_on, c.linked_at,
			c.linked_at is not null and (u.link_seen_at is null or u.link_seen_at < c.linked_at),
			exists (select 1 from entries where user_id = u.id),
			c.unlink_requested_at, coalesce(c.unlink_requested_by::text, '')
		from users u join couples c on c.id = u.couple_id where u.id = $1`, u.ID).Scan(&started, &linkedAt, &info.JustLinked, &info.HasWritten, &unlinkAt, &unlinkBy)
	if err != nil {
		return info, started, err
	}
	if unlinkAt != nil {
		info.Unlink = &unlinkInfo{On: core.FormatDay(unlinkDayOf(*unlinkAt)), Mine: unlinkBy == u.ID}
	}
	info.StartedOn = core.FormatDay(started)
	if linkedAt != nil {
		info.LinkedOn = core.FormatDay(core.DayOf(*linkedAt))
	}
	return info, started, nil
}

// POST /api/couple/link/seen — 이어진 뒤 처음 여는 화면을 봤다고 남긴다. 앱을 다시 열거나 다른 기기로 들어와도 또 뜨지 않는다.
func (a *Service) HandleSeeLink(w http.ResponseWriter, r *http.Request) error {
	if _, err := a.DB.Exec(r.Context(), `update users set link_seen_at = $2 where id = $1`, core.CurrentUser(r).ID, a.Now()); err != nil {
		return err
	}
	return httpx.NoContent(w)
}

// PATCH /api/me — 보낸 필드만 바꾼다. color를 빈 문자열로 보내면 기본 색으로 돌아간다.
func (a *Service) HandleUpdateMe(w http.ResponseWriter, r *http.Request) error {
	var body struct {
		Nickname *string `json:"nickname"`
		Color    *string `json:"color"`
	}
	if err := httpx.ReadJSON(r, &body, 1<<10); err != nil {
		return err
	}
	u := core.CurrentUser(r)
	nickname := u.Nickname
	if body.Nickname != nil {
		if strings.TrimSpace(*body.Nickname) == "" {
			return httpx.Error(http.StatusBadRequest, "닉네임을 적어 주세요")
		}
		cleaned, err := core.CleanBody(*body.Nickname, 20)
		if err != nil {
			return httpx.Error(http.StatusBadRequest, "닉네임은 "+err.Error())
		}
		nickname = cleaned
	}
	color := u.Color
	if body.Color != nil {
		cleaned, err := core.CleanColor(*body.Color)
		if err != nil {
			return httpx.BadRequest(err)
		}
		color = cleaned
	}
	u, err := core.ScanUser(a.DB.QueryRow(r.Context(), `update users set nickname = $2, color = $3 where id = $1 returning `+core.UserCols, u.ID, nickname, color))
	if err != nil {
		return err
	}
	return httpx.WriteJSON(w, http.StatusOK, u)
}

// DELETE /api/me — 탈퇴 신청. 바로 지우지 않고 신청한 때만 남기고, 이 기기는 로그아웃시킨다.
// 신청한 계정은 되돌리기 전까지 다른 API를 쓰지 못하고(RequireAuth), 푸시도 받지 않는다.
func (a *Service) HandleDeleteMe(w http.ResponseWriter, r *http.Request) error {
	ctx := r.Context()
	u := core.CurrentUser(r)
	tx, err := a.DB.Begin(ctx)
	if err != nil {
		return err
	}
	defer tx.Rollback(ctx)
	if err := RequestDeletion(ctx, tx, u.ID); err != nil {
		return err
	}
	if err := tx.Commit(ctx); err != nil {
		return err
	}
	a.AnnounceLeaving(u.ID)
	return httpx.NoContent(w)
}

// RequestDeletion은 탈퇴 신청 시각을 남기고 모든 기기를 로그아웃시킨다. 쓰지 않은 초대 링크도 지운다.
func RequestDeletion(ctx context.Context, tx pgx.Tx, userID string) error {
	if _, err := tx.Exec(ctx, `update users set deletion_requested_at = coalesce(deletion_requested_at, now()) where id::text = $1`, userID); err != nil {
		return err
	}
	if err := core.SignOutEverywhere(ctx, tx, userID); err != nil {
		return err
	}
	_, err := tx.Exec(ctx, `delete from invites where inviter_id::text = $1 and used_at is null`, userID)
	return err
}

// POST /api/me/restore — 탈퇴 신청을 되돌린다.
func (a *Service) HandleRestoreMe(w http.ResponseWriter, r *http.Request) error {
	before := core.CurrentUser(r)
	u, err := core.ScanUser(a.DB.QueryRow(r.Context(), `update users set deletion_requested_at = null where id = $1 returning `+core.UserCols, before.ID))
	if err != nil {
		return err
	}
	if before.LeavingOn != nil {
		a.AnnounceReturn(u.ID)
	}
	return httpx.WriteJSON(w, http.StatusOK, u)
}

// PurgeLeftAccounts는 유예 기간이 지난 탈퇴 신청을 찾아 완전히 지운다.
func (a *Service) PurgeLeftAccounts(ctx context.Context) error {
	rows, err := a.DB.Query(ctx, `select id::text from users where deletion_requested_at <= now() - make_interval(days => $1)`, core.AccountGraceDays)
	if err != nil {
		return err
	}
	ids, err := pgx.CollectRows(rows, pgx.RowTo[string])
	for _, id := range ids {
		if _, err := a.PurgeUser(ctx, id, false); err != nil {
			log.Printf("purge %s: %v", id, err)
		}
	}
	return err
}

// PurgeUser는 탈퇴를 신청한 계정을 지우고, 커플이었으면 두 사람이 함께 쌓은 글, 댓글, 사진, 질문, 일정도 지운다.
// 상대 계정은 남기고 연결만 풀어서 새 사람을 초대할 수 있게 한다.
// immediately면 유예 기간을 기다리지 않는다(어드민의 즉시 삭제). 신청하지 않았거나 아직 지울 때가 아니면 false를 돌려준다.
func (a *Service) PurgeUser(ctx context.Context, id string, immediately bool) (bool, error) {
	tx, err := a.DB.Begin(ctx)
	if err != nil {
		return false, err
	}
	defer tx.Rollback(ctx)

	// 만나기에서 쓰는 요청은 두 사람을 id 순서로 잠근다. 탈퇴하는 사람부터 잠그면 서로 기다리다 한쪽이 실패한다.
	if _, err := tx.Exec(ctx, `select 1 from users where id::text = $1 or couple_id = (select couple_id from users where id::text = $1) order by id for update`, id); err != nil {
		return false, err
	}
	// 대상을 고른 뒤 지우기 전에 되돌렸을 수 있어서, 행을 잠그고 아직 지울 때인지 다시 본다.
	var (
		coupleID    *string
		requestedAt *time.Time
	)
	err = tx.QueryRow(ctx, `select couple_id::text, deletion_requested_at from users where id::text = $1 for update`, id).Scan(&coupleID, &requestedAt)
	if errors.Is(err, pgx.ErrNoRows) {
		return false, nil
	}
	if err != nil {
		return false, err
	}
	if requestedAt == nil || (!immediately && a.Now().Before(requestedAt.Add(core.AccountGraceDays*24*time.Hour))) {
		return false, nil
	}

	owners := []string{id}
	var partners []string
	if coupleID != nil {
		rows, err := tx.Query(ctx, `select id::text from users where couple_id = $1 and id::text <> $2 for update`, *coupleID, id)
		if err != nil {
			return false, err
		}
		if partners, err = pgx.CollectRows(rows, pgx.RowTo[string]); err != nil {
			return false, err
		}
		owners = append(owners, partners...)
	}
	files, err := a.DeleteCoupleRecords(ctx, tx, coupleID, owners, partners)
	if err != nil {
		return false, err
	}
	// identities는 users와 함께 지워지므로 철회할 애플 토큰을 먼저 읽어 둔다.
	rows, err := tx.Query(ctx, `select apple_client_id, apple_refresh_token from identities
		where user_id::text = $1 and provider = 'apple' and apple_refresh_token is not null and apple_client_id is not null`, id)
	if err != nil {
		return false, err
	}
	appleGrants, err := pgx.CollectRows(rows, func(row pgx.CollectableRow) (appleGrant, error) {
		var g appleGrant
		return g, row.Scan(&g.clientID, &g.refreshToken)
	})
	if err != nil {
		return false, err
	}
	via := "expired"
	if immediately {
		via = "admin"
	}
	if _, err := tx.Exec(ctx, `delete from users where id::text = $1`, id); err != nil {
		return false, err
	}
	if _, err := tx.Exec(ctx, `insert into account_deletions (requested_at, via) values ($1, $2)`, requestedAt, via); err != nil {
		return false, err
	}
	if err := tx.Commit(ctx); err != nil {
		return false, err
	}
	a.RemoveCoupleFiles(files)
	if coupleID != nil {
		a.Changes.Bump(*coupleID, "", a.Now(), core.AreaMe)
	}
	a.revokeAppleGrants(ctx, appleGrants)
	return true, nil
}

// coupleFiles는 DB 밖에 있어서 커밋한 뒤에 지울 사진과 녹음 파일이다.
type coupleFiles struct {
	photoIDs []string
	voices   []media.VoiceFile
}

// DeleteCoupleRecords는 owners가 쓴 글과 거기 달린 사진, 댓글, 오늘의 질문 답을 지우고 커플을 지운다(질문과 일정, 버킷리스트, 먹도감, 네컷 보관함, 채팅은 커플과 함께 지워진다).
// 상대가 탈퇴했든 둘이 연결을 끊었든 운영자가 끊었든 owners의 연인 키우기도 처음 상태로 되돌린다.
// left는 계정이 남는 사람으로, 화면이 연결이 끊긴 것을 안내하게 partner_left_on을 적는다.
func (a *Service) DeleteCoupleRecords(ctx context.Context, tx pgx.Tx, coupleID *string, owners, left []string) (coupleFiles, error) {
	var files coupleFiles
	// 글을 먼저 잠가서 그 사이 상대가 사진을 더하지 못하게 한다.
	if _, err := tx.Exec(ctx, `select id from entries where user_id::text = any($1) for update`, owners); err != nil {
		return files, err
	}
	rows, err := tx.Query(ctx, `delete from entry_photos p using entries e where p.entry_id = e.id and e.user_id::text = any($1) returning p.id::text`, owners)
	if err != nil {
		return files, err
	}
	if files.photoIDs, err = pgx.CollectRows(rows, pgx.RowTo[string]); err != nil {
		return files, err
	}
	// 먹도감과 놀도감, 버킷리스트, 네컷 보관함, 만나기의 사진첩, 채팅은 커플과 함께 지워져서 사진 파일 이름만 먼저 챙긴다.
	foodRows, err := tx.Query(ctx, `select p.id::text from food_photos p join food_items f on f.id = p.food_id where f.couple_id = $1
		union all select photo_id::text from play_items where couple_id = $1 and photo_id is not null
		union all select photo_id::text from bucket_items where couple_id = $1 and photo_id is not null
		union all select id::text from booth_sheets where couple_id = $1
		union all select id::text from booth_photos where couple_id = $1
		union all select photo_id::text from meet_photos where couple_id = $1
		union all select photo_id::text from chat_messages where couple_id = $1 and photo_id is not null`, coupleID)
	if err != nil {
		return files, err
	}
	foodPhotoIDs, err := pgx.CollectRows(foodRows, pgx.RowTo[string])
	if err != nil {
		return files, err
	}
	files.photoIDs = append(files.photoIDs, foodPhotoIDs...)
	files.voices, err = media.CollectVoiceFiles(tx.Query(ctx, `select c.voice_id::text, c.voice_ext from comments c join entries e on e.id = c.entry_id
		where e.user_id::text = any($1) and c.voice_id is not null
		union all select c.voice_id::text, c.voice_ext from food_comments c join food_items f on f.id = c.food_id where f.couple_id = $2 and c.voice_id is not null
		union all select voice_id::text, voice_ext from chat_messages where couple_id = $2 and voice_id is not null`, owners, coupleID))
	if err != nil {
		return files, err
	}
	// 임시저장한 글과 사진도 지금 상대에게 쓰던 것이라, 남기면 새 상대에게 쓰는 자리에 채워진다.
	draftRows, err := tx.Query(ctx, `delete from draft_photos where user_id::text = any($1) returning id::text`, owners)
	if err != nil {
		return files, err
	}
	draftPhotoIDs, err := pgx.CollectRows(draftRows, pgx.RowTo[string])
	if err != nil {
		return files, err
	}
	files.photoIDs = append(files.photoIDs, draftPhotoIDs...)
	if err := resetPets(ctx, tx, owners); err != nil {
		return files, err
	}
	steps := []struct {
		sql  string
		args []any
	}{
		{`delete from entries where user_id::text = any($1)`, []any{owners}},
		{`delete from entry_drafts where user_id::text = any($1)`, []any{owners}},
		{`delete from daily_answers where user_id::text = any($1)`, []any{owners}},
		// 마지막으로 찌른 것은 사람에 붙어 있어서, 남기면 새 상대가 자기를 찌른 것으로 본다.
		{`delete from pokes where from_user_id::text = any($1)`, []any{owners}},
		// 종 목록에는 지워지는 글과 질문이 옮겨 적혀 있다. 예전 상대가 보낸 것은 화면에 안 보일 뿐 그대로 남아서, 운영자가 준 것만 두고 같이 지운다.
		{`delete from inbox_items where user_id::text = any($1) and kind <> $2`, []any{owners, core.PushGrant}},
		// 이어지기 전에 만들어 둔 링크가 남아 있으면 초대 화면이 예전 상대와 사귄 날을 채운다.
		{`delete from invites where inviter_id::text = any($1) and used_at is null`, []any{owners}},
		// 새 상대와 이어지면 이용권을 처음부터 다시 세어서, 지운 글에서 돌아온 이용권도 남지 않는다.
		{`update users set returned_passes = 0 where id::text = any($1)`, []any{owners}},
		{`update users set partner_left_on = $2 where id::text = any($1)`, []any{left, core.DayOf(a.Now())}},
		{`delete from couples where id = $1`, []any{coupleID}},
	}
	for _, step := range steps {
		if _, err := tx.Exec(ctx, step.sql, step.args...); err != nil {
			return files, err
		}
	}
	return files, nil
}

func (a *Service) RemoveCoupleFiles(files coupleFiles) {
	for _, photoID := range files.photoIDs {
		a.Media.RemovePhotoFiles(photoID)
	}
	a.Media.RemoveVoiceFiles(files.voices)
}

// PUT /api/couple/started-on — 두 사람 중 누구나 사귄 날을 고친다.
// 이미 쓴 기록보다 늦은 날이나, 이미 쓴 이용권보다 받을 이용권이 적어지는 날로는 바꾸지 않는다.
func (a *Service) HandleUpdateStartedOn(w http.ResponseWriter, r *http.Request) error {
	ctx := r.Context()
	u := core.CurrentUser(r)
	var body struct {
		StartedOn string `json:"startedOn"`
	}
	if err := httpx.ReadJSON(r, &body, 1<<10); err != nil || body.StartedOn == "" {
		return httpx.Error(http.StatusBadRequest, "사귄 날을 골라 주세요")
	}
	startedOn, err := core.ParseDay(body.StartedOn)
	if err != nil {
		return httpx.BadRequest(err)
	}
	today := core.DayOf(a.Now())
	if err := core.CheckStartedOn(startedOn, today); err != nil {
		return httpx.BadRequest(err)
	}
	tx, err := a.DB.Begin(ctx)
	if err != nil {
		return err
	}
	defer tx.Rollback(ctx)
	// 글쓰기와 겹치지 않게 커플 행을 잠근다.
	var before core.Day
	if err := tx.QueryRow(ctx, `select started_on from couples where id = $1 for update`, *u.CoupleID).Scan(&before); err != nil {
		return err
	}
	var (
		earliest *time.Time
		maxUsed  int
	)
	// 관리자가 더 준 이용권은 사귄 날과 상관없어서, 쓴 수에서 먼저 빼고 달마다 받는 수와 견준다.
	if err := tx.QueryRow(ctx, `
		select min(e.day), coalesce(max(greatest(coalesce(used.n, 0) - coalesce(extra.n, 0), 0)), 0)
		from users m
		left join entries e on e.user_id = m.id
		left join (select user_id, count(*) n from entries where late group by user_id) used on used.user_id = m.id
		left join (select user_id, sum(amount) n from pass_grants group by user_id) extra on extra.user_id = m.id
		where m.couple_id = $1`, *u.CoupleID).Scan(&earliest, &maxUsed); err != nil {
		return err
	}
	if earliest != nil && startedOn.After(*earliest) {
		return httpx.Error(http.StatusConflict, fmt.Sprintf("%d년 %d월 %d일에 쓴 기록이 있어서 그보다 늦은 날로는 바꿀 수 없어요",
			earliest.Year(), earliest.Month(), earliest.Day()))
	}
	if granted := core.PassesGranted(startedOn, today); maxUsed > granted {
		return httpx.Error(http.StatusConflict, fmt.Sprintf("이미 이용권을 %d장 써서, 이 날로 바꾸면 받을 이용권(%d장)보다 많아져요", maxUsed, granted))
	}
	if _, err := tx.Exec(ctx, `update couples set started_on = $1 where id = $2`, startedOn, *u.CoupleID); err != nil {
		return err
	}
	if err := tx.Commit(ctx); err != nil {
		return err
	}
	edit := dateEdit{from: u, before: &before, after: &startedOn, quiet: a.IsQuiet(ctx, u)}
	a.dateEdits.Add(edit.key(), edit, a.Now(), a.sendDateEdits)
	return httpx.NoContent(w)
}

// PUT /api/couple/birthday — 두 사람 중 누구나 둘의 생일을 고친다. birthday를 빈 문자열로 보내면 지운다.
func (a *Service) HandlePutBirthday(w http.ResponseWriter, r *http.Request) error {
	u := core.CurrentUser(r)
	var body struct {
		UserID   string `json:"userId"`
		Birthday string `json:"birthday"`
	}
	if err := httpx.ReadJSON(r, &body, 1<<10); err != nil || body.UserID == "" {
		return httpx.Error(http.StatusBadRequest, "요청을 읽지 못했어요")
	}
	var birthday *core.Day
	if body.Birthday != "" {
		d, err := core.ParseDay(body.Birthday)
		if err != nil {
			return httpx.BadRequest(err)
		}
		if err := core.CheckBirthday(d, core.DayOf(a.Now())); err != nil {
			return httpx.BadRequest(err)
		}
		birthday = &d
	}
	var before *core.Day
	if err := a.DB.QueryRow(r.Context(), `with old as (select id, birthday from users where id::text = $2 and couple_id = $3 for update)
		update users u set birthday = $1 from old where u.id = old.id returning old.birthday`, birthday, body.UserID, *u.CoupleID).Scan(&before); err != nil {
		return httpx.NotFound(err, "생일을 바꿀 사람을 찾지 못했어요")
	}
	edit := dateEdit{from: u, birthdayOf: body.UserID, before: before, after: birthday, quiet: a.IsQuiet(r.Context(), u)}
	a.dateEdits.Add(edit.key(), edit, a.Now(), a.sendDateEdits)
	return httpx.NoContent(w)
}
