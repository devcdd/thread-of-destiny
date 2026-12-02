package main

import (
	"errors"
	"fmt"
	"net/http"
	"slices"
	"time"
)

// 어드민은 계정 현황과 이용권만 다룬다. 글, 사진, 댓글, 일정 같은 기록 내용은 건수만 세고 읽지 않는다.

func (a *app) isAdmin(u user) bool {
	return a.cfg.DevLogin || slices.Contains(a.cfg.AdminUserIDs, u.ID)
}

// requireAdmin은 관리자가 아니면 주소가 없는 것처럼 404로 답한다.
func (a *app) requireAdmin(next http.HandlerFunc) http.HandlerFunc {
	return a.requireAuth(func(w http.ResponseWriter, r *http.Request) {
		if !a.isAdmin(currentUser(r)) {
			writeError(w, http.StatusNotFound, "찾지 못했습니다")
			return
		}
		next(w, r)
	})
}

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
}

// GET /api/admin/summary
func (a *app) handleAdminSummary(w http.ResponseWriter, r *http.Request) {
	var s adminSummary
	err := a.db.QueryRow(r.Context(), `
		select count(*),
			(select count(*) from (select couple_id from users where couple_id is not null group by couple_id having count(*) = 2) c),
			count(*) filter (where u.created_at > now() - interval '7 days'),
			count(*) filter (where `+lastActiveExpr+` > now() - interval '7 days'),
			count(*) filter (where `+lastActiveExpr+` > now() - interval '1 day'),
			count(*) filter (where u.deletion_requested_at is not null),
			count(*) filter (where u.couple_id is null and u.nickname <> '')
		from users u`).Scan(&s.Users, &s.Couples, &s.SignedUpWeek, &s.ActiveWeek, &s.ActiveToday, &s.Leaving, &s.WaitingPartner)
	if err != nil {
		a.internalError(w, r, err)
		return
	}
	writeJSON(w, http.StatusOK, s)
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
	Passes *passInfo `json:"passes"`
	// 관리자가 더 준(음수면 거둔) 이용권의 합
	ExtraPasses int           `json:"extraPasses"`
	Activity    adminActivity `json:"activity"`
}

// GET /api/admin/users — 최근 가입한 순서로 모두 돌려준다. 사용자가 적어서 검색과 정렬은 화면이 한다.
func (a *app) handleAdminUsers(w http.ResponseWriter, r *http.Request) {
	ctx := r.Context()
	rows, err := a.db.Query(ctx, `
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
			(select count(*) from schedules s where s.author_id = u.id)
		from users u
		left join couples c on c.id = u.couple_id
		left join users p on p.couple_id = u.couple_id and p.id <> u.id
		order by u.created_at desc`)
	if err != nil {
		a.internalError(w, r, err)
		return
	}
	defer rows.Close()
	today := dayOf(a.now())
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
			&u.Activity.Entries, &u.Activity.Photos, &u.Activity.Comments, &u.Activity.Questions, &u.Activity.Schedules); err != nil {
			a.internalError(w, r, err)
			return
		}
		if startedOn != nil {
			started := formatDay(*startedOn)
			u.StartedOn = &started
			granted := passesGranted(*startedOn, today) + u.ExtraPasses
			u.Passes = &passInfo{Granted: granted, Used: used, Left: max(granted-used, 0)}
		}
		if requestedAt != nil {
			u.LeavingRequestedAt = requestedAt
			leavingOn := formatDay(dayOf(requestedAt.Add(accountGraceDays * 24 * time.Hour)))
			u.LeavingOn = &leavingOn
		}
		users = append(users, u)
	}
	if err := rows.Err(); err != nil {
		a.internalError(w, r, err)
		return
	}
	writeJSON(w, http.StatusOK, users)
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
func (a *app) handleAdminPassGrants(w http.ResponseWriter, r *http.Request) {
	rows, err := a.db.Query(r.Context(), `
		select g.id::text, u.nickname, g.amount, g.reason, b.nickname, g.created_at
		from pass_grants g
		join users u on u.id = g.user_id
		left join users b on b.id = g.granted_by
		order by g.created_at desc
		limit 100`)
	if err != nil {
		a.internalError(w, r, err)
		return
	}
	defer rows.Close()
	grants := []adminPassGrant{}
	for rows.Next() {
		var g adminPassGrant
		if err := rows.Scan(&g.ID, &g.Nickname, &g.Amount, &g.Reason, &g.GrantedBy, &g.CreatedAt); err != nil {
			a.internalError(w, r, err)
			return
		}
		grants = append(grants, g)
	}
	if err := rows.Err(); err != nil {
		a.internalError(w, r, err)
		return
	}
	writeJSON(w, http.StatusOK, grants)
}

// 한 번에 주거나 거둘 수 있는 이용권 수. 잘못 눌러 수천 장이 쌓이는 것을 막는다.
const maxPassGrant = 100

const maxGrantReasonRunes = 100

func checkPassGrant(amount int, reason string) (string, error) {
	if amount == 0 || amount > maxPassGrant || amount < -maxPassGrant {
		return "", fmt.Errorf("이용권은 한 번에 -%d장부터 %d장까지, 0장이 아니게 주세요", maxPassGrant, maxPassGrant)
	}
	cleaned, err := cleanBody(reason, maxGrantReasonRunes)
	if err != nil {
		return "", errors.New("사유는 " + err.Error())
	}
	return cleaned, nil
}

// POST /api/admin/couples/{id}/passes — 커플의 두 사람에게 각각 amount장을 준다. 음수면 거둔다.
func (a *app) handleAdminGrantPasses(w http.ResponseWriter, r *http.Request) {
	var body struct {
		Amount int    `json:"amount"`
		Reason string `json:"reason"`
	}
	if err := readJSON(r, &body, 1<<10); err != nil {
		writeError(w, http.StatusBadRequest, "요청을 읽지 못했습니다")
		return
	}
	reason, err := checkPassGrant(body.Amount, body.Reason)
	if err != nil {
		writeError(w, http.StatusBadRequest, err.Error())
		return
	}
	tag, err := a.db.Exec(r.Context(), `
		insert into pass_grants (user_id, amount, reason, granted_by)
		select id, $2, $3, $4 from users where couple_id::text = $1`, r.PathValue("id"), body.Amount, reason, currentUser(r).ID)
	if err != nil {
		a.internalError(w, r, err)
		return
	}
	if tag.RowsAffected() == 0 {
		writeError(w, http.StatusNotFound, "커플을 찾지 못했습니다")
		return
	}
	writeJSON(w, http.StatusOK, map[string]int64{"granted": tag.RowsAffected()})
}
