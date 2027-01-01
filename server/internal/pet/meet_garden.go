package pet

import (
	"context"
	"errors"
	"fmt"
	"net/http"
	"slices"
	"time"

	"github.com/jackc/pgx/v5"

	"thread-of-destiny/server/internal/core"
	"thread-of-destiny/server/internal/httpx"
)

// 텃밭. 만나기의 목장에서 둘이 날마다 물을 줘서 식물 하나를 키우고, 다 자라면 거둔다.
// 물을 안 준 날에는 자라지 않을 뿐이고 시들거나 줄지 않는다.

const (
	gardenVenue = "farm"
	gardenToy   = "sprout"
	// 같은 날 둘이 다 물을 주면 나중에 준 물에 더 자라는 만큼
	gardenTogether = 1
)

// gardenPlant는 심을 수 있는 식물 하나다. goal은 다 자랄 때까지 드는 물이고, points는 거둘 때 두 사람이 저마다 받는 실타래다.
type gardenPlant struct {
	id     string
	goal   int
	points int
	// 둘이 이만큼 거두면 심을 수 있다. 0이면 처음부터 심는다.
	opensAt int
}

// 이름과 그림은 화면에 있다. apps/web의 features/pet/meet/garden.ts에 같은 식물이 같은 차례로 있어야 하고, garden.test.ts가 이 표를 읽어 견준다.
// 처음부터 심을 수 있는 것이 맨 앞에 와야 한다. 맨 앞의 것이 첫 씨앗이다.
var gardenPlants = []gardenPlant{
	{"tulip", 7, 60, 0},
	{"tomato", 9, 80, 0},
	{"strawberry", 12, 110, 0},
	{"carrot", 14, 130, 2},
	{"sunflower", 17, 160, 4},
	{"pumpkin", 20, 200, 6},
}

func gardenPlantOf(id string) (gardenPlant, bool) {
	i := slices.IndexFunc(gardenPlants, func(p gardenPlant) bool { return p.id == id })
	if i < 0 {
		return gardenPlant{}, false
	}
	return gardenPlants[i], true
}

// harvestCounts는 식물마다 커플이 거둔 수다.
type harvestCounts map[string]int

func (c harvestCounts) total() int {
	total := 0
	for _, count := range c {
		total += count
	}
	return total
}

// nextSeed는 거둔 자리에 저절로 심기는 씨앗이다. 심을 수 있는 것 가운데 가장 적게 거둔 것이라, 고르지 않아도 여러 가지를 키우게 된다.
func (c harvestCounts) nextSeed() string {
	total := c.total()
	next := gardenPlants[0]
	for _, p := range gardenPlants {
		if p.opensAt <= total && c[p.id] < c[next.id] {
			next = p
		}
	}
	return next.id
}

func harvestsOf(ctx context.Context, q core.RowsQueryer, coupleID string) (harvestCounts, error) {
	rows, err := q.Query(ctx, `select plant, count(*)::int from meet_harvests where couple_id = $1 group by plant`, coupleID)
	if err != nil {
		return nil, err
	}
	counts := harvestCounts{}
	var plant string
	var count int
	_, err = pgx.ForEachRow(rows, []any{&plant, &count}, func() error {
		counts[plant] = count
		return nil
	})
	return counts, err
}

// gardenBed는 커플이 지금 키우는 것이다. Round는 몇 번째로 심은 것인지라, 거둘 때마다 하나씩 는다.
type gardenBed struct {
	Round  int    `json:"round"`
	Plant  string `json:"plant"`
	Growth int    `json:"growth"`
}

func (b gardenBed) isGrown() bool {
	plant, _ := gardenPlantOf(b.Plant)
	return b.Growth >= plant.goal
}

// lockGarden은 커플의 텃밭을 잠그고 읽는다. 아직 쓴 적이 없으면 첫 씨앗을 심어 둔다.
func lockGarden(ctx context.Context, tx pgx.Tx, coupleID string) (gardenBed, error) {
	var bed gardenBed
	// 연결 끊기는 사람의 행을 먼저 잠그고 텃밭을 지운다. 차례가 다르면 서로 기다리다 한쪽이 실패한다.
	if err := lockCouple(ctx, tx, coupleID); err != nil {
		return bed, err
	}
	if _, err := tx.Exec(ctx, `insert into meet_gardens (couple_id, plant) values ($1, $2) on conflict do nothing`, coupleID, gardenPlants[0].id); err != nil {
		return bed, err
	}
	err := tx.QueryRow(ctx, `select round, plant, growth from meet_gardens where couple_id = $1 for update`, coupleID).Scan(&bed.Round, &bed.Plant, &bed.Growth)
	return bed, err
}

type gardenSeed struct {
	ID      string `json:"id"`
	Goal    int    `json:"goal"`
	Reward  int    `json:"reward"`
	OpensAt int    `json:"opensAt"`
	// 둘이 지금까지 거둔 수
	Count int `json:"count"`
}

type gardenHarvest struct {
	Plant string `json:"plant"`
	// 거둔 사람이 보는 사람인지
	Mine bool      `json:"mine"`
	At   time.Time `json:"at"`
}

type gardenWatered struct {
	Mine    bool `json:"mine"`
	Partner bool `json:"partner"`
}

type gardenState struct {
	gardenBed
	// Watered를 따진 한국 날짜. 화면은 날이 바뀌면 다시 받는다.
	Day     string        `json:"day"`
	Watered gardenWatered `json:"watered"`
	// 같은 날 둘이 다 물을 주면 더 자라는 만큼
	Bonus  int          `json:"bonus"`
	Plants []gardenSeed `json:"plants"`
	// 마지막으로 거둔 것. 아직 없으면 비어 있다.
	Last *gardenHarvest `json:"last,omitempty"`
}

func gardenStateOf(ctx context.Context, q core.Reader, u core.User, day core.Day) (gardenState, error) {
	state := gardenState{gardenBed: gardenBed{Round: 1, Plant: gardenPlants[0].id}, Day: core.FormatDay(day), Bonus: gardenTogether}
	err := q.QueryRow(ctx, `select round, plant, growth from meet_gardens where couple_id = $1`, u.CoupleID).Scan(&state.Round, &state.Plant, &state.Growth)
	if err != nil && !errors.Is(err, pgx.ErrNoRows) {
		return state, err
	}
	if err := q.QueryRow(ctx, `select coalesce(bool_or(user_id = $2), false), coalesce(bool_or(user_id <> $2), false) from meet_garden_waters where couple_id = $1 and day = $3`,
		u.CoupleID, u.ID, day).Scan(&state.Watered.Mine, &state.Watered.Partner); err != nil {
		return state, err
	}
	counts, err := harvestsOf(ctx, q, *u.CoupleID)
	if err != nil {
		return state, err
	}
	for _, p := range gardenPlants {
		state.Plants = append(state.Plants, gardenSeed{p.id, p.goal, p.points, p.opensAt, counts[p.id]})
	}
	if len(counts) > 0 {
		state.Last = &gardenHarvest{}
		err = q.QueryRow(ctx, `select plant, user_id = $2, harvested_at from meet_harvests where couple_id = $1 order by round desc limit 1`, u.CoupleID, u.ID).
			Scan(&state.Last.Plant, &state.Last.Mine, &state.Last.At)
	}
	return state, err
}

// GET /api/pet/meet/garden — 둘이 지금 키우는 것과 오늘 누가 물을 줬는지, 씨앗마다 몇 번 거뒀는지를 준다.
func (a *Service) HandleGetGarden(w http.ResponseWriter, r *http.Request) error {
	state, err := gardenStateOf(r.Context(), a.DB, core.CurrentUser(r), core.DayOf(a.Now()))
	if err != nil {
		return err
	}
	return httpx.WriteJSON(w, http.StatusOK, state)
}

// POST /api/pet/meet/garden/water — 오늘 물을 준다. 한 사람이 한국 날짜로 하루에 한 번이고, 같은 날 둘이 다 주면 더 자란다.
// 상대에게는 이 물로 다 자랐을 때만 알린다. 만나기에 들어와 있으면 화면에서 보여서 알리지 않는다.
func (a *Service) HandleWaterGarden(w http.ResponseWriter, r *http.Request) error {
	ctx, u, now := r.Context(), core.CurrentUser(r), a.Now()
	day := core.DayOf(now)
	tx, err := a.DB.Begin(ctx)
	if err != nil {
		return err
	}
	defer tx.Rollback(ctx)
	bed, err := lockGarden(ctx, tx, *u.CoupleID)
	if err != nil {
		return err
	}
	if bed.isGrown() {
		return httpx.Error(http.StatusConflict, "이미 다 자랐어요. 이제 거둘 수 있어요")
	}
	// 자정 앞에 보낸 요청이 늦게 처리돼도 오늘 준 것을 어제로 되돌리지 않는다.
	tag, err := tx.Exec(ctx, `insert into meet_garden_waters as w (couple_id, user_id, day) values ($1, $2, $3)
		on conflict (couple_id, user_id) do update set day = excluded.day where w.day < excluded.day`, u.CoupleID, u.ID, day)
	if err != nil {
		return err
	}
	if tag.RowsAffected() == 0 {
		return httpx.Error(http.StatusConflict, "오늘은 이미 물을 줬어요. 내일 또 줄 수 있어요")
	}
	plant, _ := gardenPlantOf(bed.Plant)
	if err := tx.QueryRow(ctx, `update meet_gardens set growth = least($2::int, growth + 1 + case when exists (
			select 1 from meet_garden_waters where couple_id = $1 and user_id <> $3 and day = $4) then $5::int else 0 end)
		where couple_id = $1 returning growth`, u.CoupleID, plant.goal, u.ID, day, gardenTogether).Scan(&bed.Growth); err != nil {
		return err
	}
	news, err := a.countGarden(ctx, tx, u, now)
	if err != nil {
		return err
	}
	state, err := gardenStateOf(ctx, tx, u, day)
	if err != nil {
		return err
	}
	if err := tx.Commit(ctx); err != nil {
		return err
	}
	a.bumpTask(r, u, news, now)
	if bed.isGrown() && a.meet.partnerOf(*u.CoupleID, u.ID, now) == nil {
		a.NotifyPartner(u, core.PushNote{Kind: core.PushPet, Body: u.Nickname + "님이 물을 줘서 텃밭이 다 자랐어요. 목장에서 거둘 수 있어요", Path: "/gifts/pet/meet?at=" + gardenVenue, Thread: "pet"})
	}
	return httpx.WriteJSON(w, http.StatusOK, struct {
		gardenState
		Task *taskNews `json:"task,omitempty"`
	}{state, news})
}

// countGarden은 물을 주거나 거둔 것을 오늘의 할 일로 센다. 다 자라면 물을 줄 수 없어서, 거두는 것도 세야 그날의 할 일을 해낼 수 있다.
func (a *Service) countGarden(ctx context.Context, tx pgx.Tx, u core.User, now time.Time) (*taskNews, error) {
	return a.countTask(ctx, tx, u, taskDeed{taskToy, gardenVenue, gardenToy, 1}, now)
}

// POST /api/pet/meet/garden/harvest — 다 자란 것을 거둔다. 둘 다 실타래를 받고, 빈자리가 없게 다음 씨앗이 바로 심긴다.
// round는 화면이 보고 있던 차례다. 둘이 같은 때 거둬도 한 번만 거둔다.
func (a *Service) HandleHarvestGarden(w http.ResponseWriter, r *http.Request) error {
	var body struct {
		Round int `json:"round"`
	}
	if err := httpx.ReadJSON(r, &body, 1<<10); err != nil {
		return err
	}
	ctx, u, now := r.Context(), core.CurrentUser(r), a.Now()
	tx, err := a.DB.Begin(ctx)
	if err != nil {
		return err
	}
	defer tx.Rollback(ctx)
	bed, err := lockGarden(ctx, tx, *u.CoupleID)
	if err != nil {
		return err
	}
	if bed.Round != body.Round {
		return httpx.Error(http.StatusConflict, "이미 거두고 새 씨앗을 심었어요")
	}
	if !bed.isGrown() {
		return httpx.Error(http.StatusConflict, "아직 덜 자랐어요. 물을 더 주면 거둘 수 있어요")
	}
	plant, _ := gardenPlantOf(bed.Plant)
	if _, err := tx.Exec(ctx, `insert into meet_harvests (couple_id, round, plant, user_id, harvested_at) values ($1, $2, $3, $4, $5)`, u.CoupleID, bed.Round, plant.id, u.ID, now); err != nil {
		return err
	}
	if _, err := tx.Exec(ctx, `insert into point_grants (user_id, amount, reason, note) select id, $2, 'garden', $3 from users where couple_id = $1`, u.CoupleID, plant.points, plant.id); err != nil {
		return err
	}
	counts, err := harvestsOf(ctx, tx, *u.CoupleID)
	if err != nil {
		return err
	}
	if _, err := tx.Exec(ctx, `update meet_gardens set round = round + 1, plant = $2, growth = 0 where couple_id = $1`, u.CoupleID, counts.nextSeed()); err != nil {
		return err
	}
	news, err := a.countGarden(ctx, tx, u, now)
	if err != nil {
		return err
	}
	state, err := gardenStateOf(ctx, tx, u, core.DayOf(now))
	if err != nil {
		return err
	}
	points, err := core.PointsOf(ctx, tx, u.ID)
	if err != nil {
		return err
	}
	if err := tx.Commit(ctx); err != nil {
		return err
	}
	a.bumpTask(r, u, news, now)
	return httpx.WriteJSON(w, http.StatusOK, struct {
		gardenState
		Points int       `json:"points"`
		Task   *taskNews `json:"task,omitempty"`
	}{state, points, news})
}

// PUT /api/pet/meet/garden/seed — 심긴 씨앗을 다른 것으로 바꾼다. 누구든 물을 준 뒤에는 그동안 키운 것이 사라져서 바꾸지 못한다.
func (a *Service) HandlePickSeed(w http.ResponseWriter, r *http.Request) error {
	var body struct {
		Round int    `json:"round"`
		Plant string `json:"plant"`
	}
	if err := httpx.ReadJSON(r, &body, 1<<10); err != nil {
		return err
	}
	plant, ok := gardenPlantOf(body.Plant)
	if !ok {
		return httpx.Error(http.StatusBadRequest, "모르는 씨앗이에요")
	}
	ctx, u := r.Context(), core.CurrentUser(r)
	tx, err := a.DB.Begin(ctx)
	if err != nil {
		return err
	}
	defer tx.Rollback(ctx)
	bed, err := lockGarden(ctx, tx, *u.CoupleID)
	if err != nil {
		return err
	}
	if bed.Round != body.Round || bed.Growth > 0 {
		return httpx.Error(http.StatusConflict, "벌써 자라고 있어서 씨앗을 바꿀 수 없어요. 거둔 뒤에 새로 골라 주세요")
	}
	counts, err := harvestsOf(ctx, tx, *u.CoupleID)
	if err != nil {
		return err
	}
	if counts.total() < plant.opensAt {
		return httpx.Error(http.StatusConflict, fmt.Sprintf("아직 심을 수 없는 씨앗이에요. 둘이 %d번 거두면 열려요", plant.opensAt))
	}
	if _, err := tx.Exec(ctx, `update meet_gardens set plant = $2 where couple_id = $1`, u.CoupleID, plant.id); err != nil {
		return err
	}
	state, err := gardenStateOf(ctx, tx, u, core.DayOf(a.Now()))
	if err != nil {
		return err
	}
	if err := tx.Commit(ctx); err != nil {
		return err
	}
	return httpx.WriteJSON(w, http.StatusOK, state)
}
