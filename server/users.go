package main

import (
	"context"
	"errors"
	"fmt"
	"log"
	"net/http"
	"time"

	"github.com/jackc/pgx/v5"
)

type user struct {
	ID       string `json:"id"`
	Nickname string `json:"nickname"`
	// API 기준 경로다(예: /api/users/<id>/avatar?v=...). 이미지가 없으면 null.
	AvatarURL *string `json:"avatarUrl"`
	// #rrggbb. 고르지 않았으면 null이다.
	Color    *string `json:"color"`
	CoupleID *string `json:"-"`
	// 탈퇴를 신청했으면 계정과 기록이 완전히 지워지는 날(한국 시간)이다. 상대 화면도 이 값으로 안내한다.
	LeavingOn *string `json:"leavingOn"`
	// 상대가 탈퇴해서 연결이 풀린 날(YYYY-MM-DD). 없으면 null이다. 새 상대와 이어지면 null로 돌아간다.
	PartnerLeftOn *string `json:"partnerLeftOn"`
	// 생일(YYYY-MM-DD). 등록하지 않았으면 null이다.
	Birthday *string `json:"birthday"`
}

// avatarURLExpr는 이미지가 있을 때만 경로를 만든다. v에 밀리초를 넣어 이미지를 바꿀 때마다 주소가 달라지므로
// handleGetAvatar가 immutable 캐시를 걸 수 있다.
const avatarURLExpr = `case when avatar_updated_at is null then null
	else '/api/users/' || id || '/avatar?v=' || (extract(epoch from avatar_updated_at) * 1000)::bigint end`

const userCols = `id::text, nickname, color, couple_id::text, ` + avatarURLExpr + `, deletion_requested_at, partner_left_on, birthday`

func scanUser(row pgx.Row) (user, error) {
	var (
		u           user
		requestedAt *time.Time
		partnerLeft *time.Time
		birthday    *time.Time
	)
	err := row.Scan(&u.ID, &u.Nickname, &u.Color, &u.CoupleID, &u.AvatarURL, &requestedAt, &partnerLeft, &birthday)
	if requestedAt != nil {
		leavingOn := formatDay(dayOf(requestedAt.Add(accountGraceDays * 24 * time.Hour)))
		u.LeavingOn = &leavingOn
	}
	if partnerLeft != nil {
		leftOn := formatDay(*partnerLeft)
		u.PartnerLeftOn = &leftOn
	}
	if birthday != nil {
		b := formatDay(*birthday)
		u.Birthday = &b
	}
	return u, err
}

func (a *app) getUser(ctx context.Context, id string) (user, error) {
	return scanUser(a.db.QueryRow(ctx, `select `+userCols+` from users where id = $1`, id))
}

func (a *app) partnerOf(ctx context.Context, u user) (user, error) {
	return scanUser(a.db.QueryRow(ctx, `select `+userCols+` from users where couple_id = $1 and id <> $2 limit 1`, u.CoupleID, u.ID))
}

type coupleInfo struct {
	StartedOn string `json:"startedOn"`
}

type passInfo struct {
	Granted int `json:"granted"`
	Used    int `json:"used"`
	Left    int `json:"left"`
}

type meResponse struct {
	User    user        `json:"user"`
	Partner *user       `json:"partner"`
	Couple  *coupleInfo `json:"couple"`
	Passes  *passInfo   `json:"passes"`
	// 내가 아직 답하지 않은 정하자 질문 수
	WaitingQuestions int `json:"waitingQuestions"`
	// 화면이 오늘을 따로 계산하지 않게 서버가 한국 시간 기준 오늘을 알려 준다.
	Today string `json:"today"`
	// 어드민 화면을 열 수 있는 계정인지. 화면은 이 값으로 설정에 어드민 메뉴를 띄운다.
	IsAdmin bool `json:"isAdmin"`
	// 설정에서 끈 알림 종류. pushKinds 가운데 고른다.
	PushMuted []string `json:"pushMuted"`
	// 살금살금 모드. 켜 두면 내가 무엇을 해도 상대에게 푸시가 가지 않는다.
	QuietMode bool `json:"quietMode"`
	// 내 위치와 상대 위치. 등록하지 않았으면 null이다.
	Location        *userLocation `json:"location"`
	PartnerLocation *userLocation `json:"partnerLocation"`
	// 두 사람 모두 위치를 등록했을 때만 있는 둘 사이 거리(km)
	DistanceKm *float64 `json:"distanceKm"`
}

func (a *app) passesOf(ctx context.Context, q interface {
	QueryRow(context.Context, string, ...any) pgx.Row
}, userID string, startedOn day) (passInfo, error) {
	var used, extra int
	if err := q.QueryRow(ctx, `select (select count(*) from entries where user_id = $1 and late),
		(select coalesce(sum(amount), 0) from pass_grants where user_id = $1)`, userID).Scan(&used, &extra); err != nil {
		return passInfo{}, err
	}
	granted := passesGranted(startedOn, dayOf(a.now())) + extra
	return passInfo{Granted: granted, Used: used, Left: max(granted-used, 0)}, nil
}

func (a *app) startedOn(ctx context.Context, coupleID string) (day, error) {
	var t time.Time
	err := a.db.QueryRow(ctx, `select started_on from couples where id = $1`, coupleID).Scan(&t)
	return t, err
}

// GET /api/me
func (a *app) handleMe(w http.ResponseWriter, r *http.Request) {
	ctx := r.Context()
	u := currentUser(r)
	res := meResponse{User: u, Today: formatDay(dayOf(a.now()))}
	if err := a.db.QueryRow(ctx, `select push_muted, quiet_mode from users where id = $1`, u.ID).Scan(&res.PushMuted, &res.QuietMode); err != nil {
		a.internalError(w, r, err)
		return
	}
	res.IsAdmin = a.isAdmin(u)
	locations, err := a.locationsOf(ctx, u)
	if err != nil {
		a.internalError(w, r, err)
		return
	}
	res.Location, res.PartnerLocation, res.DistanceKm = locations.Mine, locations.Partner, locations.DistanceKm
	if u.CoupleID != nil {
		partner, err := a.partnerOf(ctx, u)
		if err != nil && !errors.Is(err, pgx.ErrNoRows) {
			a.internalError(w, r, err)
			return
		}
		if err == nil {
			res.Partner = &partner
		}
		started, err := a.startedOn(ctx, *u.CoupleID)
		if err != nil {
			a.internalError(w, r, err)
			return
		}
		passes, err := a.passesOf(ctx, a.db, u.ID, started)
		if err != nil {
			a.internalError(w, r, err)
			return
		}
		waiting, err := a.waitingQuestions(ctx, u)
		if err != nil {
			a.internalError(w, r, err)
			return
		}
		res.Couple = &coupleInfo{StartedOn: formatDay(started)}
		res.Passes = &passes
		res.WaitingQuestions = waiting
	}
	writeJSON(w, http.StatusOK, res)
}

// PATCH /api/me — 보낸 필드만 바꾼다. color를 빈 문자열로 보내면 기본 색으로 돌아간다.
func (a *app) handleUpdateMe(w http.ResponseWriter, r *http.Request) {
	var body struct {
		Nickname *string `json:"nickname"`
		Color    *string `json:"color"`
	}
	if err := readJSON(r, &body, 1<<10); err != nil {
		writeError(w, http.StatusBadRequest, "요청을 읽지 못했습니다")
		return
	}
	u := currentUser(r)
	nickname := u.Nickname
	if body.Nickname != nil {
		cleaned, err := cleanBody(*body.Nickname, 20)
		if err != nil {
			writeError(w, http.StatusBadRequest, "닉네임은 "+err.Error())
			return
		}
		nickname = cleaned
	}
	color := u.Color
	if body.Color != nil {
		cleaned, err := cleanColor(*body.Color)
		if err != nil {
			writeError(w, http.StatusBadRequest, err.Error())
			return
		}
		color = cleaned
	}
	u, err := scanUser(a.db.QueryRow(r.Context(), `update users set nickname = $2, color = $3 where id = $1 returning `+userCols, u.ID, nickname, color))
	if err != nil {
		a.internalError(w, r, err)
		return
	}
	writeJSON(w, http.StatusOK, u)
}

// 탈퇴를 신청하고 이만큼 지나면 계정과 기록을 완전히 지운다. 그 전에는 다시 로그인해서 되돌릴 수 있다.
const accountGraceDays = 30

// DELETE /api/me — 탈퇴 신청. 바로 지우지 않고 신청한 때만 남기고, 이 기기는 로그아웃시킨다.
// 신청한 계정은 되돌리기 전까지 다른 API를 쓰지 못하고(requireAuth), 푸시도 받지 않는다.
func (a *app) handleDeleteMe(w http.ResponseWriter, r *http.Request) {
	ctx := r.Context()
	u := currentUser(r)
	tx, err := a.db.Begin(ctx)
	if err != nil {
		a.internalError(w, r, err)
		return
	}
	defer tx.Rollback(ctx)
	if err := requestDeletion(ctx, tx, u.ID); err != nil {
		a.internalError(w, r, err)
		return
	}
	if err := tx.Commit(ctx); err != nil {
		a.internalError(w, r, err)
		return
	}
	w.WriteHeader(http.StatusNoContent)
}

// requestDeletion은 탈퇴 신청 시각을 남기고 모든 기기를 로그아웃시킨다. 쓰지 않은 초대 링크도 지운다.
func requestDeletion(ctx context.Context, tx pgx.Tx, userID string) error {
	steps := []string{
		`update users set deletion_requested_at = coalesce(deletion_requested_at, now()) where id::text = $1`,
		`delete from refresh_tokens where user_id::text = $1`,
		`delete from device_tokens where user_id::text = $1`,
		`delete from widget_tokens where user_id::text = $1`,
		`delete from invites where inviter_id::text = $1 and used_at is null`,
	}
	for _, step := range steps {
		if _, err := tx.Exec(ctx, step, userID); err != nil {
			return err
		}
	}
	return nil
}

// POST /api/me/restore — 탈퇴 신청을 되돌린다.
func (a *app) handleRestoreMe(w http.ResponseWriter, r *http.Request) {
	u, err := scanUser(a.db.QueryRow(r.Context(), `update users set deletion_requested_at = null where id = $1 returning `+userCols, currentUser(r).ID))
	if err != nil {
		a.internalError(w, r, err)
		return
	}
	writeJSON(w, http.StatusOK, u)
}

// runAccountPurge는 유예 기간이 지난 탈퇴 신청을 찾아 완전히 지운다. 서버가 꺼질 때까지 돈다.
// 오래된 접속일 기록과 refresh token도 같은 주기로 지운다.
func (a *app) runAccountPurge(ctx context.Context) {
	ticker := time.NewTicker(time.Hour)
	defer ticker.Stop()
	for {
		rows, err := a.db.Query(ctx, `select id::text from users where deletion_requested_at <= now() - make_interval(days => $1)`, accountGraceDays)
		if err == nil {
			var ids []string
			ids, err = pgx.CollectRows(rows, pgx.RowTo[string])
			for _, id := range ids {
				if _, err := a.purgeUser(ctx, id, false); err != nil {
					log.Printf("purge %s: %v", id, err)
				}
			}
		}
		if err != nil {
			log.Printf("purge: %v", err)
		}
		if err := a.pruneActiveDays(ctx); err != nil {
			log.Printf("prune active days: %v", err)
		}
		if err := a.pruneRefreshTokens(ctx); err != nil {
			log.Printf("prune refresh tokens: %v", err)
		}
		select {
		case <-ctx.Done():
			return
		case <-ticker.C:
		}
	}
}

// purgeUser는 탈퇴를 신청한 계정을 지우고, 커플이었으면 두 사람이 함께 쌓은 글, 댓글, 사진, 질문, 일정도 지운다.
// 상대 계정은 남기고 연결만 풀어서 새 사람을 초대할 수 있게 한다.
// immediately면 유예 기간을 기다리지 않는다(어드민의 즉시 삭제). 신청하지 않았거나 아직 지울 때가 아니면 false를 돌려준다.
func (a *app) purgeUser(ctx context.Context, id string, immediately bool) (bool, error) {
	tx, err := a.db.Begin(ctx)
	if err != nil {
		return false, err
	}
	defer tx.Rollback(ctx)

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
	if requestedAt == nil || (!immediately && a.now().Before(requestedAt.Add(accountGraceDays*24*time.Hour))) {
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
	files, err := a.deleteCoupleRecords(ctx, tx, coupleID, owners, partners)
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
	a.removeCoupleFiles(files)
	a.revokeAppleGrants(ctx, appleGrants)
	return true, nil
}

// coupleFiles는 DB 밖에 있어서 커밋한 뒤에 지울 사진과 녹음 파일이다.
type coupleFiles struct {
	photoIDs []string
	voices   []voiceFile
}

// deleteCoupleRecords는 owners가 쓴 글과 거기 달린 사진, 댓글을 지우고 커플을 지운다(질문과 일정, 버킷리스트, 먹도감은 커플과 함께 지워진다).
// left는 계정이 남는 사람으로, 화면이 연결이 끊긴 것을 안내하게 partner_left_on을 적는다.
func (a *app) deleteCoupleRecords(ctx context.Context, tx pgx.Tx, coupleID *string, owners, left []string) (coupleFiles, error) {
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
	// 먹도감은 커플과 함께 지워져서 사진 파일 이름만 먼저 챙긴다.
	foodRows, err := tx.Query(ctx, `select photo_id::text from food_items where couple_id = $1 and photo_id is not null`, coupleID)
	if err != nil {
		return files, err
	}
	foodPhotoIDs, err := pgx.CollectRows(foodRows, pgx.RowTo[string])
	if err != nil {
		return files, err
	}
	files.photoIDs = append(files.photoIDs, foodPhotoIDs...)
	files.voices, err = collectVoiceFiles(tx.Query(ctx, `select c.voice_id::text, c.voice_ext from comments c join entries e on e.id = c.entry_id
		where e.user_id::text = any($1) and c.voice_id is not null`, owners))
	if err != nil {
		return files, err
	}
	steps := []struct {
		sql  string
		args []any
	}{
		{`delete from entries where user_id::text = any($1)`, []any{owners}},
		{`update users set partner_left_on = $2 where id::text = any($1)`, []any{left, dayOf(a.now())}},
		{`delete from couples where id = $1`, []any{coupleID}},
	}
	for _, step := range steps {
		if _, err := tx.Exec(ctx, step.sql, step.args...); err != nil {
			return files, err
		}
	}
	return files, nil
}

func (a *app) removeCoupleFiles(files coupleFiles) {
	for _, photoID := range files.photoIDs {
		a.removePhotoFiles(photoID)
	}
	a.removeVoiceFiles(files.voices)
}

// PUT /api/couple/started-on — 두 사람 중 누구나 사귄 날을 고친다.
// 이미 쓴 기록보다 늦은 날이나, 이미 쓴 이용권보다 받을 이용권이 적어지는 날로는 바꾸지 않는다.
func (a *app) handleUpdateStartedOn(w http.ResponseWriter, r *http.Request) {
	ctx := r.Context()
	u := currentUser(r)
	var body struct {
		StartedOn string `json:"startedOn"`
	}
	if err := readJSON(r, &body, 1<<10); err != nil || body.StartedOn == "" {
		writeError(w, http.StatusBadRequest, "사귄 날을 골라 주세요")
		return
	}
	startedOn, err := parseDay(body.StartedOn)
	if err != nil {
		writeError(w, http.StatusBadRequest, err.Error())
		return
	}
	today := dayOf(a.now())
	if err := checkStartedOn(startedOn, today); err != nil {
		writeError(w, http.StatusBadRequest, err.Error())
		return
	}
	tx, err := a.db.Begin(ctx)
	if err != nil {
		a.internalError(w, r, err)
		return
	}
	defer tx.Rollback(ctx)
	// 글쓰기와 겹치지 않게 커플 행을 잠근다.
	if _, err := tx.Exec(ctx, `select 1 from couples where id = $1 for update`, *u.CoupleID); err != nil {
		a.internalError(w, r, err)
		return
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
		a.internalError(w, r, err)
		return
	}
	if earliest != nil && startedOn.After(*earliest) {
		writeError(w, http.StatusConflict, fmt.Sprintf("%d년 %d월 %d일에 쓴 기록이 있어서 그보다 늦은 날로는 바꿀 수 없어요",
			earliest.Year(), earliest.Month(), earliest.Day()))
		return
	}
	if granted := passesGranted(startedOn, today); maxUsed > granted {
		writeError(w, http.StatusConflict, fmt.Sprintf("이미 이용권을 %d장 써서, 이 날로 바꾸면 받을 이용권(%d장)보다 많아져요", maxUsed, granted))
		return
	}
	if _, err := tx.Exec(ctx, `update couples set started_on = $1 where id = $2`, startedOn, *u.CoupleID); err != nil {
		a.internalError(w, r, err)
		return
	}
	if err := tx.Commit(ctx); err != nil {
		a.internalError(w, r, err)
		return
	}
	w.WriteHeader(http.StatusNoContent)
}

// PUT /api/couple/birthday — 두 사람 중 누구나 둘의 생일을 고친다. birthday를 빈 문자열로 보내면 지운다.
func (a *app) handlePutBirthday(w http.ResponseWriter, r *http.Request) {
	u := currentUser(r)
	var body struct {
		UserID   string `json:"userId"`
		Birthday string `json:"birthday"`
	}
	if err := readJSON(r, &body, 1<<10); err != nil || body.UserID == "" {
		writeError(w, http.StatusBadRequest, "요청을 읽지 못했습니다")
		return
	}
	var birthday *day
	if body.Birthday != "" {
		d, err := parseDay(body.Birthday)
		if err != nil {
			writeError(w, http.StatusBadRequest, err.Error())
			return
		}
		if err := checkBirthday(d, dayOf(a.now())); err != nil {
			writeError(w, http.StatusBadRequest, err.Error())
			return
		}
		birthday = &d
	}
	tag, err := a.db.Exec(r.Context(), `update users set birthday = $1 where id::text = $2 and couple_id = $3`, birthday, body.UserID, *u.CoupleID)
	if err != nil {
		a.internalError(w, r, err)
		return
	}
	if tag.RowsAffected() == 0 {
		writeError(w, http.StatusNotFound, "생일을 바꿀 사람을 찾지 못했습니다")
		return
	}
	w.WriteHeader(http.StatusNoContent)
}
