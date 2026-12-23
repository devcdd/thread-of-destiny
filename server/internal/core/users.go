package core

import (
	"context"
	"time"

	"github.com/jackc/pgx/v5"
)

type User struct {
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
	Birthday     *string      `json:"birthday"`
	PremiumLevel PremiumLevel `json:"premiumLevel"`
	// 개발 로그인 더미 사용자의 키(male, female, solo1, solo2). 진짜 사용자는 null이다.
	DevKey *string `json:"-"`
}

// PremiumLevel은 어드민이 사람마다 정하는 등급이다. 따로 정하지 않은 사람은 LevelGeneral이다.
// User.PremiumLevel에는 두 사람 가운데 높은 쪽이 담긴다(coupleLevelExpr).
type PremiumLevel string

const (
	LevelGeneral PremiumLevel = "general"
	LevelPremium PremiumLevel = "premium"
	LevelSuper   PremiumLevel = "super"
)

var premiumRanks = map[PremiumLevel]int{LevelGeneral: 0, LevelPremium: 1, LevelSuper: 2}

func ValidPremiumLevel(level PremiumLevel) bool {
	_, ok := premiumRanks[level]
	return ok
}

// AtLeast는 이 등급으로 min 등급의 기능을 쓸 수 있는지 본다. 윗 등급은 아랫 등급의 기능을 모두 쓴다.
func (l PremiumLevel) AtLeast(min PremiumLevel) bool { return premiumRanks[l] >= premiumRanks[min] }

// avatarURLExpr는 이미지가 있을 때만 경로를 만든다. v에 밀리초를 넣어 이미지를 바꿀 때마다 주소가 달라지므로
// account.HandleGetAvatar가 immutable 캐시를 걸 수 있다.
const avatarURLExpr = `case when avatar_updated_at is null then null
	else '/api/users/' || id || '/avatar?v=' || (extract(epoch from avatar_updated_at) * 1000)::bigint end`

// coupleLevelExpr는 두 사람 가운데 높은 쪽 등급이다. 기록을 둘이 같이 쓰므로 한 사람이 슈퍼 프리미엄이면 상대도 그 기능을 쓴다.
// 이어지지 않았으면 자기 등급이다.
const coupleLevelExpr = `coalesce((select c.premium_level from users c where c.couple_id = users.couple_id
	order by array_position(array['super', 'premium', 'general'], c.premium_level) limit 1), users.premium_level)`

const UserCols = `id::text, nickname, color, couple_id::text, ` + avatarURLExpr + `, deletion_requested_at, partner_left_on, birthday, ` + coupleLevelExpr + `, dev_key`

func ScanUser(row pgx.Row) (User, error) {
	var (
		u           User
		requestedAt *time.Time
		partnerLeft *time.Time
		birthday    *time.Time
	)
	err := row.Scan(&u.ID, &u.Nickname, &u.Color, &u.CoupleID, &u.AvatarURL, &requestedAt, &partnerLeft, &birthday, &u.PremiumLevel, &u.DevKey)
	if requestedAt != nil {
		u.LeavingOn = new(LeavingOn(*requestedAt))
	}
	if partnerLeft != nil {
		leftOn := FormatDay(*partnerLeft)
		u.PartnerLeftOn = &leftOn
	}
	if birthday != nil {
		b := FormatDay(*birthday)
		u.Birthday = &b
	}
	return u, err
}

func (a *App) GetUser(ctx context.Context, id string) (User, error) {
	return ScanUser(a.DB.QueryRow(ctx, `select `+UserCols+` from users where id = $1`, id))
}

func (a *App) PartnerOf(ctx context.Context, u User) (User, error) {
	return ScanUser(a.DB.QueryRow(ctx, `select `+UserCols+` from users where couple_id = $1 and id <> $2 limit 1`, u.CoupleID, u.ID))
}

type PassInfo struct {
	Granted int `json:"granted"`
	Used    int `json:"used"`
	Left    int `json:"left"`
}

func (a *App) PassesOf(ctx context.Context, q Queryer, userID string, startedOn Day) (PassInfo, error) {
	var used, extra int
	if err := q.QueryRow(ctx, `select (select count(*) from entries where user_id = $1 and late),
		(select coalesce(sum(amount), 0) from pass_grants where user_id = $1)`, userID).Scan(&used, &extra); err != nil {
		return PassInfo{}, err
	}
	return PassInfoOf(startedOn, DayOf(a.Now()), used, extra), nil
}

// PassInfoOf는 사귄 날로 받은 이용권에 따로 받은 extra를 더하고 쓴 것을 뺀다.
func PassInfoOf(startedOn, today Day, used, extra int) PassInfo {
	granted := PassesGranted(startedOn, today) + extra
	return PassInfo{Granted: granted, Used: used, Left: max(granted-used, 0)}
}

func (a *App) StartedOn(ctx context.Context, coupleID string) (Day, error) {
	var t time.Time
	err := a.DB.QueryRow(ctx, `select started_on from couples where id = $1`, coupleID).Scan(&t)
	return t, err
}

// 탈퇴를 신청하고 이만큼 지나면 계정과 기록을 완전히 지운다. 그 전에는 다시 로그인해서 되돌릴 수 있다.
const AccountGraceDays = 30

// LeavingOn은 탈퇴를 신청한 계정이 지워지는 날이다.
func LeavingOn(requestedAt time.Time) string {
	return FormatDay(DayOf(requestedAt.Add(AccountGraceDays * 24 * time.Hour)))
}
