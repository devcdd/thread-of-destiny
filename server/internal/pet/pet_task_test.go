package pet

import (
	"context"
	"encoding/json"
	"fmt"
	"net/http"
	"net/http/httptest"
	"slices"
	"strings"
	"sync"
	"testing"
	"time"

	"thread-of-destiny/server/internal/core"
)

const taskTester = "5f0c1f0e-0000-4000-8000-000000000001"

var bellTask = petTask{Kind: taskToy, Venue: "lookout", Toy: "bell", Goal: 1, toys: []string{"bell"}}

// fixTasks는 날짜와 사람을 가리지 않고 늘 같은 할 일이 나오게 한다.
func fixTasks(a *Service, tasks ...petTask) {
	a.pickTasks = func(string, core.Day) []petTask { return tasks }
}

func listTasks(t *testing.T, a *Service, u core.User) taskState {
	t.Helper()
	return decodeOK[taskState](t, call(a.HandleListPetTasks, u, ""))
}

func countsOf(s taskState) []int {
	var counts []int
	for _, task := range s.Tasks {
		counts = append(counts, task.Count)
	}
	return counts
}

func tell(t *testing.T, a *Service, u core.User, body string) taskNews {
	t.Helper()
	return decodeOK[taskNews](t, call(a.HandleTellPetTask, u, body))
}

const ringBell = `{"kind":"toy","venue":"lookout","toy":"bell"}`

// earnedOf는 userID가 할 일로 받은 줄 수와 실타래다.
func earnedOf(t *testing.T, a *Service, userID string) (rows, points int) {
	t.Helper()
	if err := a.DB.QueryRow(context.Background(), `select count(*), coalesce(sum(amount), 0) from point_grants where user_id = $1 and reason = 'task'`, userID).Scan(&rows, &points); err != nil {
		t.Fatal(err)
	}
	return rows, points
}

func TestTaskTableIsSound(t *testing.T) {
	for name, size := range map[string]int{"돌보기": len(careTasks), "놀 것": len(toyTasks), "그 밖의 것": len(otherTasks)} {
		if size < 3 {
			t.Errorf("%s이 %d가지뿐이라 이틀 잇달아 같은 것이 나올 수 있습니다", name, size)
		}
	}
	for _, task := range careTasks {
		if wait, ok := petActions[task.Kind]; !ok || wait > 0 {
			t.Errorf("%s는 언제든 할 수 있는 돌보기가 아닙니다", task.Kind)
		}
	}
	for _, task := range slices.Concat(careTasks, otherTasks) {
		if task.Goal < 1 {
			t.Errorf("%s를 몇 번 해야 하는지 없습니다", task.Kind)
		}
	}
	var venues []string
	for _, spot := range toyTasks {
		if !slices.Contains(meetVenues, spot.venue) || spot.venue == "ourRoom" || strings.HasSuffix(spot.venue, "Home") {
			t.Errorf("바깥 장소가 아닙니다: %s", spot.venue)
		}
		if slices.Contains(venues, spot.venue) {
			t.Errorf("%s가 두 번 있습니다", spot.venue)
		}
		venues = append(venues, spot.venue)
	}
	if len(venues) != len(meetVenues)-3 {
		t.Errorf("바깥 장소 %d곳 가운데 %d곳만 나옵니다", len(meetVenues)-3, len(venues))
	}
}

func TestTasksFollowPersonAndDay(t *testing.T) {
	start := time.Date(2027, 1, 1, 0, 0, 0, 0, time.UTC)
	keysOn := func(userID string, n int) []string {
		var keys []string
		for _, task := range petTasksOf(userID, start.AddDate(0, 0, n)) {
			keys = append(keys, task.key())
		}
		return keys
	}
	var venues []string
	seen := map[string]int{}
	differs := false
	before := keysOn(taskTester, -1)
	days := len(toyTasks) * 12
	for n := range days {
		tasks := keysOn(taskTester, n)
		if len(tasks) != 3 || !slices.Equal(tasks, keysOn(taskTester, n)) {
			t.Fatalf("%d번째 날의 할 일이 부를 때마다 다릅니다: %v", n, tasks)
		}
		for i, key := range tasks {
			if key == before[i] {
				t.Errorf("%d번째 날에 어제와 같은 것이 나왔습니다: %s", n, key)
			}
			seen[key]++
		}
		venue, _, _ := strings.Cut(tasks[1], ":")
		venues = append(venues, venue)
		differs = differs || !slices.Equal(tasks, keysOn(strings.Replace(taskTester, "1", "2", 1), n))
		before = tasks
	}
	if !differs {
		t.Error("사람이 달라도 할 일이 늘 같습니다")
	}
	// 어느 날부터 세든 두 바퀴 안에는 모든 장소가 나온다.
	for i := 0; i+2*len(toyTasks) <= days; i++ {
		window := slices.Clone(venues[i : i+2*len(toyTasks)])
		slices.Sort(window)
		if got := len(slices.Compact(window)); got != len(toyTasks) {
			t.Fatalf("%d번째 날부터 두 바퀴 동안 장소가 %d곳만 나왔습니다", i, got)
		}
	}
	for _, spot := range toyTasks {
		for _, toys := range spot.toys {
			if seen[spot.venue+":"+toys[0]] == 0 {
				t.Errorf("%d일 동안 %s의 %s가 한 번도 나오지 않았습니다", days, spot.venue, toys[0])
			}
		}
	}
	for _, task := range slices.Concat(careTasks, otherTasks) {
		if seen[task.key()] == 0 {
			t.Errorf("%d일 동안 %s가 한 번도 나오지 않았습니다", days, task.Kind)
		}
	}
}

func TestTaskToyRewardsOnce(t *testing.T) {
	a := newDBApp(t)
	me, you := newTestCouple(t, a)
	fixTasks(a, careTasks[0], bellTask, otherTasks[0])
	if got := listTasks(t, a, me); !slices.Equal(countsOf(got), []int{0, 0, 0}) || got.Reward != taskPoints || got.Bonus != taskBonusPoints {
		t.Fatalf("아직 아무것도 안 한 할 일이 다릅니다: %+v", got)
	}
	got := tell(t, a, me, ringBell)
	if got.Done == nil || got.Done.Toy != "bell" || got.Earned != taskPoints || got.Points != taskPoints || !slices.Equal(countsOf(got.taskState), []int{0, 1, 0}) {
		t.Fatalf("종을 친 답이 다릅니다: %+v", got)
	}
	if got := tell(t, a, me, ringBell); got.Done != nil || got.Earned != 0 || !slices.Equal(countsOf(got.taskState), []int{0, 1, 0}) {
		t.Fatalf("다시 쳤을 때는 지금 상태만 와야 합니다: %+v", got)
	}
	if rows, points := earnedOf(t, a, me.ID); rows != 1 || points != taskPoints {
		t.Fatalf("보상이 한 번만 나가야 합니다: %d줄 %d개", rows, points)
	}
	if got := listTasks(t, a, you); !slices.Equal(countsOf(got), []int{0, 0, 0}) {
		t.Fatalf("상대의 할 일까지 끝났습니다: %+v", got)
	}
}

func TestTaskIgnoresWhatIsNotToday(t *testing.T) {
	a := newDBApp(t)
	me, _ := newTestCouple(t, a)
	fixTasks(a, careTasks[0], bellTask, otherTasks[0])
	for _, body := range []string{`{"kind":"toy","venue":"lookout","toy":"lock"}`, `{"kind":"toy","venue":"village","toy":"bell"}`, `{"kind":"toy"}`, `{"kind":"hands"}`, `{"kind":"five"}`} {
		if got := tell(t, a, me, body); got.Done != nil || !slices.Equal(countsOf(got.taskState), []int{0, 0, 0}) {
			t.Errorf("%s: 오늘의 할 일이 아닌데 셌습니다: %+v", body, got)
		}
	}
	// 서버가 스스로 세는 것은 화면의 말을 믿지 않는다.
	for _, body := range []string{`{"kind":"hug"}`, `{"kind":"find"}`, `{"kind":"talk"}`, `{"kind":"minigame"}`, `{}`} {
		if rec := call(a.HandleTellPetTask, me, body); rec.Code != http.StatusBadRequest {
			t.Errorf("%s: %d %s", body, rec.Code, rec.Body)
		}
	}
	var rows int
	if err := a.DB.QueryRow(context.Background(), `select (select count(*) from pet_tasks) + (select count(*) from point_grants)`).Scan(&rows); err != nil || rows != 0 {
		t.Fatalf("아무것도 남지 않아야 합니다: %d %v", rows, err)
	}
}

func TestTaskAcceptsEitherTwin(t *testing.T) {
	farm := toyTasks[slices.IndexFunc(toyTasks, func(s taskSpot) bool { return s.venue == "farm" })]
	for _, toy := range []string{"sheepA", "sheepB"} {
		a := newDBApp(t)
		me, _ := newTestCouple(t, a)
		fixTasks(a, petTask{Kind: taskToy, Venue: "farm", Toy: farm.toys[0][0], Goal: 1, toys: farm.toys[0]})
		if got := tell(t, a, me, `{"kind":"toy","venue":"farm","toy":"`+toy+`"}`); got.Done == nil {
			t.Errorf("%s를 쓰다듬었는데 끝나지 않았습니다: %+v", toy, got)
		}
	}
}

func TestTasksCountCareFindsAndTalks(t *testing.T) {
	a := newDBApp(t)
	me, _ := newTestCouple(t, a)
	a.findIntN = rolls(0, 0, 0)
	fixTasks(a, careTasks[1], otherTasks[0], otherTasks[1])
	type answer struct{ Task *taskNews }

	care := func(body string) *taskNews { return decodeOK[answer](t, call(a.HandlePetCare, me, body)).Task }
	if got := care(`{"action":"hug"}`); got != nil {
		t.Fatalf("오늘의 할 일이 아닌 돌보기를 셌습니다: %+v", got)
	}
	if got := care(`{"action":"pat","count":4}`); got == nil || got.Done != nil || !slices.Equal(countsOf(got.taskState), []int{4, 0, 0}) {
		t.Fatalf("연타한 만큼 세지 않았습니다: %+v", got)
	}
	if got := care(`{"action":"pat","count":9}`); got == nil || got.Done == nil || got.Done.Kind != "pat" || !slices.Equal(countsOf(got.taskState), []int{10, 0, 0}) {
		t.Fatalf("쓰다듬기가 끝나지 않았습니다: %+v", got)
	}

	if got := find(t, a, me, "farm", "apple"); got.Task == nil || got.Task.Done != nil || !slices.Equal(countsOf(got.Task.taskState), []int{10, 1, 0}) {
		t.Fatalf("처음 찾은 것을 세지 않았습니다: %+v", got.Task)
	}
	if got := find(t, a, me, "farm", "apple"); got.Task == nil || got.Task.Done == nil || got.Task.Done.Kind != taskFind || got.Points != findTiers["common"].points+2*taskPoints {
		t.Fatalf("두 번 찾은 답이 다릅니다: %+v %+v", got, got.Task)
	}

	say := func() *taskNews {
		return decodeOK[answer](t, call(a.HandleSendMeetTalk, me, `{"id":"11111111-1111-4111-8111-111111111111","body":"안녕"}`)).Task
	}
	if got := say(); got == nil || got.Done == nil || got.Done.Kind != taskTalk || got.Earned != taskPoints+taskBonusPoints || !got.isAllDone() {
		t.Fatalf("마지막 할 일에 덤이 붙지 않았습니다: %+v", got)
	}
	if got := say(); got != nil {
		t.Fatalf("같은 말을 다시 보냈는데 또 셌습니다: %+v", got)
	}
	if rows, points := earnedOf(t, a, me.ID); rows != 4 || points != 3*taskPoints+taskBonusPoints {
		t.Fatalf("할 일로 받은 실타래가 다릅니다: %d줄 %d개", rows, points)
	}
}

func TestTasksCountToyThatIsAlsoFind(t *testing.T) {
	a := newDBApp(t)
	me, _ := newTestCouple(t, a)
	a.findIntN = rolls(0, 0, 0)
	fixTasks(a, petTask{Kind: taskToy, Venue: "park", Toy: "flowers", Goal: 1, toys: []string{"flowers"}}, otherTasks[0])
	lookAtFlowers := func() (meetFound, taskNews) {
		return find(t, a, me, "park", "flowers"), tell(t, a, me, `{"kind":"toy","venue":"park","toy":"flowers"}`)
	}
	found, told := lookAtFlowers()
	if found.Task == nil || found.Task.Done != nil || !slices.Equal(countsOf(found.Task.taskState), []int{0, 1}) {
		t.Fatalf("찾은 것을 한 번만 세지 않았습니다: %+v", found.Task)
	}
	if told.Done == nil || told.Done.Kind != taskToy || told.Earned != taskPoints || !slices.Equal(countsOf(told.taskState), []int{1, 1}) {
		t.Fatalf("꽃 구경하기를 따로 세지 않았습니다: %+v", told)
	}
	found, told = lookAtFlowers()
	if found.Task == nil || found.Task.Done == nil || found.Task.Done.Kind != taskFind || found.Task.Earned != taskPoints+taskBonusPoints {
		t.Fatalf("두 번째 찾기로 다 끝나지 않았습니다: %+v", found.Task)
	}
	if told.Done != nil || told.Earned != 0 {
		t.Fatalf("끝난 꽃 구경하기에 실타래를 또 줬습니다: %+v", told)
	}
	if rows, points := earnedOf(t, a, me.ID); rows != 3 || points != 2*taskPoints+taskBonusPoints {
		t.Fatalf("할 일로 받은 실타래가 다릅니다: %d줄 %d개", rows, points)
	}
}

func TestTaskBonusOncePerDay(t *testing.T) {
	a := newDBApp(t)
	me, _ := newTestCouple(t, a)
	hands, five := petTask{Kind: taskHands, Goal: 1}, petTask{Kind: taskFive, Goal: 1}
	fixTasks(a, bellTask, hands)
	tell(t, a, me, ringBell)
	if got := tell(t, a, me, `{"kind":"hands"}`); got.Done == nil || got.Earned != taskPoints+taskBonusPoints {
		t.Fatalf("다 했는데 덤이 붙지 않았습니다: %+v", got)
	}

	// 배포로 할 일 표가 바뀌어 그날의 할 일 하나가 새로 나온 경우다.
	fixTasks(a, bellTask, five)
	if got := tell(t, a, me, `{"kind":"five"}`); got.Done == nil || got.Earned != taskPoints || !got.isAllDone() {
		t.Fatalf("새로 나온 할 일에 덤을 또 줬습니다: %+v", got)
	}
	if rows, points := earnedOf(t, a, me.ID); rows != 4 || points != 3*taskPoints+taskBonusPoints {
		t.Fatalf("할 일로 받은 실타래가 다릅니다: %d줄 %d개", rows, points)
	}
}

// 두 판을 해야 끝나게 둬서, 한 판이 두 번 세어지면 드러난다.
var twoGames = petTask{Kind: taskMinigame, Goal: 2}

type gameAnswer struct {
	minigameView
	Task *taskNews `json:"task"`
}

func playGame(t *testing.T, a *Service, u core.User, body string) gameAnswer {
	t.Helper()
	return decodeOK[gameAnswer](t, call(a.HandleMinigame, u, body))
}

// playSolo는 u가 상대 캐릭터와 사목을 끝까지 하고 마지막 답을 돌려준다. 누가 이기는지는 그때그때 다르다.
func playSolo(t *testing.T, a *Service, u core.User) gameAnswer {
	t.Helper()
	got := playGame(t, a, u, `{"do":"solo","kind":"four"}`)
	for got.Game.Status == minigamePlaying {
		if got.Task != nil {
			t.Fatalf("끝나지 않은 판을 셌습니다: %+v", got.Task)
		}
		if got.Game.Turn != got.Game.Me {
			got = playGame(t, a, u, `{"do":"bot"}`)
			continue
		}
		got = playGame(t, a, u, fmt.Sprintf(`{"do":"move","at":%d}`, slices.Index(got.Game.Cells[:fourCols], 0)))
	}
	return got
}

// startTogether는 공원에 같이 있는 두 사람이 사목을 시작하게 하고, 먼저 두는 사람부터 돌려준다.
func startTogether(t *testing.T, a *Service, me, you core.User) (first, second core.User) {
	t.Helper()
	return startKindTogether(t, a, me, you, gameFour)
}

func startKindTogether(t *testing.T, a *Service, me, you core.User, kind string) (first, second core.User) {
	t.Helper()
	for _, u := range []core.User{me, you} {
		decodeOK[meetReply](t, call(a.HandleMeetBeat, u, `{"v":"park","x":10,"g":700}`))
	}
	playGame(t, a, me, fmt.Sprintf(`{"do":"invite","kind":%q}`, kind))
	if got := playGame(t, a, you, `{"do":"accept"}`); got.Game.Me == 1 {
		return you, me
	}
	return me, you
}

func TestTaskCountsSoloMinigameOnce(t *testing.T) {
	a := newDBApp(t)
	me, you := newTestCouple(t, a)
	fixTasks(a, twoGames)
	got := playSolo(t, a, me)
	if got.Task == nil || got.Task.Done != nil || !slices.Equal(countsOf(got.Task.taskState), []int{1}) {
		t.Fatalf("끝난 판을 한 번 세지 않았습니다: %+v", got.Task)
	}
	if rec := call(a.HandleMinigame, me, `{"do":"move","at":0}`); rec.Code != http.StatusConflict {
		t.Fatalf("끝난 판에 뒀습니다: %d", rec.Code)
	}
	for _, body := range []string{`{"do":"bot"}`, `{"do":"quit"}`} {
		if got := playGame(t, a, me, body); got.Task != nil {
			t.Fatalf("%s: 끝난 판을 또 셌습니다: %+v", body, got.Task)
		}
	}
	if got := listTasks(t, a, me); !slices.Equal(countsOf(got), []int{1}) {
		t.Fatalf("한 판을 %v번 셌습니다", countsOf(got))
	}
	if got := playSolo(t, a, me); got.Task == nil || got.Task.Done == nil || got.Task.Done.Kind != taskMinigame || got.Task.Earned != taskPoints+taskBonusPoints {
		t.Fatalf("두 판을 했는데 끝나지 않았습니다: %+v", got.Task)
	}
	if got := playSolo(t, a, me); got.Task != nil {
		t.Fatalf("이미 끝난 할 일을 또 셌습니다: %+v", got.Task)
	}
	if got := listTasks(t, a, you); !slices.Equal(countsOf(got), []int{0}) {
		t.Fatalf("혼자 한 판을 상대에게도 셌습니다: %+v", got)
	}
}

func TestTaskCountsSharedMinigameForBoth(t *testing.T) {
	a := newDBApp(t)
	me, you := newTestCouple(t, a)
	fixTasks(a, petTask{Kind: taskMinigame, Goal: 1})
	first, second := startTogether(t, a, me, you)
	theirs := a.Changes.Subscribe(*second.CoupleID, "their-phone", second.ID, false)
	for range fourRun - 1 {
		for at, u := range []core.User{first, second} {
			if got := playGame(t, a, u, fmt.Sprintf(`{"do":"move","at":%d}`, at)); got.Task != nil {
				t.Fatalf("끝나지 않은 판을 셌습니다: %+v", got.Task)
			}
		}
	}
	// 진 사람이 만나기에서 나가 있어도 센다.
	call(a.HandleLeaveMeet, second, "")
	for len(theirs.Meet) > 0 {
		<-theirs.Meet
	}
	got := playGame(t, a, first, `{"do":"move","at":0}`)
	if got.Game.Status != minigameOver || got.Task == nil || got.Task.Done == nil || got.Task.Done.Kind != taskMinigame {
		t.Fatalf("이긴 사람의 것을 세지 않았습니다: %+v %+v", got.Game, got.Task)
	}
	var sent struct {
		Game minigameView `json:"game"`
		Task *taskNews    `json:"task"`
	}
	if err := json.Unmarshal(<-theirs.Meet, &sent); err != nil {
		t.Fatal(err)
	}
	if sent.Game.Game.Status != minigameOver || sent.Task == nil || sent.Task.Done == nil || sent.Task.Points != taskPoints+taskBonusPoints {
		t.Fatalf("진 사람의 화면에 해낸 할 일이 가지 않았습니다: %+v", sent)
	}
	for _, u := range []core.User{first, second} {
		if rows, points := earnedOf(t, a, u.ID); rows != 2 || points != taskPoints+taskBonusPoints {
			t.Fatalf("보상이 한 번만 나가야 합니다: %d줄 %d개", rows, points)
		}
	}
}

// 동시에 고르는 게임은 마지막에 고른 사람의 요청으로 끝나서, 먼저 고른 사람의 것은 스트림으로 간다.
func TestTaskCountsPickGames(t *testing.T) {
	for kind, rounds := range map[string]int{gameRps: rpsWins, gameSame: sameRounds} {
		t.Run(kind, func(t *testing.T) {
			a := newDBApp(t)
			me, you := newTestCouple(t, a)
			fixTasks(a, twoGames)
			first, second := startKindTogether(t, a, me, you, kind)
			theirs := a.Changes.Subscribe(*first.CoupleID, "their-phone", first.ID, false)
			var got gameAnswer
			for range rounds {
				if got.Task != nil {
					t.Fatalf("끝나지 않은 판을 셌습니다: %+v", got.Task)
				}
				if waiting := playGame(t, a, first, `{"do":"move","at":1}`); waiting.Task != nil {
					t.Fatalf("상대가 고르기 전에 셌습니다: %+v", waiting.Task)
				}
				for len(theirs.Meet) > 0 {
					<-theirs.Meet
				}
				got = playGame(t, a, second, `{"do":"move","at":0}`)
			}
			if got.Game.Status != minigameOver || got.Task == nil || !slices.Equal(countsOf(got.Task.taskState), []int{1}) {
				t.Fatalf("마지막에 고른 사람의 것을 세지 않았습니다: %+v %+v", got.Game, got.Task)
			}
			var sent struct {
				Task *taskNews `json:"task"`
			}
			if err := json.Unmarshal(<-theirs.Meet, &sent); err != nil {
				t.Fatal(err)
			}
			if sent.Task == nil || !slices.Equal(countsOf(sent.Task.taskState), []int{1}) {
				t.Fatalf("먼저 고른 사람의 화면에 센 것이 가지 않았습니다: %+v", sent.Task)
			}

			solo := playGame(t, a, me, fmt.Sprintf(`{"do":"solo","kind":%q}`, kind))
			for solo.Game.Status == minigamePlaying {
				playGame(t, a, me, `{"do":"bot"}`)
				solo = playGame(t, a, me, `{"do":"move","at":0}`)
			}
			if solo.Task == nil || solo.Task.Done == nil || solo.Task.Done.Kind != taskMinigame {
				t.Fatalf("혼자 한 판을 세지 않았습니다: %+v", solo.Task)
			}
		})
	}
}

func TestTaskSkipsQuitMinigame(t *testing.T) {
	a := newDBApp(t)
	me, you := newTestCouple(t, a)
	fixTasks(a, twoGames)
	playGame(t, a, me, `{"do":"solo","kind":"four"}`)
	solo := playGame(t, a, me, `{"do":"quit"}`)
	first, _ := startTogether(t, a, me, you)
	playGame(t, a, first, `{"do":"move","at":0}`)
	shared := playGame(t, a, you, `{"do":"quit"}`)
	if solo.Task != nil || shared.Task != nil {
		t.Fatalf("그만둔 판을 셌습니다: %+v %+v", solo.Task, shared.Task)
	}
	for _, u := range []core.User{me, you} {
		if got := listTasks(t, a, u); !slices.Equal(countsOf(got), []int{0}) {
			t.Fatalf("그만둔 판을 셌습니다: %+v", got)
		}
	}
}

func TestTaskCountsMinigameAfterScreenCloses(t *testing.T) {
	a := newDBApp(t)
	me, you := newTestCouple(t, a)
	fixTasks(a, twoGames)
	first, second := startTogether(t, a, me, you)
	for range fourRun - 1 {
		playGame(t, a, first, `{"do":"move","at":0}`)
		playGame(t, a, second, `{"do":"move","at":1}`)
	}
	ctx, cancel := context.WithCancel(context.WithValue(context.Background(), core.CtxKey{}, first))
	cancel()
	a.HandleMinigame(httptest.NewRecorder(), httptest.NewRequestWithContext(ctx, http.MethodPost, "/", strings.NewReader(`{"do":"move","at":0}`)))
	for _, u := range []core.User{first, second} {
		if got := listTasks(t, a, u); !slices.Equal(countsOf(got), []int{1}) {
			t.Fatalf("마지막 수를 두고 바로 닫은 판을 세지 않았습니다: %+v", got)
		}
	}
}

func TestTaskRewardsSurviveARace(t *testing.T) {
	a := newDBApp(t)
	me, _ := newTestCouple(t, a)
	hands, five := otherTasks[2], otherTasks[3]
	fixTasks(a, hands, bellTask, five)
	// 두 기기에서 셋을 한꺼번에, 저마다 네 번씩 알린다.
	var wg sync.WaitGroup
	for range 4 {
		for _, body := range []string{ringBell, `{"kind":"hands"}`, `{"kind":"five"}`} {
			wg.Go(func() {
				if rec := call(a.HandleTellPetTask, me, body); rec.Code != http.StatusOK {
					t.Errorf("%s: %d %s", body, rec.Code, rec.Body)
				}
			})
		}
	}
	wg.Wait()
	if rows, points := earnedOf(t, a, me.ID); rows != 4 || points != 3*taskPoints+taskBonusPoints {
		t.Fatalf("보상 셋과 덤 하나만 나가야 합니다: %d줄 %d개", rows, points)
	}
}

func TestTasksTurnOverAtKoreanMidnight(t *testing.T) {
	a := newDBApp(t)
	me, _ := newTestCouple(t, a)
	lock := petTask{Kind: taskToy, Venue: "lookout", Toy: "lock", Goal: 1, toys: []string{"lock"}}
	a.pickTasks = func(_ string, day core.Day) []petTask {
		if core.FormatDay(day) == "2027-01-01" {
			return []petTask{careTasks[0], bellTask, otherTasks[0]}
		}
		return []petTask{careTasks[1], lock, otherTasks[1]}
	}
	now := time.Date(2027, 1, 1, 23, 59, 59, 0, core.KST)
	a.Now = func() time.Time { return now }
	if got := tell(t, a, me, ringBell); got.Day != "2027-01-01" || got.Done == nil {
		t.Fatalf("자정 전의 답이 다릅니다: %+v", got)
	}
	now = now.Add(time.Second)
	if got := listTasks(t, a, me); got.Day != "2027-01-02" || got.Tasks[1].Toy != "lock" || !slices.Equal(countsOf(got), []int{0, 0, 0}) {
		t.Fatalf("자정이 지났는데 새 할 일이 아닙니다: %+v", got)
	}
	if got := tell(t, a, me, ringBell); got.Done != nil {
		t.Fatalf("어제의 할 일을 오늘 끝냈습니다: %+v", got)
	}
	if got := tell(t, a, me, `{"kind":"toy","venue":"lookout","toy":"lock"}`); got.Done == nil || got.Points != 2*taskPoints {
		t.Fatalf("새 날의 보상이 다릅니다: %+v", got)
	}
}
