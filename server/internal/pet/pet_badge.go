package pet

import (
	"context"
	"net/http"
	"slices"
	"strings"
	"time"

	"github.com/jackc/pgx/v5"

	"thread-of-destiny/server/internal/core"
	"thread-of-destiny/server/internal/httpx"
)

// 배지. 오래 두고 채우는 목표다. 배지마다 단계가 셋이고, 채운 단계는 기록 창에서 받기를 눌러 실타래를 받는다.
// 진행도는 돌보기와 줍도감처럼 이미 남아 있는 기록에서 셈해서, 배지가 생기기 전에 한 것도 친다. 어디에도 남지 않는 것만 pet_deeds에 센다.

const petBadgeTiers = 3

// petBadgeRewards는 단계마다 받는 실타래다. 오늘의 할 일 하루치가 75개, 상점의 가구 하나가 700개쯤이라
// 첫 단계는 덤처럼, 몇 달 걸리는 마지막 단계는 가구 하나를 살 만큼 준다.
var petBadgeRewards = [petBadgeTiers]int{50, 200, 700}

type petBadge struct {
	id string
	// 단계마다 이만큼 하면 받는다. 커지는 차례다.
	goals [petBadgeTiers]int
	count func(f badgeFacts) int
}

// 이름과 조건 문구, 그림은 화면에 있다. apps/web의 features/pet/badges.ts와 components/BadgeArt.tsx이고, badges.test.ts가 이 표를 읽어 견준다.
// 날마다 들르면 첫 단계는 며칠, 둘째는 한두 달, 마지막은 넉 달 안팎이 걸리게 잡았다.
var petBadges = []petBadge{
	{"feed", [petBadgeTiers]int{10, 100, 300}, caresOf("feed")},
	{"walk", [petBadgeTiers]int{5, 30, 100}, caresOf("walk")},
	{"pat", [petBadgeTiers]int{100, 1000, 5000}, caresOf("pat")},
	{"love", [petBadgeTiers]int{50, 500, 3000}, caresOf("love")},
	{"care", [petBadgeTiers]int{200, 2000, 10000}, badgeFacts.allCares},
	{"days", [petBadgeTiers]int{7, 30, 100}, func(f badgeFacts) int { return len(f.days) }},
	{"streak", [petBadgeTiers]int{3, 10, 30}, func(f badgeFacts) int { return longestStreak(f.days) }},
	{"level", [petBadgeTiers]int{5, 10, 20}, func(f badgeFacts) int { return f.level }},
	{"venues", [petBadgeTiers]int{5, 10, 16}, badgeFacts.venues},
	{"talks", [petBadgeTiers]int{10, 50, 200}, func(f badgeFacts) int { return f.talks }},
	{"finds", [petBadgeTiers]int{5, 15, 25}, func(f badgeFacts) int { found, _ := f.foundKinds(); return found }},
	{"sets", [petBadgeTiers]int{1, 3, 7}, func(f badgeFacts) int { _, sets := f.foundKinds(); return sets }},
	{"tasks", [petBadgeTiers]int{3, 15, 50}, func(f badgeFacts) int { return f.taskDays }},
	{"games", [petBadgeTiers]int{5, 30, 100}, func(f badgeFacts) int { return f.deeds[deedGame] }},
	{"wins", [petBadgeTiers]int{3, 15, 50}, func(f badgeFacts) int { return f.deeds[deedWin] }},
	{"items", [petBadgeTiers]int{5, 20, 50}, func(f badgeFacts) int { return f.items }},
}

// badgeFacts는 한 사람이 상대 캐릭터를 키우며 지금까지 한 일이다.
type badgeFacts struct {
	cares map[string]int
	level int
	// 하루에 하나씩, 이른 날부터다.
	days []core.Day
	// 둘이 줍도감에 넣은 것
	finds    []string
	taskDays int
	talks    int
	items    int
	deeds    map[string]int
}

func caresOf(action string) func(badgeFacts) int {
	return func(f badgeFacts) int { return f.cares[action] }
}

func (f badgeFacts) allCares() int {
	total := 0
	for _, count := range f.cares {
		total += count
	}
	return total
}

func (f badgeFacts) venues() int {
	total := 0
	for kind := range f.deeds {
		if strings.HasPrefix(kind, deedVenue) {
			total++
		}
	}
	return total
}

// foundKinds는 줍도감에서 찾은 것의 가짓수와 다 모은 종류의 수다.
func (f badgeFacts) foundKinds() (found, sets int) {
	for _, kind := range findKinds {
		missing := slices.DeleteFunc(kind.ids(), func(id string) bool { return slices.Contains(f.finds, id) })
		found += len(kind.items) - len(missing)
		if len(missing) == 0 {
			sets++
		}
	}
	return found, sets
}

// longestStreak는 days에서 하루도 빠지지 않고 이어진 가장 긴 날 수다.
func longestStreak(days []core.Day) int {
	longest, run := 0, 0
	for i, day := range days {
		if i == 0 || !days[i-1].AddDate(0, 0, 1).Equal(day) {
			run = 0
		}
		run++
		longest = max(longest, run)
	}
	return longest
}

// currentStreak는 today까지 이어지고 있는 날 수다. 오늘은 아직 돌볼 시간이 남아서, 어제까지 이어졌으면 끊긴 것으로 보지 않는다.
func currentStreak(days []core.Day, today core.Day) int {
	if len(days) == 0 || days[len(days)-1].Before(today.AddDate(0, 0, -1)) {
		return 0
	}
	streak := 1
	for i := len(days) - 1; i > 0 && days[i-1].AddDate(0, 0, 1).Equal(days[i]); i-- {
		streak++
	}
	return streak
}

// badgeFactsOf는 u가 상대 캐릭터(petID)를 키우며 한 일을 모은다. 돌보기 화면을 열거나 돌볼 때마다 부른다.
// 돌보기 기록은 수만 줄까지 쌓여서, 행동별 횟수(history)와 level은 부르는 쪽이 이미 읽은 것을 받고 돌본 날은 색인을 하루에 한 줄씩 건너뛰며 읽는다.
func badgeFactsOf(ctx context.Context, q core.Queryer, u core.User, petID string, history []petHistory, level int) (badgeFacts, error) {
	f := badgeFacts{cares: map[string]int{}, level: level}
	for _, h := range history {
		f.cares[h.Action] = h.Count
	}
	var colors []string
	for _, c := range colorSlots {
		colors = append(colors, c.slot)
	}
	// 할 일로 받은 실타래는 상대와 헤어져도 남아서, 지금 상대와 이어진 뒤의 것만 센다.
	err := q.QueryRow(ctx, `with recursive last_cares as (
			(select created_at from pet_cares where to_user_id = $2 order by created_at desc limit 1)
			union all
			select (select created_at from pet_cares where to_user_id = $2 and created_at < date_trunc('day', later.created_at, 'Asia/Seoul') order by created_at desc limit 1)
			from last_cares later where later.created_at is not null
		)
		select
			(select coalesce(array_agg((created_at at time zone 'Asia/Seoul')::date order by created_at), '{}') from last_cares where created_at is not null),
			(select coalesce(array_agg(item), '{}') from meet_finds where couple_id = $3),
			(select count(*) from point_grants where user_id = $1 and reason = 'task' and note = '`+taskBonusNote+`' and created_at >= (select created_at from couples where id = $3)),
			(select count(*) from meet_talks where couple_id = $3 and user_id = $1),
			(select count(*) from character_items where user_id = $2 and split_part(item, ':', 1) <> all($4)),
			(select coalesce(jsonb_object_agg(kind, count), '{}') from pet_deeds where user_id = $1)`,
		u.ID, petID, u.CoupleID, colors).Scan(&f.days, &f.finds, &f.taskDays, &f.talks, &f.items, &f.deeds)
	return f, err
}

// claimedBadge는 받은 배지 하나다. Tier는 받은 단계 가운데 가장 높은 것이다.
type claimedBadge struct {
	ID   string    `json:"id"`
	Tier int       `json:"tier"`
	At   time.Time `json:"at"`
}

func claimedBadgesOf(ctx context.Context, q core.RowsQueryer, userID string) ([]claimedBadge, error) {
	rows, err := q.Query(ctx, `select badge, max(tier), max(claimed_at) from pet_badges where user_id = $1 group by badge order by badge`, userID)
	if err != nil {
		return nil, err
	}
	return pgx.CollectRows(rows, pgx.RowToStructByPos[claimedBadge])
}

// badgeProgress는 배지 하나와 지금까지 한 수다.
type badgeProgress struct {
	ID string `json:"id"`
	// 마지막 단계를 넘어도 계속 센다.
	Count int                `json:"count"`
	Goals [petBadgeTiers]int `json:"goals"`
	// 받은 단계. 아직 없으면 0이다.
	Claimed   int        `json:"claimed"`
	ClaimedAt *time.Time `json:"claimedAt,omitempty"`
}

// reached는 조건을 채운 단계다.
func (b badgeProgress) reached() int {
	n, _ := slices.BinarySearch(b.Goals[:], b.Count+1)
	return n
}

func badgeProgressOf(f badgeFacts, claimed []claimedBadge) []badgeProgress {
	badges := make([]badgeProgress, len(petBadges))
	for i, badge := range petBadges {
		badges[i] = badgeProgress{ID: badge.id, Count: badge.count(f), Goals: badge.goals}
		if at := slices.IndexFunc(claimed, func(c claimedBadge) bool { return c.ID == badge.id }); at >= 0 {
			badges[i].Claimed, badges[i].ClaimedAt = claimed[at].Tier, &claimed[at].At
		}
	}
	return badges
}

// badgesReadyOf는 u가 지금 받을 수 있는 배지의 수다. 한 배지에 받을 단계가 여럿이어도 하나로 센다.
func badgesReadyOf(ctx context.Context, q core.Reader, u core.User, petID string, history []petHistory, level int) (int, error) {
	facts, err := badgeFactsOf(ctx, q, u, petID, history, level)
	if err != nil {
		return 0, err
	}
	claimed, err := claimedBadgesOf(ctx, q, u.ID)
	if err != nil {
		return 0, err
	}
	ready := 0
	for _, badge := range badgeProgressOf(facts, claimed) {
		if badge.reached() > badge.Claimed {
			ready++
		}
	}
	return ready, nil
}

type badgeState struct {
	Badges []badgeProgress `json:"badges"`
	// 단계마다 받는 실타래
	Rewards [petBadgeTiers]int `json:"rewards"`
	// 지금 이어서 돌보고 있는 날 수. streak 배지의 Count는 가장 길게 이어진 날 수라 끊겨도 줄지 않는다.
	Streak int `json:"streak"`
	// 상대가 받은 배지
	Partner []claimedBadge `json:"partner"`
}

func badgeStateOf(ctx context.Context, q core.Reader, u core.User, partner string, now time.Time) (badgeState, error) {
	state := badgeState{Rewards: petBadgeRewards}
	history, err := petHistoryOf(ctx, q, partner)
	if err != nil {
		return state, err
	}
	affection, err := PetAffectionOf(ctx, q, partner, false)
	if err != nil {
		return state, err
	}
	facts, err := badgeFactsOf(ctx, q, u, partner, history, affection.Level)
	if err != nil {
		return state, err
	}
	claimed, err := claimedBadgesOf(ctx, q, u.ID)
	if err != nil {
		return state, err
	}
	state.Badges, state.Streak = badgeProgressOf(facts, claimed), currentStreak(facts.days, core.DayOf(now))
	state.Partner, err = claimedBadgesOf(ctx, q, partner)
	return state, err
}

// GET /api/pet/badges — 배지마다 지금까지 한 수와 받은 단계, 상대가 받은 배지를 준다. 기록 창의 숫자도 여기서 읽는다.
func (a *Service) HandleListPetBadges(w http.ResponseWriter, r *http.Request) error {
	ctx, u := r.Context(), core.CurrentUser(r)
	partner, err := a.PartnerID(ctx, a.DB, u)
	if err != nil {
		return err
	}
	state, err := badgeStateOf(ctx, a.DB, u, partner, a.Now())
	if err != nil {
		return err
	}
	return httpx.WriteJSON(w, http.StatusOK, state)
}

// badgeClaim은 이번에 받은 것이다.
type badgeClaim struct {
	badgeState
	// 이번에 받은 배지와 그 단계
	Got    []claimedBadge `json:"got"`
	Earned int            `json:"earned"`
	Points int            `json:"points"`
}

// POST /api/pet/badges — 배지 하나(badge)에서 채우고 받지 않은 단계를 모두 받는다. badge가 비어 있으면 모든 배지에서 받는다. 상대에게 푸시를 보내지 않는다.
func (a *Service) HandleClaimPetBadges(w http.ResponseWriter, r *http.Request) error {
	var body struct {
		Badge string `json:"badge"`
	}
	if err := httpx.ReadJSON(r, &body, 1<<10); err != nil {
		return err
	}
	if body.Badge != "" && !slices.ContainsFunc(petBadges, func(b petBadge) bool { return b.id == body.Badge }) {
		return httpx.Error(http.StatusBadRequest, "모르는 배지예요")
	}
	ctx, u, now := r.Context(), core.CurrentUser(r), a.Now()
	tx, err := a.DB.Begin(ctx)
	if err != nil {
		return err
	}
	defer tx.Rollback(ctx)
	partner, err := a.PartnerID(ctx, tx, u)
	if err != nil {
		return err
	}
	// 두 기기에서 동시에 눌러도 같은 단계를 두 번 받지 않게 내 행을 잠그고 셈한다.
	if err := core.LockUser(ctx, tx, u.ID); err != nil {
		return err
	}
	state, err := badgeStateOf(ctx, tx, u, partner, now)
	if err != nil {
		return err
	}
	claim := badgeClaim{}
	for i := range state.Badges {
		badge := &state.Badges[i]
		if body.Badge != "" && badge.ID != body.Badge || badge.reached() <= badge.Claimed {
			continue
		}
		for tier := badge.Claimed + 1; tier <= badge.reached(); tier++ {
			reward := petBadgeRewards[tier-1]
			if _, err := tx.Exec(ctx, `with granted as (insert into point_grants (user_id, amount, reason, note) values ($1, $2, 'badge', $3) returning id)
				insert into pet_badges (user_id, badge, tier, grant_id, claimed_at) select $1, $3, $4, id, $5 from granted`, u.ID, reward, badge.ID, tier, now); err != nil {
				return err
			}
			claim.Earned += reward
		}
		badge.Claimed, badge.ClaimedAt = badge.reached(), &now
		claim.Got = append(claim.Got, claimedBadge{badge.ID, badge.Claimed, now})
	}
	if len(claim.Got) == 0 {
		return httpx.Error(http.StatusConflict, "받을 수 있는 배지가 없어요")
	}
	if claim.Points, err = core.PointsOf(ctx, tx, u.ID); err != nil {
		return err
	}
	if err := tx.Commit(ctx); err != nil {
		return err
	}
	claim.badgeState = state
	return httpx.WriteJSON(w, http.StatusOK, claim)
}
