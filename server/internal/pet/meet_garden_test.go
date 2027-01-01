package pet

import (
	"context"
	"fmt"
	"net/http"
	"net/http/httptest"
	"slices"
	"sync"
	"testing"
	"time"

	"thread-of-destiny/server/internal/core"
	"thread-of-destiny/server/internal/httpx"
)

type gardenAnswer struct {
	gardenState
	Points int       `json:"points"`
	Task   *taskNews `json:"task"`
}

func gardenOf(t *testing.T, a *Service, u core.User) gardenState {
	t.Helper()
	return decodeOK[gardenState](t, call(a.HandleGetGarden, u, ""))
}

func water(t *testing.T, a *Service, u core.User) gardenAnswer {
	t.Helper()
	return decodeOK[gardenAnswer](t, call(a.HandleWaterGarden, u, ""))
}

func harvest(t *testing.T, a *Service, u core.User, round int) gardenAnswer {
	t.Helper()
	return decodeOK[gardenAnswer](t, call(a.HandleHarvestGarden, u, fmt.Sprintf(`{"round":%d}`, round)))
}

// growTo는 지금 심긴 것을 물을 주지 않고 growth까지 키운다.
func growTo(t *testing.T, a *Service, u core.User, plant string, growth int) {
	t.Helper()
	if _, err := a.DB.Exec(context.Background(), `insert into meet_gardens (couple_id, plant, growth) values ($1, $2, $3)
		on conflict (couple_id) do update set plant = excluded.plant, growth = excluded.growth`, u.CoupleID, plant, growth); err != nil {
		t.Fatal(err)
	}
}

// harvestedBefore는 커플이 plants를 차례로 거둔 적이 있게 한다.
func harvestedBefore(t *testing.T, a *Service, u core.User, plants ...string) {
	t.Helper()
	for _, plant := range plants {
		if _, err := a.DB.Exec(context.Background(), `with bed as (
				insert into meet_gardens (couple_id, plant, round) values ($1, $2, 2) on conflict (couple_id) do update set round = meet_gardens.round + 1 returning round)
			insert into meet_harvests (couple_id, round, plant, user_id, harvested_at) select $1, round - 1, $2, $3, now() from bed`, u.CoupleID, plant, u.ID); err != nil {
			t.Fatal(err)
		}
	}
}

// clockAt은 a의 시계를 start에 세우고, 시계를 옮기는 함수를 준다. 뒤에서 도는 알림도 시계를 읽어서 다 끝난 뒤에 옮긴다.
func clockAt(a *Service, start time.Time) (move func(time.Duration)) {
	now := start
	a.Now = func() time.Time { return now }
	return func(by time.Duration) {
		a.Notifying.Wait()
		now = now.Add(by)
	}
}

func wantCode(t *testing.T, h httpx.Handler, u core.User, body string, code int) {
	t.Helper()
	if rec := call(h, u, body); rec.Code != code {
		t.Fatalf("%s: %d %s, 기대 %d", body, rec.Code, rec.Body, code)
	}
}

func TestGardenPlantsAreSound(t *testing.T) {
	if gardenPlants[0].opensAt != 0 {
		t.Error("첫 씨앗은 처음부터 심을 수 있어야 합니다")
	}
	for i, p := range gardenPlants {
		if p.goal < 1 || p.points < 1 {
			t.Errorf("%s의 물이나 보상이 없습니다: %+v", p.id, p)
		}
		if i > 0 && p.opensAt < gardenPlants[i-1].opensAt {
			t.Errorf("%s가 앞의 것보다 먼저 열립니다", p.id)
		}
	}
	spot := toyTasks[slices.IndexFunc(toyTasks, func(s taskSpot) bool { return s.venue == gardenVenue })]
	if !slices.ContainsFunc(spot.toys, func(toys []string) bool { return slices.Equal(toys, []string{gardenToy}) }) {
		t.Errorf("%s의 할 일에 %s가 없습니다", gardenVenue, gardenToy)
	}
}

func TestGardenStartsWithASeed(t *testing.T) {
	a := newDBApp(t)
	me, _ := newTestCouple(t, a)
	got := gardenOf(t, a, me)
	if got.Round != 1 || got.Plant != gardenPlants[0].id || got.Growth != 0 || got.Watered.Mine || got.Watered.Partner || got.Last != nil || got.Bonus != gardenTogether || len(got.Plants) != len(gardenPlants) {
		t.Fatalf("처음에는 첫 씨앗이 심겨 있어야 합니다: %+v", got)
	}
}

func TestWaterOnceADayEach(t *testing.T) {
	a := newDBApp(t)
	me, you := newTestCouple(t, a)
	growTo(t, a, me, "pumpkin", 0)
	move := clockAt(a, time.Date(2027, 1, 1, 23, 59, 0, 0, core.KST))

	// 두 기기에서 한꺼번에 눌러도 한 번만 자란다.
	codes := make([]int, 8)
	var wg sync.WaitGroup
	for i := range codes {
		wg.Go(func() { codes[i] = call(a.HandleWaterGarden, me, "").Code })
	}
	wg.Wait()
	slices.Sort(codes)
	if codes[0] != http.StatusOK || codes[1] != http.StatusConflict || codes[len(codes)-1] != http.StatusConflict {
		t.Fatalf("한 번만 받아야 합니다: %v", codes)
	}
	if got := gardenOf(t, a, me); got.Growth != 1 || !got.Watered.Mine || got.Watered.Partner || got.Day != "2027-01-01" {
		t.Fatalf("한 번 준 만큼만 자라야 합니다: %+v", got)
	}
	if got := gardenOf(t, a, you); got.Watered.Mine || !got.Watered.Partner {
		t.Fatalf("상대에게는 상대가 준 것으로 보여야 합니다: %+v", got.Watered)
	}
	// 같은 날 둘이 다 주면 덤으로 더 자란다.
	if got := water(t, a, you); got.Growth != 2+gardenTogether || !got.Watered.Mine || !got.Watered.Partner {
		t.Fatalf("둘이 다 준 날의 덤이 없습니다: %+v", got)
	}
	wantCode(t, a.HandleWaterGarden, you, "", http.StatusConflict)

	// 한국 날짜가 바뀌면 다시 줄 수 있고, 어제 상대가 준 것은 오늘의 덤이 되지 않는다.
	move(time.Minute)
	if got := gardenOf(t, a, me); got.Watered.Mine || got.Watered.Partner || got.Day != "2027-01-02" {
		t.Fatalf("날이 바뀌면 아무도 안 준 것이어야 합니다: %+v", got)
	}
	if got := water(t, a, me); got.Growth != 3+gardenTogether {
		t.Fatalf("혼자 준 날에는 덤이 없어야 합니다: %d", got.Growth)
	}
	// 며칠을 쉬어도 줄지 않는다.
	move(10 * 24 * time.Hour)
	if got := gardenOf(t, a, me); got.Growth != 3+gardenTogether {
		t.Fatalf("쉬는 동안 바뀌었습니다: %+v", got)
	}
}

// 자정 앞에 보낸 물이 자정 뒤에 준 물보다 늦게 처리돼도, 오늘 준 것이 어제로 되돌아가서 또 줄 수 있게 되면 안 된다.
func TestLateWaterFromYesterdayIsRefused(t *testing.T) {
	a := newDBApp(t)
	me, _ := newTestCouple(t, a)
	growTo(t, a, me, "pumpkin", 0)
	move := clockAt(a, time.Date(2027, 1, 2, 0, 0, 0, 0, core.KST))
	water(t, a, me)
	move(-time.Millisecond)
	wantCode(t, a.HandleWaterGarden, me, "", http.StatusConflict)
	move(time.Minute)
	wantCode(t, a.HandleWaterGarden, me, "", http.StatusConflict)
	if got := gardenOf(t, a, me); got.Growth != 1 || !got.Watered.Mine {
		t.Fatalf("오늘 준 한 번만 남아야 합니다: %+v", got)
	}
}

func TestBothWaterAtTheSameTime(t *testing.T) {
	a := newDBApp(t)
	me, you := newTestCouple(t, a)
	growTo(t, a, me, "pumpkin", 0)
	var wg sync.WaitGroup
	for _, u := range []core.User{me, you} {
		wg.Go(func() {
			if rec := call(a.HandleWaterGarden, u, ""); rec.Code != http.StatusOK {
				t.Errorf("%d %s", rec.Code, rec.Body)
			}
		})
	}
	wg.Wait()
	// 서로의 물을 못 보고 둘 다 덤 없이 자라면 안 된다.
	if got := gardenOf(t, a, me).Growth; got != 2+gardenTogether {
		t.Fatalf("같은 때 준 물이 %d만큼만 자랐습니다", got)
	}
}

func TestGrownPlantNotifiesAwayPartnerOnce(t *testing.T) {
	a := newDBApp(t)
	me, you := newTestCouple(t, a)
	move := clockAt(a, time.Date(2027, 1, 1, 12, 0, 0, 0, core.KST))
	goal := gardenPlants[0].goal
	growTo(t, a, me, gardenPlants[0].id, goal-2)
	water(t, a, me)
	if notes := inboxOf(t, a, you.ID); len(notes) != 0 {
		t.Fatalf("물을 줄 때마다 알리면 안 됩니다: %v", notes)
	}
	// 덤까지 더하면 넘치지만 다 자란 데서 멈춘다.
	if got := water(t, a, you); got.Growth != goal {
		t.Fatalf("다 자란 뒤에도 더 자랐습니다: %d", got.Growth)
	}
	want := testNote{core.PushPet, you.Nickname + "님이 물을 줘서 텃밭이 다 자랐어요. 목장에서 거둘 수 있어요", "/gifts/pet/meet?at=farm"}
	if notes := inboxOf(t, a, me.ID); len(notes) != 1 || notes[0] != want {
		t.Fatalf("다 자란 것을 한 번 알려야 합니다: %v", notes)
	}
	move(24 * time.Hour)
	wantCode(t, a.HandleWaterGarden, you, "", http.StatusConflict)
	if notes := inboxOf(t, a, me.ID); len(notes) != 1 {
		t.Fatalf("다 자란 것을 또 알렸습니다: %v", notes)
	}

	// 만나기에 들어와 있으면 화면에서 보여서 알리지 않는다.
	growTo(t, a, me, gardenPlants[0].id, goal-1)
	if rec := call(a.HandleMeetBeat, me, `{"v":"park","x":100,"g":700}`); rec.Code != http.StatusOK {
		t.Fatalf("%d %s", rec.Code, rec.Body)
	}
	water(t, a, you)
	if notes := inboxOf(t, a, me.ID); len(notes) != 1 {
		t.Fatalf("만나기에 있는 상대에게 알렸습니다: %v", notes)
	}
}

func TestHarvestPaysBothOnce(t *testing.T) {
	a := newDBApp(t)
	me, you := newTestCouple(t, a)
	now := time.Date(2027, 1, 1, 12, 0, 0, 0, core.KST)
	a.Now = func() time.Time { return now }
	plant := gardenPlants[0]
	growTo(t, a, me, plant.id, plant.goal-1)
	wantCode(t, a.HandleHarvestGarden, me, `{"round":1}`, http.StatusConflict)
	growTo(t, a, me, plant.id, plant.goal)
	before := map[string]int{}
	for _, u := range []core.User{me, you} {
		points, err := core.PointsOf(context.Background(), a.DB, u.ID)
		if err != nil {
			t.Fatal(err)
		}
		before[u.ID] = points
	}

	// 둘이 같은 때 거둬도 한 번만 거둔다.
	codes := make([]int, 6)
	var wg sync.WaitGroup
	for i := range codes {
		u := []core.User{me, you}[i%2]
		wg.Go(func() { codes[i] = call(a.HandleHarvestGarden, u, `{"round":1}`).Code })
	}
	wg.Wait()
	slices.Sort(codes)
	if codes[0] != http.StatusOK || codes[1] != http.StatusConflict {
		t.Fatalf("한 번만 거둬야 합니다: %v", codes)
	}
	for _, u := range []core.User{me, you} {
		points, err := core.PointsOf(context.Background(), a.DB, u.ID)
		if err != nil || points != before[u.ID]+plant.points {
			t.Errorf("%s의 실타래가 %d에서 %d가 됐습니다. %d개를 받아야 합니다: %v", u.Nickname, before[u.ID], points, plant.points, err)
		}
	}
	mine, yours := gardenOf(t, a, me), gardenOf(t, a, you)
	if mine.Round != 2 || mine.Growth != 0 || mine.Plants[0].Count != 1 || mine.Last == nil || mine.Last.Plant != plant.id || !mine.Last.At.Equal(now) || mine.Last.Mine == yours.Last.Mine {
		t.Fatalf("거둔 기록이 다릅니다: %+v %+v", mine, yours.Last)
	}
	// 비어 있지 않게 아직 안 키운 씨앗이 심긴다.
	if mine.Plant != gardenPlants[1].id {
		t.Fatalf("다음 씨앗이 %s입니다", mine.Plant)
	}
	// 거둔 사람은 늘어난 실타래를 답에서 바로 안다.
	growTo(t, a, me, plant.id, plant.goal)
	if got := harvest(t, a, me, 2); got.Points != before[me.ID]+2*plant.points || !got.Last.Mine {
		t.Fatalf("답의 실타래가 다릅니다: %+v", got)
	}
}

func TestSeedsOpenByHarvests(t *testing.T) {
	a := newDBApp(t)
	me, you := newTestCouple(t, a)
	pick := func(round int, plant string) string { return fmt.Sprintf(`{"round":%d,"plant":%q}`, round, plant) }
	carrot, _ := gardenPlantOf("carrot")
	wantCode(t, a.HandlePickSeed, me, pick(1, "rose"), http.StatusBadRequest)
	wantCode(t, a.HandlePickSeed, me, pick(1, carrot.id), http.StatusConflict)
	if got := decodeOK[gardenState](t, call(a.HandlePickSeed, me, pick(1, "strawberry"))); got.Plant != "strawberry" {
		t.Fatalf("고른 씨앗이 심기지 않았습니다: %+v", got)
	}
	// 한 번이라도 물을 주면 누구도 바꾸지 못한다.
	water(t, a, you)
	wantCode(t, a.HandlePickSeed, me, pick(1, "tulip"), http.StatusConflict)

	harvestedBefore(t, a, me, slices.Repeat([]string{"tulip"}, carrot.opensAt)...)
	growTo(t, a, me, "tulip", 0)
	round := gardenOf(t, a, me).Round
	// 거두기 전의 화면에서 고른 것은 받지 않는다.
	wantCode(t, a.HandlePickSeed, me, pick(round-1, carrot.id), http.StatusConflict)
	if got := decodeOK[gardenState](t, call(a.HandlePickSeed, you, pick(round, carrot.id))); got.Plant != carrot.id {
		t.Fatalf("%d번 거뒀으면 심을 수 있어야 합니다: %+v", carrot.opensAt, got)
	}
}

func TestNextSeedIsTheLeastGrown(t *testing.T) {
	for _, c := range []struct {
		counts harvestCounts
		want   string
	}{
		{harvestCounts{}, "tulip"},
		{harvestCounts{"tulip": 1}, "tomato"},
		{harvestCounts{"tomato": 1}, "tulip"},
		{harvestCounts{"tulip": 1, "tomato": 1}, "strawberry"},
		// 막 열린 씨앗은 아직 거둔 적이 없어서 먼저 나온다.
		{harvestCounts{"tulip": 1, "tomato": 1, "strawberry": 1}, "carrot"},
		{harvestCounts{"tulip": 2, "tomato": 2, "strawberry": 1, "carrot": 1, "sunflower": 1, "pumpkin": 1}, "strawberry"},
	} {
		if got := c.counts.nextSeed(); got != c.want {
			t.Errorf("%v 다음에 %s가 심겼습니다. %s여야 합니다", c.counts, got, c.want)
		}
	}
}

func TestGardenTaskIsAlwaysPossible(t *testing.T) {
	sprout := petTask{Kind: taskToy, Venue: gardenVenue, Toy: gardenToy, Goal: 1, toys: []string{gardenToy}}
	plant := gardenPlants[0]
	oldScreen := `{"kind":"toy","venue":"` + gardenVenue + `","toy":"` + gardenToy + `"}`
	isDone := func(task *taskNews) bool {
		return task != nil && task.Done != nil && task.Done.Toy == gardenToy && task.Earned == taskPoints
	}
	for name, run := range map[string]func(t *testing.T, a *Service, me, you core.User){
		"물을 줬을 때": func(t *testing.T, a *Service, me, _ core.User) {
			if got := water(t, a, me); !isDone(got.Task) {
				t.Errorf("물을 줬는데 끝나지 않았습니다: %+v", got.Task)
			}
		},
		"거두기만 남았을 때": func(t *testing.T, a *Service, me, _ core.User) {
			growTo(t, a, me, plant.id, plant.goal)
			wantCode(t, a.HandleWaterGarden, me, "", http.StatusConflict)
			if got := harvest(t, a, me, 1); !isDone(got.Task) {
				t.Errorf("거뒀는데 끝나지 않았습니다: %+v", got.Task)
			}
		},
		"상대가 오늘 다 키워서 거뒀을 때": func(t *testing.T, a *Service, me, you core.User) {
			growTo(t, a, me, plant.id, plant.goal-1)
			water(t, a, you)
			harvest(t, a, you, 1)
			if got := water(t, a, me); !isDone(got.Task) {
				t.Errorf("새로 심은 것에 물을 줬는데 끝나지 않았습니다: %+v", got.Task)
			}
		},
		"내가 물을 준 뒤 거두기까지 했을 때": func(t *testing.T, a *Service, me, _ core.User) {
			growTo(t, a, me, plant.id, plant.goal-1)
			water(t, a, me)
			if got := harvest(t, a, me, 1); got.Task != nil {
				t.Errorf("끝난 할 일을 또 셌습니다: %+v", got.Task)
			}
		},
		"예전 화면이 먼저 알렸을 때": func(t *testing.T, a *Service, me, _ core.User) {
			tell(t, a, me, oldScreen)
			if got := water(t, a, me); got.Task != nil {
				t.Errorf("끝난 할 일을 또 셌습니다: %+v", got.Task)
			}
		},
	} {
		t.Run(name, func(t *testing.T) {
			a := newDBApp(t)
			me, you := newTestCouple(t, a)
			fixTasks(a, careTasks[0], sprout, otherTasks[0])
			run(t, a, me, you)
			// 새로 고치지 않은 예전 화면이 물을 줬다고 알려도 더 주지 않는다.
			tell(t, a, me, oldScreen)
			if rows, points := earnedOf(t, a, me.ID); rows != 1 || points != taskPoints {
				t.Errorf("보상이 한 번만 나가야 합니다: %d줄 %d개", rows, points)
			}
		})
	}
}

// 연결 끊기는 두 사람의 행을 잠근 뒤에 텃밭을 지운다. 텃밭을 먼저 잠근 채 사람의 행을 기다리면 서로 기다리다 한쪽이 실패한다.
func TestGardenWaitsForPeopleBeforeLocking(t *testing.T) {
	for name, c := range map[string]struct {
		growth int
		run    func(a *Service, u core.User) *httptest.ResponseRecorder
	}{
		"물 주기": {0, func(a *Service, u core.User) *httptest.ResponseRecorder { return call(a.HandleWaterGarden, u, "") }},
		"거두기": {gardenPlants[0].goal, func(a *Service, u core.User) *httptest.ResponseRecorder {
			return call(a.HandleHarvestGarden, u, `{"round":1}`)
		}},
	} {
		t.Run(name, func(t *testing.T) {
			ctx := context.Background()
			a := newDBApp(t)
			me, _ := newTestCouple(t, a)
			growTo(t, a, me, gardenPlants[0].id, c.growth)
			unlink, err := a.DB.Begin(ctx)
			if err != nil {
				t.Fatal(err)
			}
			defer unlink.Rollback(ctx)
			if _, err := unlink.Exec(ctx, `select 1 from users where couple_id = $1 order by id for update`, me.CoupleID); err != nil {
				t.Fatal(err)
			}
			done := make(chan *httptest.ResponseRecorder, 1)
			go func() { done <- c.run(a, me) }()
			waitForLock(t, a)
			_, err = unlink.Exec(ctx, `select 1 from meet_gardens where couple_id = $1 for update nowait`, me.CoupleID)
			unlink.Rollback(ctx)
			rec := <-done
			if err != nil {
				t.Errorf("사람의 행을 기다리면서 텃밭을 잠갔습니다: %v", err)
			}
			if rec.Code != http.StatusOK {
				t.Errorf("잠금이 풀리면 되어야 합니다: %d %s", rec.Code, rec.Body)
			}
		})
	}
}

// waitForLock은 a의 DB에서 누군가 잠금을 기다리기 시작할 때까지 기다린다.
func waitForLock(t *testing.T, a *Service) {
	t.Helper()
	for range 200 {
		var isWaiting bool
		if err := a.DB.QueryRow(context.Background(), `select exists (select 1 from pg_stat_activity where datname = current_database() and wait_event_type = 'Lock')`).Scan(&isWaiting); err != nil {
			t.Fatal(err)
		}
		if isWaiting {
			return
		}
		time.Sleep(10 * time.Millisecond)
	}
	t.Fatal("잠금을 기다리는 요청이 없습니다")
}

// 탈퇴도 연결을 끊는 것처럼 couples부터 지운다(account/users.go).
func TestGardenGoesWithCouple(t *testing.T) {
	ctx := context.Background()
	a := newDBApp(t)
	me, you := newTestCouple(t, a)
	growTo(t, a, me, gardenPlants[0].id, gardenPlants[0].goal)
	harvest(t, a, me, 1)
	water(t, a, you)
	tables := []string{"meet_gardens", "meet_garden_waters", "meet_harvests"}
	left := func(table string) (count int) {
		if err := a.DB.QueryRow(ctx, `select count(*) from `+table).Scan(&count); err != nil {
			t.Fatal(err)
		}
		return count
	}
	for _, table := range tables {
		if left(table) == 0 {
			t.Fatalf("%s에 기록이 없어서 지워지는지 볼 수 없습니다", table)
		}
	}
	if _, err := a.DB.Exec(ctx, `delete from couples where id = $1`, me.CoupleID); err != nil {
		t.Fatal(err)
	}
	for _, table := range tables {
		if count := left(table); count != 0 {
			t.Errorf("연결을 끊었는데 %s가 %d줄 남았습니다", table, count)
		}
	}
}
