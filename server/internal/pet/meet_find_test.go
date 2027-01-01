package pet

import (
	"context"
	"net/http"
	"slices"
	"sync"
	"testing"
	"time"

	"thread-of-destiny/server/internal/core"
	"thread-of-destiny/server/internal/ratelimit"
)

// rolls는 등급을 뽑는 난수가 차례로 tiers를 내게 한다. 등급 안에서는 늘 첫 번째가 나온다.
func rolls(tiers ...int) func(int) int {
	var mu sync.Mutex
	return func(n int) int {
		if n != 100 {
			return 0
		}
		mu.Lock()
		defer mu.Unlock()
		next := tiers[0]
		tiers = tiers[1:]
		return next
	}
}

func listFinds(t *testing.T, a *Service, u core.User) []meetFind {
	t.Helper()
	return decodeOK[struct{ Finds []meetFind }](t, call(a.HandleListMeetFinds, u, "")).Finds
}

func find(t *testing.T, a *Service, u core.User, venue, toy string) meetFound {
	t.Helper()
	return decodeOK[meetFound](t, call(a.HandleMeetFind, u, `{"venue":"`+venue+`","toy":"`+toy+`"}`))
}

func TestFindTableIsSound(t *testing.T) {
	total := 0
	for _, tier := range findTierOrder {
		total += findTiers[tier].percent
	}
	if total != 100 || len(findTierOrder) != len(findTiers) {
		t.Fatalf("등급의 확률을 더하면 %d입니다", total)
	}
	var seen []string
	for _, kind := range findKinds {
		if !slices.Contains(meetVenues, kind.venue) {
			t.Errorf("모르는 장소입니다: %s", kind.venue)
		}
		for _, tier := range findTierOrder {
			if !slices.ContainsFunc(kind.items, func(item findItem) bool { return item.tier == tier }) {
				t.Errorf("%s에 %s 등급이 없습니다", kind.venue, tier)
			}
		}
		for _, id := range kind.ids() {
			if slices.Contains(seen, id) {
				t.Errorf("%s가 두 번 있습니다", id)
			}
			seen = append(seen, id)
		}
	}
}

func TestFindPickFollowsTiers(t *testing.T) {
	kind, _ := findKindOf("beach", "shellB")
	for roll, want := range map[int]string{0: "whiteShell", 69: "whiteShell", 70: "conch", 94: "conch", 95: "pearlShell", 99: "pearlShell"} {
		if got := kind.pick(rolls(roll)); got.id != want {
			t.Errorf("%d: %s가 나왔습니다. %s여야 합니다", roll, got.id, want)
		}
	}
	second := kind.pick(func(n int) int { return min(n-1, 1) })
	if second.id != "pinkShell" {
		t.Errorf("같은 등급의 두 번째가 나오지 않았습니다: %s", second.id)
	}
}

func TestFindRewardsOnlyTheFirst(t *testing.T) {
	a := newDBApp(t)
	me, you := newTestCouple(t, a)
	if got := listFinds(t, a, me); got == nil || len(got) != 0 {
		t.Fatalf("아직 찾은 것이 없어야 합니다: %+v", got)
	}
	a.findIntN = rolls(0, 10, 95)
	if got := find(t, a, me, "beach", "shellA"); got != (meetFound{Item: "whiteShell", Count: 1, IsNew: true, Reward: 10, Points: 10}) {
		t.Fatalf("처음 찾은 것이 다릅니다: %+v", got)
	}
	if got := find(t, a, you, "beach", "shellC"); got != (meetFound{Item: "whiteShell", Count: 2}) {
		t.Fatalf("상대가 다시 찾은 것에는 보상이 없어야 합니다: %+v", got)
	}
	if got := find(t, a, you, "lake", "fish"); got != (meetFound{Item: "goldenCarp", Count: 1, IsNew: true, Reward: 100, Points: 100}) {
		t.Fatalf("드문 것의 보상이 다릅니다: %+v", got)
	}
	for u, mine := range map[*core.User][]bool{&me: {true, false}, &you: {false, true}} {
		got := listFinds(t, a, *u)
		if len(got) != 2 || got[0].Item != "whiteShell" || got[0].Count != 2 || got[0].Mine != mine[0] || got[1].Item != "goldenCarp" || got[1].Mine != mine[1] {
			t.Errorf("%s가 보는 줍도감이 다릅니다: %+v", u.Nickname, got)
		}
	}
	var note string
	if err := a.DB.QueryRow(context.Background(), `select note from point_grants where user_id = $1 and reason = 'find'`, me.ID).Scan(&note); err != nil || note != "whiteShell" {
		t.Fatalf("실타래 내역에 찾은 것이 없습니다: %q %v", note, err)
	}
}

func TestFindRewardsTheWholeSetOnce(t *testing.T) {
	a := newDBApp(t)
	me, _ := newTestCouple(t, a)
	a.findIntN = rolls(0, 70, 95, 95)
	for i, want := range []meetFound{
		{Item: "redApple", Count: 1, IsNew: true, Reward: 10, Points: 10},
		{Item: "greenApple", Count: 1, IsNew: true, Reward: 30, Points: 40},
		{Item: "goldenApple", Count: 1, IsNew: true, IsSetDone: true, Reward: 250, Points: 290},
		{Item: "goldenApple", Count: 2, Points: 290},
	} {
		if got := find(t, a, me, "farm", "apple"); got != want {
			t.Fatalf("%d번째: %+v, %+v여야 합니다", i+1, got, want)
		}
	}
}

func TestFindSetBonusSurvivesARace(t *testing.T) {
	a := newDBApp(t)
	me, you := newTestCouple(t, a)
	a.findIntN = rolls(0, 70, 95)
	find(t, a, me, "farm", "apple")
	done := make(chan bool, 2)
	for _, u := range []core.User{me, you} {
		go func() {
			var got meetFound
			defer func() { done <- got.IsSetDone }()
			got = find(t, a, u, "farm", "apple")
		}()
	}
	if first, second := <-done, <-done; first == second {
		t.Fatalf("다 모은 보상은 한 사람만 받아야 합니다: %v %v", first, second)
	}
}

func TestFindRejectsBadInput(t *testing.T) {
	a := newDBApp(t)
	me, _ := newTestCouple(t, a)
	for _, body := range []string{`{"venue":"beach","toy":"castle"}`, `{"venue":"lake","toy":"shellA"}`, `{"venue":"myHome","toy":"fish"}`, `{}`} {
		if rec := call(a.HandleMeetFind, me, body); rec.Code != http.StatusBadRequest {
			t.Errorf("%s: %d %s", body, rec.Code, rec.Body)
		}
	}
}

func TestFindIsLimitedPerPerson(t *testing.T) {
	a := newDBApp(t)
	me, you := newTestCouple(t, a)
	a.MeetFindLimiter = ratelimit.New(1, MeetFindGap)
	now := time.Date(2026, 12, 31, 12, 0, 0, 0, time.UTC)
	a.Now = func() time.Time { return now }
	find(t, a, me, "lake", "fish")
	now = now.Add(MeetFindGap - time.Millisecond)
	if rec := call(a.HandleMeetFind, me, `{"venue":"lake","toy":"fish"}`); rec.Code != http.StatusTooManyRequests {
		t.Fatalf("너무 빨리 다시 찾았습니다: %d %s", rec.Code, rec.Body)
	}
	find(t, a, you, "lake", "fish")
	now = now.Add(time.Millisecond)
	find(t, a, me, "lake", "fish")
}

func TestFindsGoWithCouple(t *testing.T) {
	a := newDBApp(t)
	me, _ := newTestCouple(t, a)
	find(t, a, me, "market", "claw")
	ctx := context.Background()
	if _, err := a.DB.Exec(ctx, `delete from couples where id = $1`, me.CoupleID); err != nil {
		t.Fatal(err)
	}
	var left int
	if err := a.DB.QueryRow(ctx, `select count(*) from meet_finds`).Scan(&left); err != nil || left != 0 {
		t.Fatalf("연결을 끊은 뒤에 찾은 것이 남았습니다: %d %v", left, err)
	}
}
