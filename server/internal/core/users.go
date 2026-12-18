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
	Birthday *string `json:"birthday"`
	// 프리미엄 등급(TierPremium, TierSuper). 프리미엄이 아니면 null이다.
	PremiumTier *string `json:"premiumTier"`
	// 개발 로그인 더미 사용자의 키(male, female, solo1, solo2). 진짜 사용자는 null이다.
	DevKey *string `json:"-"`
}

const (
	TierPremium = "premium"
	TierSuper   = "super"
)

func ValidTier(tier string) bool { return tier == TierPremium || tier == TierSuper }

// IsPremium은 슈퍼 프리미엄도 참이다. 슈퍼 프리미엄은 프리미엄 기능을 모두 쓴다.
func (u User) IsPremium() bool { return u.PremiumTier != nil && ValidTier(*u.PremiumTier) }

func (u User) IsSuperPremium() bool { return u.PremiumTier != nil && *u.PremiumTier == TierSuper }

// avatarURLExpr는 이미지가 있을 때만 경로를 만든다. v에 밀리초를 넣어 이미지를 바꿀 때마다 주소가 달라지므로
// account.HandleGetAvatar가 immutable 캐시를 걸 수 있다.
const avatarURLExpr = `case when avatar_updated_at is null then null
	else '/api/users/' || id || '/avatar?v=' || (extract(epoch from avatar_updated_at) * 1000)::bigint end`

const UserCols = `id::text, nickname, color, couple_id::text, ` + avatarURLExpr + `, deletion_requested_at, partner_left_on, birthday, premium_tier, dev_key`

func ScanUser(row pgx.Row) (User, error) {
	var (
		u           User
		requestedAt *time.Time
		partnerLeft *time.Time
		birthday    *time.Time
	)
	err := row.Scan(&u.ID, &u.Nickname, &u.Color, &u.CoupleID, &u.AvatarURL, &requestedAt, &partnerLeft, &birthday, &u.PremiumTier, &u.DevKey)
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
