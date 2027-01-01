package pet

import (
	"context"
	"fmt"
	"net/http"
	"slices"
	"sync"
	"testing"
	"time"

	"thread-of-destiny/server/internal/core"
)

func listBadges(t *testing.T, a *Service, u core.User) badgeState {
	t.Helper()
	return decodeOK[badgeState](t, call(a.HandleListPetBadges, u, ""))
}

func badgeOf(t *testing.T, state badgeState, id string) badgeProgress {
	t.Helper()
	i := slices.IndexFunc(state.Badges, func(b badgeProgress) bool { return b.ID == id })
	if i < 0 {
		t.Fatalf("%s 배지가 없습니다", id)
	}
	return state.Badges[i]
}

func claimBadge(t *testing.T, a *Service, u core.User, id string) badgeClaim {
	t.Helper()
	return decodeOK[badgeClaim](t, call(a.HandleClaimPetBadges, u, `{"badge":"`+id+`"}`))
}

// readyOf는 돌보기 화면의 기록 버튼에 보일 수다.
func readyOf(t *testing.T, a *Service, u core.User) int {
	t.Helper()
	return decodeOK[struct{ BadgesReady int }](t, call(a.HandleGetPet, u, "")).BadgesReady
}

func execBadgeSQL(t *testing.T, a *Service, sql string, args ...any) {
	t.Helper()
	if _, err := a.DB.Exec(context.Background(), sql, args...); err != nil {
		t.Fatal(err)
	}
}

// addCares는 from이 to의 캐릭터를 at에 count번 돌본 것으로 적는다.
func addCares(t *testing.T, a *Service, from, to core.User, action string, count int, at time.Time) {
	t.Helper()
	execBadgeSQL(t, a, `insert into pet_cares (from_user_id, to_user_id, action, created_at) select $1, $2, $3, $4 from generate_series(1, $5)`, from.ID, to.ID, action, at, count)
}

// badgeGrants는 userID가 배지로 받은 줄 수와 실타래다.
func badgeGrants(t *testing.T, a *Service, userID string) (rows, points int) {
	t.Helper()
	if err := a.DB.QueryRow(context.Background(), `select count(*), coalesce(sum(amount), 0) from point_grants where user_id = $1 and reason = 'badge'`, userID).Scan(&rows, &points); err != nil {
		t.Fatal(err)
	}
	return rows, points
}

func TestBadgeTableIsSound(t *testing.T) {
	var ids []string
	highest := map[string]int{}
	for _, badge := range petBadges {
		if slices.Contains(ids, badge.id) {
			t.Errorf("%s가 두 번 있습니다", badge.id)
		}
		ids = append(ids, badge.id)
		if badge.goals[0] < 1 || badge.goals[0] >= badge.goals[1] || badge.goals[1] >= badge.goals[2] {
			t.Errorf("%s의 단계가 커지지 않습니다: %v", badge.id, badge.goals)
		}
		highest[badge.id] = badge.goals[petBadgeTiers-1]
	}
	for _, action := range []string{"feed", "walk", "pat", "love"} {
		if _, ok := petActions[action]; !ok {
			t.Errorf("모르는 돌보기입니다: %s", action)
		}
	}
	items, outdoors := 0, 0
	for _, kind := range findKinds {
		items += len(kind.items)
	}
	for _, venue := range meetVenues {
		if isOutdoorVenue(venue) {
			outdoors++
		}
	}
	for id, limit := range map[string]int{"finds": items, "sets": len(findKinds), "venues": outdoors} {
		if highest[id] > limit {
			t.Errorf("%s의 마지막 단계 %d은 채울 수 없습니다. 모두 %d입니다", id, highest[id], limit)
		}
	}
}

func TestBadgeReachedTier(t *testing.T) {
	for count, want := range map[int]int{0: 0, 9: 0, 10: 1, 99: 1, 100: 2, 299: 2, 300: 3, 9999: 3} {
		if got := (badgeProgress{Count: count, Goals: [petBadgeTiers]int{10, 100, 300}}).reached(); got != want {
			t.Errorf("%d번이면 %d단계여야 합니다: %d", count, want, got)
		}
	}
}

func TestCareStreaks(t *testing.T) {
	today := time.Date(2027, 1, 2, 0, 0, 0, 0, time.UTC)
	// ago는 오늘부터 며칠 전인지다.
	daysOf := func(ago ...int) []core.Day {
		var days []core.Day
		for _, n := range ago {
			days = append(days, today.AddDate(0, 0, -n))
		}
		return days
	}
	for _, c := range []struct {
		name             string
		days             []core.Day
		current, longest int
	}{
		{"아직 안 돌봤다", nil, 0, 0},
		{"오늘 처음 돌봤다", daysOf(0), 1, 1},
		{"어제까지 돌봤고 오늘은 아직이다", daysOf(3, 2, 1), 3, 3},
		{"어제를 걸렀다", daysOf(3, 2), 0, 2},
		{"어제를 거르고 오늘 다시 돌봤다", daysOf(4, 3, 2, 0), 1, 3},
		{"해가 바뀌어도 이어진다", daysOf(3, 2, 1, 0), 4, 4},
		{"예전에 더 길게 이어졌다", daysOf(20, 19, 18, 17, 1, 0), 2, 4},
	} {
		if got := currentStreak(c.days, today); got != c.current {
			t.Errorf("%s: 지금 %d일 이어졌다고 셌습니다. %d일이어야 합니다", c.name, got, c.current)
		}
		if got := longestStreak(c.days); got != c.longest {
			t.Errorf("%s: 가장 길게 %d일이라고 셌습니다. %d일이어야 합니다", c.name, got, c.longest)
		}
	}
}

func TestBadgeDaysFollowKoreanMidnight(t *testing.T) {
	a := newDBApp(t)
	me, you := newTestCouple(t, a)
	now := time.Date(2027, 1, 5, 23, 0, 0, 0, core.KST)
	a.Now = func() time.Time { return now }
	for _, at := range []time.Time{
		time.Date(2027, 1, 1, 12, 0, 0, 0, core.KST),
		time.Date(2027, 1, 3, 0, 0, 0, 0, core.KST),
		time.Date(2027, 1, 3, 23, 59, 59, 0, core.KST),
		time.Date(2027, 1, 4, 0, 0, 0, 0, core.KST),
		// UTC로는 4일이지만 한국은 5일이다.
		time.Date(2027, 1, 5, 8, 0, 0, 0, core.KST),
	} {
		addCares(t, a, me, you, "hug", 2, at)
	}
	got := listBadges(t, a, me)
	if days, streak := badgeOf(t, got, "days").Count, badgeOf(t, got, "streak").Count; days != 4 || streak != 3 || got.Streak != 3 {
		t.Fatalf("돌본 날 4일, 가장 길게 3일, 지금 3일이어야 합니다: %d %d %d", days, streak, got.Streak)
	}
	now = time.Date(2027, 1, 6, 23, 59, 59, 0, core.KST)
	if got := listBadges(t, a, me); got.Streak != 3 {
		t.Fatalf("오늘이 가기 전에 끊긴 것으로 봤습니다: %d", got.Streak)
	}
	now = now.Add(time.Second)
	if got := listBadges(t, a, me); got.Streak != 0 || badgeOf(t, got, "streak").Count != 3 {
		t.Fatalf("하루를 거르면 지금 이어진 날만 0이 돼야 합니다: %d %d", got.Streak, badgeOf(t, got, "streak").Count)
	}
}

// 배지가 생기기 전에 쌓인 기록을 그대로 세고, 상대의 것과 섞지 않는다.
func TestBadgesCountWhatWasAlreadyDone(t *testing.T) {
	a := newDBApp(t)
	me, you := newTestCouple(t, a)
	now := time.Now()
	addCares(t, a, me, you, "feed", 120, now.Add(-time.Hour))
	addCares(t, a, me, you, "pat", 90, now.Add(-time.Hour))
	addCares(t, a, you, me, "pat", 400, now.Add(-time.Hour))
	execBadgeSQL(t, a, `update pet_cares set xp = 2100 where id = (select min(id) from pet_cares where to_user_id = $1)`, you.ID)
	execBadgeSQL(t, a, `insert into meet_finds (couple_id, item, first_user_id, first_at, last_at) select $1, unnest('{redApple,greenApple,goldenApple,conch,later}'::text[]), $2, now(), now()`, me.CoupleID, you.ID)
	execBadgeSQL(t, a, `insert into point_grants (user_id, amount, reason, day, note) select $1, 30, 'task', d, n from generate_series(1, 3) g, lateral (select current_date - g as d) days, unnest('{all,pat}'::text[]) n`, me.ID)
	execBadgeSQL(t, a, `insert into point_grants (user_id, amount, reason, day, note, created_at) values ($1, 30, 'task', current_date - 90, 'all', now() - interval '90 days')`, me.ID)
	execBadgeSQL(t, a, `insert into meet_talks (id, couple_id, user_id, body, created_at) select gen_random_uuid(), $1, u, '안녕', now() from unnest(array[$2, $2, $3]::uuid[]) u`, me.CoupleID, me.ID, you.ID)
	execBadgeSQL(t, a, `insert into character_items (user_id, bought_by, item, price) select $1, $2, unnest('{hat:cap,home:sofa,wall:pink,topcolor:red}'::text[]), 500`, you.ID, me.ID)

	got := listBadges(t, a, me)
	want := map[string]int{"feed": 120, "walk": 0, "pat": 90, "love": 0, "care": 210, "days": 1, "streak": 1, "level": 5, "venues": 0, "talks": 2, "finds": 4, "sets": 1, "tasks": 3, "games": 0, "wins": 0, "items": 3}
	if len(got.Badges) != len(want) {
		t.Fatalf("배지가 %d개입니다", len(got.Badges))
	}
	for id, count := range want {
		if badge := badgeOf(t, got, id); badge.Count != count || badge.Claimed != 0 {
			t.Errorf("%s: %d까지 했고 받은 것이 없어야 합니다: %+v", id, count, badge)
		}
	}
	// feed는 두 단계를 채웠어도 배지 하나다.
	if ready := readyOf(t, a, me); ready != 5 {
		t.Fatalf("바로 받을 배지는 feed, care, level, sets, tasks 다섯이어야 합니다: %d", ready)
	}
	before, _ := core.PointsOf(context.Background(), a.DB, me.ID)
	if got := claimBadge(t, a, me, ""); got.Earned != 2*petBadgeRewards[0]+petBadgeRewards[1]+3*petBadgeRewards[0] || got.Points != before+got.Earned || len(got.Got) != 5 {
		t.Fatalf("쌓인 기록으로 받은 것이 다릅니다: %+v", got)
	}
}

func TestBadgeClaimTakesEveryReachedTierOnce(t *testing.T) {
	a := newDBApp(t)
	me, you := newTestCouple(t, a)
	addCares(t, a, me, you, "love", 499, time.Now())
	got := claimBadge(t, a, me, "love")
	if got.Earned != petBadgeRewards[0] || len(got.Got) != 1 || got.Got[0].ID != "love" || got.Got[0].Tier != 1 {
		t.Fatalf("첫 단계만 받아야 합니다: %+v", got)
	}
	if badge := badgeOf(t, got.badgeState, "love"); badge.Claimed != 1 || badge.ClaimedAt == nil {
		t.Fatalf("받은 것이 답에 보이지 않습니다: %+v", badge)
	}
	if rec := call(a.HandleClaimPetBadges, me, `{"badge":"love"}`); rec.Code != http.StatusConflict {
		t.Fatalf("받은 단계를 또 받았습니다: %d %s", rec.Code, rec.Body)
	}
	addCares(t, a, me, you, "love", 2501, time.Now())
	if got := claimBadge(t, a, me, "love"); got.Earned != petBadgeRewards[1]+petBadgeRewards[2] || got.Got[0].Tier != 3 {
		t.Fatalf("남은 두 단계를 한 번에 받아야 합니다: %+v", got)
	}
	if rows, points := badgeGrants(t, a, me.ID); rows != 3 || points != petBadgeRewards[0]+petBadgeRewards[1]+petBadgeRewards[2] {
		t.Fatalf("단계마다 한 줄씩 남아야 합니다: %d줄 %d개", rows, points)
	}
	theirs := listBadges(t, a, you)
	if len(theirs.Partner) != 1 || theirs.Partner[0].ID != "love" || theirs.Partner[0].Tier != 3 || badgeOf(t, theirs, "love").Claimed != 0 {
		t.Fatalf("상대의 창에는 내가 받은 배지만 보여야 합니다: %+v", theirs)
	}
}

func TestBadgeClaimRejectsUnreached(t *testing.T) {
	a := newDBApp(t)
	me, you := newTestCouple(t, a)
	addCares(t, a, me, you, "feed", 9, time.Now())
	for body, want := range map[string]int{`{"badge":"feed"}`: http.StatusConflict, `{}`: http.StatusConflict, `{"badge":"nope"}`: http.StatusBadRequest} {
		if rec := call(a.HandleClaimPetBadges, me, body); rec.Code != want {
			t.Errorf("%s: %d %s", body, rec.Code, rec.Body)
		}
	}
	if rows, _ := badgeGrants(t, a, me.ID); rows != 0 {
		t.Fatalf("채우지 못한 단계의 실타래가 나갔습니다: %d줄", rows)
	}
}

func TestBadgeClaimSurvivesARace(t *testing.T) {
	a := newDBApp(t)
	me, you := newTestCouple(t, a)
	addCares(t, a, me, you, "feed", 100, time.Now())
	var wg sync.WaitGroup
	for i := range 8 {
		body := []string{`{"badge":"feed"}`, `{}`}[i%2]
		wg.Go(func() {
			if rec := call(a.HandleClaimPetBadges, me, body); rec.Code != http.StatusOK && rec.Code != http.StatusConflict {
				t.Errorf("%s: %d %s", body, rec.Code, rec.Body)
			}
		})
	}
	wg.Wait()
	if rows, points := badgeGrants(t, a, me.ID); rows != 2 || points != petBadgeRewards[0]+petBadgeRewards[1] {
		t.Fatalf("두 단계를 한 번씩만 받아야 합니다: %d줄 %d개", rows, points)
	}
}

func TestBadgeReadyFollowsCare(t *testing.T) {
	a := newDBApp(t)
	me, you := newTestCouple(t, a)
	addCares(t, a, me, you, "love", 48, time.Now().Add(-time.Minute))
	care := func() int {
		return decodeOK[struct{ BadgesReady int }](t, call(a.HandlePetCare, me, `{"action":"love"}`)).BadgesReady
	}
	if first, second := care(), care(); first != 0 || second != 1 {
		t.Fatalf("50번째에 받을 배지가 하나 생겨야 합니다: %d %d", first, second)
	}
	claimBadge(t, a, me, "love")
	if ready := readyOf(t, a, me); ready != 0 {
		t.Fatalf("받은 뒤에도 %d개가 남았습니다", ready)
	}
}

func deedsOf(t *testing.T, a *Service, u core.User) (games, wins int) {
	t.Helper()
	state := listBadges(t, a, u)
	return badgeOf(t, state, "games").Count, badgeOf(t, state, "wins").Count
}

func TestBadgeCountsSoloGames(t *testing.T) {
	a := newDBApp(t)
	me, you := newTestCouple(t, a)
	won := 0
	for n := range 4 {
		if got := playSolo(t, a, me); got.Game.Winner == got.Game.Me {
			won++
		}
		playGame(t, a, me, `{"do":"bot"}`)
		if games, wins := deedsOf(t, a, me); games != n+1 || wins != won {
			t.Fatalf("%d판 가운데 %d판을 이겼는데 %d판, %d판으로 셌습니다", n+1, won, games, wins)
		}
	}
	playGame(t, a, me, `{"do":"solo","kind":"four"}`)
	playGame(t, a, me, `{"do":"quit"}`)
	if games, _ := deedsOf(t, a, me); games != 4 {
		t.Fatalf("그만둔 판을 셌습니다: %d", games)
	}
	if games, wins := deedsOf(t, a, you); games != 0 || wins != 0 {
		t.Fatalf("혼자 한 판을 상대에게도 셌습니다: %d %d", games, wins)
	}
}

func TestBadgeCountsSharedGameForBoth(t *testing.T) {
	a := newDBApp(t)
	me, you := newTestCouple(t, a)
	first, second := startTogether(t, a, me, you)
	for n := range fourRun {
		playGame(t, a, first, `{"do":"move","at":0}`)
		if n < fourRun-1 {
			playGame(t, a, second, `{"do":"move","at":1}`)
		}
	}
	for u, want := range map[*core.User]int{&first: 1, &second: 0} {
		if games, wins := deedsOf(t, a, *u); games != 1 || wins != want {
			t.Fatalf("한 판을 하고 %d판을 이겨야 합니다: %d %d", want, games, wins)
		}
	}
}

// 마지막 카드를 뒤집은 사람이 진 판처럼, 둔 사람과 이긴 사람이 다를 수 있다.
func TestBadgeCountsWinForTheWinner(t *testing.T) {
	a := newDBApp(t)
	me, you := newTestCouple(t, a)
	for winner, want := range map[int][2]int{0: {0, 0}, 1: {1, 0}, 2: {0, 1}} {
		execBadgeSQL(t, a, `delete from pet_deeds`)
		for _, u := range []core.User{me, you} {
			a.countGame(context.Background(), u.ID, me.ID, &minigameState{Me: 1, Winner: winner})
		}
		_, mine := deedsOf(t, a, me)
		_, yours := deedsOf(t, a, you)
		if [2]int{mine, yours} != want {
			t.Errorf("%d번이 이긴 판을 %v로 셌습니다", winner, [2]int{mine, yours})
		}
	}
}

func TestBadgeCountsOutdoorVenues(t *testing.T) {
	a := newDBApp(t)
	me, you := newTestCouple(t, a)
	for _, venue := range []string{"myHome", "partnerHome", "ourRoom", "park", "park", "beach", "park"} {
		decodeOK[meetReply](t, call(a.HandleMeetBeat, me, fmt.Sprintf(`{"v":%q,"x":10,"g":700}`, venue)))
	}
	if got := badgeOf(t, listBadges(t, a, me), "venues").Count; got != 2 {
		t.Fatalf("공원과 바닷가 두 곳이어야 합니다: %d", got)
	}
	if got := badgeOf(t, listBadges(t, a, you), "venues").Count; got != 0 {
		t.Fatalf("가지 않은 상대에게도 셌습니다: %d", got)
	}
}
