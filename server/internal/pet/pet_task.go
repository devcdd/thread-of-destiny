package pet

import (
	"context"
	"errors"
	"fmt"
	"hash/fnv"
	"math/rand/v2"
	"net/http"
	"slices"
	"time"

	"github.com/jackc/pgx/v5"

	"thread-of-destiny/server/internal/core"
	"thread-of-destiny/server/internal/httpx"
)

// 오늘의 할 일. 사람마다 한국 날짜로 하루에 세 가지가 나오고, 해내면 그 자리에서 실타래를 준다.
// 무엇이 나올지는 사람과 날짜로 정해져서 저장하지 않고, 몇 번 했는지만 pet_tasks에 적는다.

const (
	// 하나를 해낼 때마다 받는 실타래
	taskPoints = 15
	// 셋을 다 했을 때 마지막 것의 보상에 더해 받는 실타래
	taskBonusPoints = 30
	// 셋을 다 한 덤을 적는 point_grants.note
	taskBonusNote = "all"
)

// petTask는 할 일 하나다. Kind가 toy면 Venue와 Toy가 무엇을 쓰는지고, 나머지는 비어 있다.
type petTask struct {
	Kind  string `json:"kind"`
	Venue string `json:"venue,omitempty"`
	Toy   string `json:"toy,omitempty"`
	// 이만큼 하면 끝난다.
	Goal int `json:"goal"`
	// Toy와 똑같이 생겨서 어느 쪽을 써도 되는 놀 것까지 모두 담는다.
	toys []string
}

// key는 pet_tasks.counts와 point_grants.note에 적는 이름이다.
func (t petTask) key() string {
	if t.Kind == taskToy {
		return t.Venue + ":" + t.Toy
	}
	return t.Kind
}

const (
	taskToy      = "toy"
	taskFind     = "find"
	taskTalk     = "talk"
	taskHands    = "hands"
	taskFive     = "five"
	taskMinigame = "minigame"
)

// 날마다 careTasks, toyTasks, otherTasks에서 하나씩 나온다. 문구는 화면의 apps/web/src/features/pet/tasks.ts에 있고, tasks.test.ts가 이 표들을 읽어 견준다.
// 어제와 같은 것이 잇달아 나오지 않으려면 표마다 세 줄 이상이어야 한다(taskTurn).

// careTasks의 Kind는 petActions의 키다. 기다리는 시간이 있거나 게이지가 가득 차면 거절하는 돌보기는 그날 못 할 수 있어서 넣지 않는다.
var careTasks = []petTask{
	{Kind: "hug", Goal: 3},
	{Kind: "pat", Goal: 10},
	{Kind: "love", Goal: 5},
}

// otherTasks에는 상대가 접속해 있지 않아도 되는 것만 넣는다.
var otherTasks = []petTask{
	{Kind: taskFind, Goal: 2},
	{Kind: taskTalk, Goal: 1},
	{Kind: taskHands, Goal: 1},
	{Kind: taskFive, Goal: 1},
	{Kind: taskMinigame, Goal: 1},
}

// taskSpot은 장소 하나에서 할 수 있는 것들이다. 똑같이 생긴 놀 것은 한 묶음으로 둔다.
type taskSpot struct {
	venue string
	toys  [][]string
}

// toyTasks는 바깥 장소마다 혼자 쓸 수 있는 놀 것이다. 장소가 고르게 나오게 장소를 먼저 고른다.
// 공은 걷다가 부딪혀도 차여서 빼고, 줍기와 낚시와 인형 뽑기는 하는 일이 find와 같아서 뺀다. 항구의 등대는 밤이면 처음부터 켜져 있어서 뺀다.
// 꽃 구경하기처럼 쓰다 보면 줍도감에 넣을 것도 나오는 놀 것은 둔다. 그날 find도 나왔으면 한 번 써서 둘 다 센다.
// 글을 남기는 놀 것(keepsakeKinds)은 화면이 알리지 않고, 글을 저장할 때 서버가 센다.
// 텃밭(gardenToy)도 물을 주거나 거둘 때 서버가 센다. 물은 하루에 한 번이지만 할 일이 나온 날의 첫 물이 곧 그날의 할 일이고, 다 자랐으면 거두는 것으로 센다.
var toyTasks = []taskSpot{
	{"village", [][]string{{"fountain"}, {"mailbox"}, {"cat"}}},
	{"park", [][]string{{"pond"}, {"flowers"}}},
	{"beach", [][]string{{"castle"}, {"fire"}}},
	{"market", [][]string{{"bun"}, {"bouquet"}, {"photo"}}},
	{"fair", [][]string{{"striker"}, {"snack"}, {"balloon"}}},
	{"blossom", [][]string{{"wish"}, {"tree"}, {"petals"}}},
	{"farm", [][]string{{"sheepA", "sheepB"}, {"windmill"}, {"sunflowers"}, {"sprout"}}},
	{"forest", [][]string{{"mushroom"}, {"rabbit"}}},
	{"camp", [][]string{{"fire"}, {"guitar"}, {"lantern"}}},
	{"lake", [][]string{{"skip"}}},
	{"lookout", [][]string{{"scope"}, {"lock"}, {"bell"}}},
	{"snow", [][]string{{"snowman"}, {"angel"}, {"penguin"}}},
	{"spa", [][]string{{"capybara"}, {"bucket"}, {"egg"}}},
	{"harbor", [][]string{{"stall"}, {"gull"}}},
	{"river", [][]string{{"kite"}, {"bubbles"}, {"ramen"}}},
	{"falls", [][]string{{"cairn"}, {"frog"}}},
}

// petTasksOf는 userID가 day에 할 세 가지다. 같은 사람과 날짜면 늘 같다.
func petTasksOf(userID string, day core.Day) []petTask {
	n := int(day.Unix() / int64(24*time.Hour/time.Second))
	care, _ := taskTurn(len(careTasks), userID+" care", n)
	other, _ := taskTurn(len(otherTasks), userID+" other", n)
	at, lap := taskTurn(len(toyTasks), userID+" toy", n)
	// 같은 장소는 한 바퀴에 한 번 나와서, 바퀴마다 다음 놀 것으로 넘긴다.
	spot := toyTasks[at]
	toys := spot.toys[(taskShuffle(len(spot.toys), userID+" "+spot.venue, 0)[0]+lap)%len(spot.toys)]
	return []petTask{careTasks[care], {Kind: taskToy, Venue: spot.venue, Toy: toys[0], Goal: 1, toys: toys}, otherTasks[other]}
}

// taskTurn은 size개를 바퀴마다 새로 섞어 하루에 하나씩 낼 때 n번째 날에 나오는 것과 몇 바퀴째인지다. 한 바퀴 안에서는 겹치지 않는다.
func taskTurn(size int, seed string, n int) (at, lap int) {
	lap = n / size
	order := taskShuffle(size, seed, lap)
	// 지난 바퀴의 마지막 것이 이번 바퀴의 처음에 오면 이틀 잇달아 나온다. 둘째와 바꿔도 셋 이상이면 마지막 것은 그대로다.
	if order[0] == taskShuffle(size, seed, lap-1)[size-1] {
		order[0], order[1] = order[1], order[0]
	}
	return order[n%size], lap
}

func taskShuffle(size int, seed string, lap int) []int {
	h := fnv.New64a()
	fmt.Fprintf(h, "%s %d", seed, lap)
	return rand.New(rand.NewPCG(h.Sum64(), uint64(size))).Perm(size)
}

func (a *Service) tasksOn(userID string, day core.Day) []petTask {
	if a.pickTasks != nil {
		return a.pickTasks(userID, day)
	}
	return petTasksOf(userID, day)
}

// taskProgress는 할 일과 지금까지 한 횟수다. Count가 Goal이면 끝난 것이다.
type taskProgress struct {
	petTask
	Count int `json:"count"`
}

type taskState struct {
	Day   string         `json:"day"`
	Tasks []taskProgress `json:"tasks"`
	// 하나를 해낼 때마다 받는 실타래와 셋을 다 하면 더 받는 실타래
	Reward int `json:"reward"`
	Bonus  int `json:"bonus"`
}

func newTaskState(day core.Day, tasks []petTask, counts map[string]int) taskState {
	state := taskState{Day: core.FormatDay(day), Reward: taskPoints, Bonus: taskBonusPoints}
	for _, t := range tasks {
		state.Tasks = append(state.Tasks, taskProgress{t, min(counts[t.key()], t.Goal)})
	}
	return state
}

func (s taskState) isAllDone() bool {
	return !slices.ContainsFunc(s.Tasks, func(t taskProgress) bool { return t.Count < t.Goal })
}

func (a *Service) taskStateOf(ctx context.Context, q core.Queryer, userID string, day core.Day) (taskState, error) {
	counts := map[string]int{}
	err := q.QueryRow(ctx, `select counts from pet_tasks where user_id = $1 and day = $2`, userID, day).Scan(&counts)
	if err != nil && !errors.Is(err, pgx.ErrNoRows) {
		return taskState{}, err
	}
	return newTaskState(day, a.tasksOn(userID, day), counts), nil
}

// taskNews는 방금 한 일로 바뀐 오늘의 할 일이다. 돌보기, 줍도감, 대화, 미니게임의 답에도 실어서 화면이 다시 받지 않고 바로 카드를 띄운다.
type taskNews struct {
	taskState
	// 이번에 끝난 할 일. 아직 남았으면 없다.
	Done *petTask `json:"done,omitempty"`
	// 이번에 받은 실타래. 셋을 다 한 덤도 들어 있다.
	Earned int `json:"earned"`
	Points int `json:"points"`
}

// taskDeed는 방금 한 일이다. Kind는 petTask와 같고, 연타한 돌보기처럼 여러 번이면 times가 1보다 크다.
type taskDeed struct {
	kind, venue, toy string
	times            int
}

func (d taskDeed) fits(t petTask) bool {
	return d.kind == t.Kind && (d.kind != taskToy || d.venue == t.Venue && slices.Contains(t.toys, d.toy))
}

// countTask는 u가 방금 한 일이 아직 안 끝난 오늘의 할 일이면 세고, 끝났으면 실타래를 준다. 오늘의 할 일이 아니거나 이미 끝났으면 nil이다.
func (a *Service) countTask(ctx context.Context, tx pgx.Tx, u core.User, deed taskDeed, now time.Time) (*taskNews, error) {
	day := core.DayOf(now)
	tasks := a.tasksOn(u.ID, day)
	i := slices.IndexFunc(tasks, deed.fits)
	if i < 0 {
		return nil, nil
	}
	task := tasks[i]
	// 두 기기에서 같은 때에 해도 보상과 덤이 한 번씩만 나가게 그날의 줄을 잠그고 센다.
	if _, err := tx.Exec(ctx, `insert into pet_tasks (user_id, day) values ($1, $2) on conflict do nothing`, u.ID, day); err != nil {
		return nil, err
	}
	counts := map[string]int{}
	if err := tx.QueryRow(ctx, `select counts from pet_tasks where user_id = $1 and day = $2 for update`, u.ID, day).Scan(&counts); err != nil {
		return nil, err
	}
	if counts[task.key()] >= task.Goal {
		return nil, nil
	}
	counts[task.key()] = min(counts[task.key()]+deed.times, task.Goal)
	if _, err := tx.Exec(ctx, `update pet_tasks set counts = $3 where user_id = $1 and day = $2`, u.ID, day, counts); err != nil {
		return nil, err
	}
	news := &taskNews{taskState: newTaskState(day, tasks, counts)}
	if counts[task.key()] == task.Goal {
		news.Done = &task
		news.Earned = taskPoints
		grants := map[string]int{task.key(): taskPoints}
		if news.isAllDone() {
			// 할 일 표가 바뀐 날에는 셋을 다 한 사람에게 할 일 하나가 새로 나올 수 있어서, 덤은 그날 준 적이 없을 때만 준다.
			var isGiven bool
			if err := tx.QueryRow(ctx, `select exists (select 1 from point_grants where user_id = $1 and reason = 'task' and day = $2 and note = $3)`, u.ID, day, taskBonusNote).Scan(&isGiven); err != nil {
				return nil, err
			}
			if !isGiven {
				news.Earned += taskBonusPoints
				grants[taskBonusNote] = taskBonusPoints
			}
		}
		for note, amount := range grants {
			if _, err := tx.Exec(ctx, `insert into point_grants (user_id, amount, reason, day, note) values ($1, $2, 'task', $3, $4)`, u.ID, amount, day, note); err != nil {
				return nil, err
			}
		}
	}
	var err error
	news.Points, err = core.PointsOf(ctx, tx, u.ID)
	return news, err
}

// countDeed는 다른 것과 같이 저장할 것이 없는 일을 센다. 끝난 판이나 쓴 놀 것은 대부분 오늘의 할 일이 아니라서, 그때는 DB를 부르지 않는다.
func (a *Service) countDeed(ctx context.Context, u core.User, deed taskDeed, now time.Time) (*taskNews, error) {
	if !slices.ContainsFunc(a.tasksOn(u.ID, core.DayOf(now)), deed.fits) {
		return nil, nil
	}
	tx, err := a.DB.Begin(ctx)
	if err != nil {
		return nil, err
	}
	defer tx.Rollback(ctx)
	news, err := a.countTask(ctx, tx, u, deed, now)
	if err != nil {
		return nil, err
	}
	return news, tx.Commit(ctx)
}

// bumpTask는 내 다른 기기가 할 일과 실타래를 다시 받게 한다. news가 nil이면 바뀐 것이 없다.
func (a *Service) bumpTask(r *http.Request, u core.User, news *taskNews, now time.Time) {
	if news == nil {
		return
	}
	areas := []string{core.AreaPetTask}
	if news.Done != nil {
		areas = append(areas, core.AreaGifts, core.AreaPet)
	}
	a.Changes.Bump(*u.CoupleID, core.ClientIDOf(r), now, areas...)
}

// GET /api/pet/tasks — 오늘의 할 일 세 가지와 몇 번 했는지를 준다.
func (a *Service) HandleListPetTasks(w http.ResponseWriter, r *http.Request) error {
	state, err := a.taskStateOf(r.Context(), a.DB, core.CurrentUser(r).ID, core.DayOf(a.Now()))
	if err != nil {
		return err
	}
	return httpx.WriteJSON(w, http.StatusOK, state)
}

// 서버가 다른 요청으로는 알 수 없어서 화면이 알려 줘야 하는 일
var toldTasks = []string{taskToy, taskHands, taskFive}

// POST /api/pet/tasks — 만나기에서 놀 것을 썼거나(toy와 그 장소) 손을 잡았거나(hands) 하이파이브를 했다(five). 오늘의 할 일이 아니면 지금 상태만 돌려준다. 상대에게 알리지 않는다.
func (a *Service) HandleTellPetTask(w http.ResponseWriter, r *http.Request) error {
	var body struct {
		Kind  string `json:"kind"`
		Venue string `json:"venue"`
		Toy   string `json:"toy"`
	}
	if err := httpx.ReadJSON(r, &body, 1<<10); err != nil {
		return err
	}
	if !slices.Contains(toldTasks, body.Kind) {
		return httpx.Error(http.StatusBadRequest, "모르는 할 일이에요")
	}
	ctx, u, now := r.Context(), core.CurrentUser(r), a.Now()
	news, err := a.countDeed(ctx, u, taskDeed{body.Kind, body.Venue, body.Toy, 1}, now)
	if err != nil {
		return err
	}
	if news == nil {
		state, err := a.taskStateOf(ctx, a.DB, u.ID, core.DayOf(now))
		if err != nil {
			return err
		}
		return httpx.WriteJSON(w, http.StatusOK, state)
	}
	a.bumpTask(r, u, news, now)
	return httpx.WriteJSON(w, http.StatusOK, news)
}
