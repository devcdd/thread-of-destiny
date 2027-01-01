package admin

import (
	"errors"
	"fmt"
	"io/fs"
	"net/http"
	"path/filepath"
	"syscall"
	"time"

	"github.com/jackc/pgx/v5"

	"thread-of-destiny/server/internal/account"
	"thread-of-destiny/server/internal/core"
	"thread-of-destiny/server/internal/gifts"
	"thread-of-destiny/server/internal/httpx"
)

// 마지막 접속. 로그인한 때와 토큰을 새로 받은 때 중 늦은 쪽이다. 앱을 열면 토큰을 새로 받아서 접속으로 볼 수 있다.
const lastActiveExpr = `greatest(u.last_sign_in_at, (select max(created_at) from refresh_tokens rt where rt.user_id = u.id))`

type adminSummary struct {
	Users          int `json:"users"`
	Couples        int `json:"couples"`
	SignedUpWeek   int `json:"signedUpWeek"`
	ActiveWeek     int `json:"activeWeek"`
	ActiveToday    int `json:"activeToday"`
	Leaving        int `json:"leaving"`
	WaitingPartner int `json:"waitingPartner"`
	DeletedMonth   int `json:"deletedMonth"`
}

// GET /api/admin/summary
func (a *Service) HandleAdminSummary(w http.ResponseWriter, r *http.Request) error {
	var s adminSummary
	err := a.DB.QueryRow(r.Context(), `
		select count(*),
			(select count(*) from (select couple_id from users where couple_id is not null group by couple_id having count(*) = 2) c),
			count(*) filter (where u.created_at > now() - interval '7 days'),
			count(*) filter (where `+lastActiveExpr+` > now() - interval '7 days'),
			count(*) filter (where `+lastActiveExpr+` > now() - interval '1 day'),
			count(*) filter (where u.deletion_requested_at is not null),
			count(*) filter (where u.couple_id is null and u.nickname <> ''),
			(select count(*) from account_deletions where deleted_at > now() - interval '30 days')
		from users u`).Scan(&s.Users, &s.Couples, &s.SignedUpWeek, &s.ActiveWeek, &s.ActiveToday, &s.Leaving, &s.WaitingPartner, &s.DeletedMonth)
	if err != nil {
		return err
	}
	return httpx.WriteJSON(w, http.StatusOK, s)
}

type adminActivity struct {
	Entries   int `json:"entries"`
	Photos    int `json:"photos"`
	Comments  int `json:"comments"`
	Questions int `json:"questions"`
	Schedules int `json:"schedules"`
}

type adminUser struct {
	ID       string  `json:"id"`
	Nickname string  `json:"nickname"`
	Email    *string `json:"email"`
	// apple, kakao, email, dev 가운데 이 계정으로 들어올 수 있는 방법
	Providers  []string   `json:"providers"`
	CreatedAt  time.Time  `json:"createdAt"`
	LastActive *time.Time `json:"lastActive"`
	CoupleID   *string    `json:"coupleId"`
	StartedOn  *string    `json:"startedOn"`
	Partner    *string    `json:"partner"`
	// 탈퇴를 신청한 때와 계정이 지워질 날(한국 날짜). 신청하지 않았으면 둘 다 null이다.
	LeavingRequestedAt *time.Time `json:"leavingRequestedAt"`
	LeavingOn          *string    `json:"leavingOn"`
	// 상대와 연결되지 않았으면 null이다.
	Passes *core.PassInfo `json:"passes"`
	// 관리자가 더 준(음수면 거둔) 이용권의 합
	ExtraPasses int `json:"extraPasses"`
	// 지금 남은 실타래
	Points int `json:"points"`
	// 등급과 그 등급으로 바꾼 때. 일반 등급이면 바꾼 때는 null이다.
	PremiumLevel core.PremiumLevel `json:"premiumLevel"`
	PremiumSince *time.Time        `json:"premiumSince"`
	Activity     adminActivity     `json:"activity"`
}

// GET /api/admin/users — 최근 가입한 순서로 모두 돌려준다. 사용자가 적어서 검색과 정렬은 화면이 한다.
func (a *Service) HandleAdminUsers(w http.ResponseWriter, r *http.Request) error {
	ctx := r.Context()
	rows, err := a.DB.Query(ctx, `
		select u.id::text, u.nickname,
			-- 이메일 로그인 계정은 users.email이 비어 있을 수 있어서 로그인 이메일로 채운다.
			coalesce(u.email, (select e.email from email_accounts e where e.user_id = u.id)),
			array_remove(array[
				case when exists (select 1 from identities i where i.user_id = u.id and i.provider = 'apple') then 'apple' end,
				case when exists (select 1 from identities i where i.user_id = u.id and i.provider = 'kakao') then 'kakao' end,
				case when exists (select 1 from email_accounts e where e.user_id = u.id) then 'email' end,
				case when u.dev_key is not null then 'dev' end
			], null),
			u.created_at, `+lastActiveExpr+`,
			u.couple_id::text, c.started_on, p.nickname, u.deletion_requested_at,
			(select count(*) from entries e where e.user_id = u.id and e.late),
			(select coalesce(sum(amount), 0) from pass_grants g where g.user_id = u.id),
			(select count(*) from entries e where e.user_id = u.id),
			(select count(*) from entry_photos ep join entries e on e.id = ep.entry_id where e.user_id = u.id),
			(select count(*) from comments cm where cm.user_id = u.id),
			(select count(*) from questions q where q.author_id = u.id),
			(select count(*) from schedules s where coalesce(s.registered_by, s.author_id) = u.id),
			`+core.PointsExpr("u.id")+`,
			u.premium_level, u.premium_since
		from users u
		left join couples c on c.id = u.couple_id
		left join users p on p.couple_id = u.couple_id and p.id <> u.id
		order by u.created_at desc`)
	if err != nil {
		return err
	}
	defer rows.Close()
	today := core.DayOf(a.Now())
	users := []adminUser{}
	for rows.Next() {
		var (
			u           adminUser
			startedOn   *time.Time
			requestedAt *time.Time
			used        int
		)
		if err := rows.Scan(&u.ID, &u.Nickname, &u.Email, &u.Providers, &u.CreatedAt, &u.LastActive,
			&u.CoupleID, &startedOn, &u.Partner, &requestedAt, &used, &u.ExtraPasses,
			&u.Activity.Entries, &u.Activity.Photos, &u.Activity.Comments, &u.Activity.Questions, &u.Activity.Schedules, &u.Points, &u.PremiumLevel, &u.PremiumSince); err != nil {
			return err
		}
		if startedOn != nil {
			started := core.FormatDay(*startedOn)
			u.StartedOn = &started
			u.Passes = new(core.PassInfoOf(*startedOn, today, used, u.ExtraPasses))
		}
		if requestedAt != nil {
			u.LeavingRequestedAt = requestedAt
			u.LeavingOn = new(core.LeavingOn(*requestedAt))
		}
		users = append(users, u)
	}
	if err := rows.Err(); err != nil {
		return err
	}
	return httpx.WriteJSON(w, http.StatusOK, users)
}

type adminPassGrant struct {
	ID        string    `json:"id"`
	Nickname  string    `json:"nickname"`
	Amount    int       `json:"amount"`
	Reason    string    `json:"reason"`
	GrantedBy *string   `json:"grantedBy"`
	CreatedAt time.Time `json:"createdAt"`
}

// GET /api/admin/pass-grants — 최근 이용권 부여 내역 100건
func (a *Service) HandleAdminPassGrants(w http.ResponseWriter, r *http.Request) error {
	rows, err := a.DB.Query(r.Context(), `
		select g.id::text, u.nickname, g.amount, g.reason, b.nickname, g.created_at
		from pass_grants g
		join users u on u.id = g.user_id
		left join users b on b.id = g.granted_by
		order by g.created_at desc
		limit 100`)
	if err != nil {
		return err
	}
	defer rows.Close()
	grants := []adminPassGrant{}
	for rows.Next() {
		var g adminPassGrant
		if err := rows.Scan(&g.ID, &g.Nickname, &g.Amount, &g.Reason, &g.GrantedBy, &g.CreatedAt); err != nil {
			return err
		}
		grants = append(grants, g)
	}
	if err := rows.Err(); err != nil {
		return err
	}
	return httpx.WriteJSON(w, http.StatusOK, grants)
}

// 한 번에 주거나 거둘 수 있는 이용권 수. 잘못 눌러 수천 장이 쌓이는 것을 막는다.
const maxPassGrant = 100

func checkPassGrant(amount int, reason string) (string, error) {
	if amount == 0 || amount > maxPassGrant || amount < -maxPassGrant {
		return "", fmt.Errorf("이용권은 한 번에 -%d장부터 %d장까지, 0장이 아니게 주세요", maxPassGrant, maxPassGrant)
	}
	cleaned, err := core.CleanBody(reason, gifts.MaxGrantReasonRunes)
	if err != nil {
		return "", errors.New("사유는 " + err.Error())
	}
	return cleaned, nil
}

// POST /api/admin/couples/{id}/passes — 커플의 두 사람에게 각각 amount장을 준다. 음수면 거둔다.
func (a *Service) HandleAdminGrantPasses(w http.ResponseWriter, r *http.Request) error {
	var body struct {
		Amount int    `json:"amount"`
		Reason string `json:"reason"`
	}
	if err := httpx.ReadJSON(r, &body, 1<<10); err != nil {
		return err
	}
	reason, err := checkPassGrant(body.Amount, body.Reason)
	if err != nil {
		return httpx.BadRequest(err)
	}
	rows, err := a.DB.Query(r.Context(), `
		insert into pass_grants (user_id, amount, reason, granted_by)
		select id, $2, $3, $4 from users where couple_id::text = $1
		returning user_id::text`, r.PathValue("id"), body.Amount, reason, core.CurrentUser(r).ID)
	if err != nil {
		return err
	}
	userIDs, err := pgx.CollectRows(rows, pgx.RowTo[string])
	if err != nil {
		return err
	}
	if len(userIDs) == 0 {
		return httpx.Error(http.StatusNotFound, "커플을 찾지 못했습니다")
	}
	a.LogAdminAction(r, "passes", r.PathValue("id"), fmt.Sprintf("%+d장 · %s", body.Amount, reason))
	a.Changes.Bump(r.PathValue("id"), "", a.Now(), core.AreaMe)
	if body.Amount > 0 {
		a.NotifyFromOperator(userIDs, core.PushNote{Kind: core.PushGrant, Title: reason, Body: passGrantMessage(body.Amount), Path: "/gifts", Thread: "grant"})
	}
	return httpx.WriteJSON(w, http.StatusOK, map[string]int{"granted": len(userIDs)})
}

func passGrantMessage(count int) string {
	return fmt.Sprintf("운명의 실 운영자가 지난 날짜 쓰기 이용권 %d장을 지급했어요!", count)
}

// 추이 그래프가 보여 줄 날 수
const adminTrendDays = 30

type adminTrendDay struct {
	Day     string `json:"day"`
	SignUps int    `json:"signUps"`
	Active  int    `json:"active"`
	Deleted int    `json:"deleted"`
}

// GET /api/admin/trends — 최근 30일의 날마다 가입, 접속, 계정 삭제 수. 가입 수는 지금 남아 있는 계정만 센다.
func (a *Service) HandleAdminTrends(w http.ResponseWriter, r *http.Request) error {
	today := core.DayOf(a.Now())
	rows, err := a.DB.Query(r.Context(), `
		select d::date,
			(select count(*) from users u where (u.created_at at time zone 'Asia/Seoul')::date = d::date),
			(select count(*) from user_active_days x where x.day = d::date),
			(select count(*) from account_deletions x where (x.deleted_at at time zone 'Asia/Seoul')::date = d::date)
		from generate_series($1::date, $2::date, interval '1 day') d
		order by d`, today.AddDate(0, 0, -(adminTrendDays-1)), today)
	if err != nil {
		return err
	}
	days, err := pgx.CollectRows(rows, func(row pgx.CollectableRow) (adminTrendDay, error) {
		var (
			t adminTrendDay
			d time.Time
		)
		err := row.Scan(&d, &t.SignUps, &t.Active, &t.Deleted)
		t.Day = core.FormatDay(d)
		return t, err
	})
	if err != nil {
		return err
	}
	return httpx.WriteJSON(w, http.StatusOK, days)
}

type adminStatus struct {
	DBBytes    int64             `json:"dbBytes"`
	PhotoBytes int64             `json:"photoBytes"`
	VoiceBytes int64             `json:"voiceBytes"`
	DiskFree   uint64            `json:"diskFree"`
	DiskTotal  uint64            `json:"diskTotal"`
	Push       core.PushSnapshot `json:"push"`
	// 이 요청을 보낸 화면 말고 지금 화면을 보고 있는 사람들. 화면은 보는 동안에만 변경 스트림을 열어 둔다(changes.go).
	Live      core.StreamSnapshot `json:"live"`
	StartedAt time.Time           `json:"startedAt"`
}

// GET /api/admin/status — 저장 용량, 지금 접속한 화면 수, 서버를 켠 뒤의 알림 전송 결과
func (a *Service) HandleAdminStatus(w http.ResponseWriter, r *http.Request) error {
	s := adminStatus{Push: a.PushStats.Snapshot(), Live: a.Changes.Streams(core.ClientIDOf(r)), StartedAt: a.StartedAt}
	if err := a.DB.QueryRow(r.Context(), `select pg_database_size(current_database())`).Scan(&s.DBBytes); err != nil {
		return err
	}
	total, err := dirBytes(a.Cfg.PhotoDir)
	if err != nil {
		return err
	}
	if s.VoiceBytes, err = dirBytes(a.Media.VoiceDir()); err != nil {
		return err
	}
	s.PhotoBytes = total - s.VoiceBytes
	var st syscall.Statfs_t
	if err := syscall.Statfs(a.Cfg.PhotoDir, &st); err != nil {
		return err
	}
	s.DiskFree = st.Bavail * uint64(st.Bsize)
	s.DiskTotal = st.Blocks * uint64(st.Bsize)
	return httpx.WriteJSON(w, http.StatusOK, s)
}

func dirBytes(root string) (int64, error) {
	var total int64
	err := filepath.WalkDir(root, func(_ string, d fs.DirEntry, err error) error {
		if err != nil || d.IsDir() {
			return err
		}
		info, err := d.Info()
		if err != nil {
			return err
		}
		total += info.Size()
		return nil
	})
	return total, err
}

type adminAction struct {
	ID        string    `json:"id"`
	Action    string    `json:"action"`
	Admin     *string   `json:"admin"`
	TargetID  string    `json:"targetId"`
	Target    *string   `json:"target"`
	Detail    string    `json:"detail"`
	CreatedAt time.Time `json:"createdAt"`
}

// GET /api/admin/actions — 최근 어드민 작업 100건. 대상이 지워졌으면 target은 null이다.
func (a *Service) HandleAdminActions(w http.ResponseWriter, r *http.Request) error {
	rows, err := a.DB.Query(r.Context(), `
		select x.id::text, x.action, adm.nickname, x.target_id, t.nickname, x.detail, x.created_at
		from admin_actions x
		left join users adm on adm.id = x.admin_id
		left join users t on t.id::text = x.target_id
		order by x.created_at desc
		limit 100`)
	if err != nil {
		return err
	}
	actions, err := pgx.CollectRows(rows, func(row pgx.CollectableRow) (adminAction, error) {
		var x adminAction
		return x, row.Scan(&x.ID, &x.Action, &x.Admin, &x.TargetID, &x.Target, &x.Detail, &x.CreatedAt)
	})
	if err != nil {
		return err
	}
	if actions == nil {
		actions = []adminAction{}
	}
	return httpx.WriteJSON(w, http.StatusOK, actions)
}

// POST /api/admin/users/{id}/restore — 탈퇴 신청을 되돌린다. 신청할 때 로그아웃됐으니 다시 로그인해야 한다.
func (a *Service) HandleAdminRestore(w http.ResponseWriter, r *http.Request) error {
	id := r.PathValue("id")
	tag, err := a.DB.Exec(r.Context(), `update users set deletion_requested_at = null where id::text = $1 and deletion_requested_at is not null`, id)
	if err != nil {
		return err
	}
	if tag.RowsAffected() == 0 {
		return httpx.Error(http.StatusConflict, "탈퇴를 신청한 계정이 아닙니다")
	}
	a.LogAdminAction(r, "restore", id, "")
	a.Account.AnnounceReturn(id)
	return httpx.NoContent(w)
}

// POST /api/admin/users/{id}/withdraw — 본인이 탈퇴를 신청한 것과 똑같이 처리한다. 유예 기간 동안은 되돌릴 수 있다.
func (a *Service) HandleAdminWithdraw(w http.ResponseWriter, r *http.Request) error {
	ctx := r.Context()
	id := r.PathValue("id")
	if id == core.CurrentUser(r).ID {
		return httpx.Error(http.StatusConflict, "내 계정은 설정에서 탈퇴해 주세요")
	}
	tx, err := a.DB.Begin(ctx)
	if err != nil {
		return err
	}
	defer tx.Rollback(ctx)
	var leaving *time.Time
	if err := tx.QueryRow(ctx, `select deletion_requested_at from users where id::text = $1 for update`, id).Scan(&leaving); errors.Is(err, pgx.ErrNoRows) {
		return httpx.Error(http.StatusNotFound, "사용자를 찾지 못했습니다")
	} else if err != nil {
		return err
	}
	if leaving != nil {
		return httpx.Error(http.StatusConflict, "이미 탈퇴를 신청한 계정입니다")
	}
	if err := account.RequestDeletion(ctx, tx, id); err != nil {
		return err
	}
	if err := tx.Commit(ctx); err != nil {
		return err
	}
	a.LogAdminAction(r, "withdraw", id, "")
	a.Account.AnnounceLeaving(id)
	return httpx.NoContent(w)
}

// POST /api/admin/users/{id}/purge — 탈퇴를 신청한 계정을 유예 기간 없이 지금 지운다.
func (a *Service) HandleAdminPurge(w http.ResponseWriter, r *http.Request) error {
	id := r.PathValue("id")
	purged, err := a.Account.PurgeUser(r.Context(), id, true)
	if err != nil {
		return err
	}
	if !purged {
		return httpx.Error(http.StatusConflict, "탈퇴를 신청한 계정만 바로 지울 수 있습니다")
	}
	a.LogAdminAction(r, "purge", id, "")
	return httpx.NoContent(w)
}

var levelLabels = map[core.PremiumLevel]string{core.LevelGeneral: "일반", core.LevelPremium: "프리미엄", core.LevelSuper: "슈퍼 프리미엄"}

// PUT /api/admin/users/{id}/premium — 등급을 바꾼다. 같은 등급을 다시 정하면 바꾼 때를 그대로 두고, 일반으로 돌리면 바꾼 때를 비운다.
func (a *Service) HandleAdminSetPremium(w http.ResponseWriter, r *http.Request) error {
	var body struct {
		Level core.PremiumLevel `json:"level"`
	}
	if err := httpx.ReadJSON(r, &body, 1<<10); err != nil {
		return err
	}
	if !core.ValidPremiumLevel(body.Level) {
		return httpx.Error(http.StatusBadRequest, "등급은 general, premium, super 가운데 하나로 주세요")
	}
	id := r.PathValue("id")
	var coupleID *string
	err := a.DB.QueryRow(r.Context(), `
		update users set premium_level = $2,
			premium_since = case when $2 = 'general' then null when premium_level = $2 then premium_since else now() end
		where id::text = $1
		returning couple_id::text`, id, string(body.Level)).Scan(&coupleID)
	if errors.Is(err, pgx.ErrNoRows) {
		return httpx.Error(http.StatusNotFound, "사용자를 찾지 못했습니다")
	} else if err != nil {
		return err
	}
	a.LogAdminAction(r, "premium", id, levelLabels[body.Level])
	if coupleID != nil {
		a.Changes.Bump(*coupleID, "", a.Now(), core.AreaMe)
	}
	return httpx.NoContent(w)
}

// POST /api/admin/users/{id}/sign-out — 모든 기기의 로그인 유지 토큰과 알림 토큰을 지운다.
// 이미 받은 access token은 만료될 때까지 쓸 수 있어서, 길어야 그 시간 뒤에 모든 기기가 로그아웃된다.
func (a *Service) HandleAdminSignOutAll(w http.ResponseWriter, r *http.Request) error {
	ctx := r.Context()
	id := r.PathValue("id")
	tx, err := a.DB.Begin(ctx)
	if err != nil {
		return err
	}
	defer tx.Rollback(ctx)
	var exists bool
	if err := tx.QueryRow(ctx, `select exists (select 1 from users where id::text = $1)`, id).Scan(&exists); err != nil {
		return err
	}
	if !exists {
		return httpx.Error(http.StatusNotFound, "사용자를 찾지 못했습니다")
	}
	if err := core.SignOutEverywhere(ctx, tx, id); err != nil {
		return err
	}
	if err := tx.Commit(ctx); err != nil {
		return err
	}
	a.LogAdminAction(r, "sign-out", id, "")
	return httpx.NoContent(w)
}

// POST /api/admin/couples/{id}/unlink — 연결을 끊고 두 사람이 함께 쌓은 기록을 탈퇴할 때처럼 모두 지운다. 두 계정은 남고, 연인 키우기는 둘 다 처음 상태로 돌아간다.
func (a *Service) HandleAdminUnlink(w http.ResponseWriter, r *http.Request) error {
	ctx := r.Context()
	coupleID := r.PathValue("id")
	tx, err := a.DB.Begin(ctx)
	if err != nil {
		return err
	}
	defer tx.Rollback(ctx)
	rows, err := tx.Query(ctx, `select id::text from users where couple_id::text = $1 order by id for update`, coupleID)
	if err != nil {
		return err
	}
	members, err := pgx.CollectRows(rows, pgx.RowTo[string])
	if err != nil {
		return err
	}
	if len(members) == 0 {
		return httpx.Error(http.StatusNotFound, "커플을 찾지 못했습니다")
	}
	files, err := a.Account.DeleteCoupleRecords(ctx, tx, &coupleID, members, members)
	if err != nil {
		return err
	}
	if err := tx.Commit(ctx); err != nil {
		return err
	}
	a.Account.RemoveCoupleFiles(files)
	a.Changes.Bump(coupleID, "", a.Now(), core.AreaMe)
	for _, id := range members {
		a.LogAdminAction(r, "unlink", id, "")
	}
	return httpx.NoContent(w)
}
