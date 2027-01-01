package pet

import (
	"context"
	"encoding/json"
	"fmt"
	"math"
	"net/http"
	"slices"
	"sort"
	"time"

	"thread-of-destiny/server/internal/core"
	"thread-of-destiny/server/internal/httpx"
)

// 연인 키우기 돌보기. 내 캐릭터는 상대가 돌보고, 나는 상대 캐릭터를 돌본다.
// 게이지는 돌봄 기록으로 계산한다. 시간이 지나면 0까지 내려가지만 캐릭터가 아프거나 죽지는 않는다.
// 돌보는 사람의 화면은 10 이하를 배고픔, 수면부족, 삐짐으로 보여 주고 셋 다 0이면 엎어진다. 캐릭터 주인의 화면에서는 앉아서 기다린다.

const (
	petStatFloor = 0
	petStatMax   = 100
	// 밥을 먹으면 100이 되고 이 시간에 걸쳐 0까지 내려간다.
	petFullnessSpan = 10 * time.Hour
	// 자고 나면 100이 되고 이 시간에 걸쳐 0까지 내려간다.
	petEnergySpan = 20 * time.Hour
	// 안아주기, 쓰다듬기, 산책, 노래, 사랑해로 오른 기분이 이 시간에 걸쳐 0까지 빠진다.
	petHappyWindow = 6 * time.Hour
	// 간식으로 오른 배부름이 이 시간에 걸쳐 빠진다. 밥보다 짧게 간다.
	petSnackWindow = 4 * time.Hour
	petSnackBonus  = 12
	// 게이지를 계산할 때 거슬러 읽는 기간. 가장 천천히 빠지는 기운(깨어 있는 petEnergySpan)이 밤을 두 번 끼면 이만큼 걸린다.
	// 이보다 짧으면 서서히 줄던 게이지가 기록이 빠지는 순간 0으로 떨어지고, 낮아졌다는 알림도 가지 않는다.
	petCareWindow = 36 * time.Hour
)

// 막 키우기 시작한 캐릭터는 하루 동안 게이지가 petStartFloor 밑으로 내려가지 않는다. 고르자마자 엎어져 우는 모습부터 보지 않게 한다.
const (
	petStartFloor = 40
	// 게이지가 줄지 않는 밤 8시간을 뺀 하루다.
	petStartHold = 16 * time.Hour
	// 이만큼 지난 시작은 게이지에 남지 않는다. 하루를 채운 뒤 기운이 가장 늦게 바닥나는데 밤을 끼면 40시간이 걸린다.
	petStartWindow = 48 * time.Hour
	// PetCares가 돌봄 기록 사이에 끼워 넣는, 키우기 시작한 때를 나타내는 줄. 돌보기가 아니다.
	petStartAction = "start"
)

// 돌보기마다 다시 할 수 있을 때까지 기다리는 시간. 안아주기처럼 짧은 것도 연타로 기록이 쌓이지 않게 2초를 둔다.
var petActions = map[string]time.Duration{
	"feed":  30 * time.Minute,
	"snack": 10 * time.Minute,
	"sleep": 2 * time.Hour,
	"walk":  time.Hour,
	"sing":  5 * time.Minute,
	// 안아주기, 쓰다듬기, 사랑해는 연타하는 재미가 있어서 기다리지 않는다. 화면이 연타를 모아 count로 한 번에 보낸다.
	"hug":  0,
	"pat":  0,
	"love": 0,
}

// 한 요청에 모아 보낼 수 있는 연타 수. 이보다 많으면 여기까지만 센다.
const maxCareCount = 30

// 기분을 올리는 돌보기와 한 번에 오르는 양
var petHappyWeights = map[string]float64{"walk": 25, "hug": 20, "sing": 15, "pat": 1, "love": 1}

// 쿨다운 중에 다시 누르면 보여 줄 말
var petBusyMessages = map[string]string{
	"feed":  "아직 배불러요",
	"snack": "간식은 조금 있다가요",
	"sleep": "아직 졸리지 않아요",
	"walk":  "방금 다녀왔어요",
	"sing":  "목이 조금 쉬었어요",
	"hug":   "조금만 천천히요",
	"pat":   "조금만 천천히요",
	"love":  "조금만 천천히요",
}

// 이미 가득 찬 게이지를 채우려고 하면 보여 줄 말. 오르는 것 없이 기다리게만 되지 않게 돌본 것으로 세지 않는다. 안아주기처럼 기다림이 없는 돌보기는 가득 차도 센다.
var petFullMessages = map[string]string{
	"feed":  "아직 배불러요",
	"snack": "배불러서 간식은 이따가요",
	"sleep": "아직 졸리지 않아요",
	"walk":  "지금도 기분이 최고예요. 이따 가요",
	"sing":  "지금도 기분이 최고예요. 이따 불러 주세요",
}

// petCare는 한 요청으로 한 돌보기다. 연타를 모아 보냈으면 Count가 1보다 크다.
type petCare struct {
	Action string
	At     time.Time
	Count  int
}

type PetStats struct {
	Fullness  int `json:"fullness"`
	Energy    int `json:"energy"`
	Happiness int `json:"happiness"`
}

// gaugeOf는 action이 올리는 게이지의 값이다.
func (s PetStats) gaugeOf(action string) int {
	switch action {
	case "feed", "snack":
		return s.Fullness
	case "sleep":
		return s.Energy
	default:
		return s.Happiness
	}
}

// 한국 시간으로 이 시각부터 이 시각까지는 캐릭터도 자는 시간이라 게이지가 줄지 않는다. 둘 다 잠든 밤에 바닥나지 않게 한다.
const (
	petRestStartHour = 0
	petRestEndHour   = 8
)

// petAwakeBetween은 from부터 to까지 가운데 밤 쉬는 시간(한국 시간 0시~8시)을 뺀 길이다. 게이지가 줄어드는 시간은 이것으로 센다.
func petAwakeBetween(from, to time.Time) time.Duration {
	if !to.After(from) {
		return to.Sub(from)
	}
	awake := to.Sub(from)
	day := from.In(core.KST)
	for d := time.Date(day.Year(), day.Month(), day.Day(), 0, 0, 0, 0, core.KST); d.Before(to); d = d.AddDate(0, 0, 1) {
		start := d.Add(petRestStartHour * time.Hour)
		end := d.Add(petRestEndHour * time.Hour)
		if start.Before(from) {
			start = from
		}
		if end.After(to) {
			end = to
		}
		if end.After(start) {
			awake -= end.Sub(start)
		}
	}
	return awake
}

// PetStatsOf는 PetCares가 시간순으로 읽은 돌봄 기록으로 배부름, 기운, 기분을 계산한다.
func PetStatsOf(cares []petCare, now time.Time) PetStats {
	if len(cares) == 0 {
		return PetStats{}
	}
	since := func(t time.Time) time.Duration { return petAwakeBetween(cares[0].At, t) }
	var meter petMeter
	for _, c := range cares {
		meter.add(c, since(c.At))
	}
	return meter.statsAt(since(now))
}

// petMeter는 돌봄 기록을 시간순으로 따라가며 게이지를 센다. 시각은 첫 기록부터 캐릭터가 깨어 있던 시간이다.
type petMeter struct {
	start        *time.Duration
	meal, sleep  petBoost
	snacks, joys []petBoost
}

// petBoost는 돌보기로 오른 게이지다. span에 걸쳐 0까지 빠진다.
type petBoost struct {
	at     time.Duration
	amount float64
	span   time.Duration
}

func (b petBoost) leftAt(at time.Duration) float64 {
	age := at - b.at
	if age < 0 || age >= b.span {
		return 0
	}
	return b.amount * (1 - float64(age)/float64(b.span))
}

func boostsAt(boosts []petBoost, at time.Duration) float64 {
	total := 0.0
	for _, b := range boosts {
		total += b.leftAt(at)
	}
	return total
}

func (m *petMeter) statsAt(at time.Duration) PetStats {
	return PetStats{
		Fullness:  clampStat(m.fullnessAt(at)),
		Energy:    clampStat(math.Max(m.floorAt(at, petEnergySpan), m.sleep.leftAt(at))),
		Happiness: clampStat(m.floorAt(at, petHappyWindow) + boostsAt(m.joys, at)),
	}
}

func (m *petMeter) fullnessAt(at time.Duration) float64 {
	return math.Max(m.floorAt(at, petFullnessSpan), m.meal.leftAt(at)) + boostsAt(m.snacks, at)
}

// floorAt은 막 키우기 시작한 캐릭터의 게이지 바닥이다. 하루가 지나면 뚝 떨어지지 않게 그 게이지가 평소 빠지는 빠르기(span에 100)로 줄인다.
func (m *petMeter) floorAt(at, span time.Duration) float64 {
	if m.start == nil {
		return 0
	}
	over := max(0, at-*m.start-petStartHold)
	return math.Max(0, petStartFloor-petStatMax*float64(over)/float64(span))
}

// add는 돌보기 하나를 더한다. 게이지가 100을 넘으면 넘친 만큼 버린다. 넘친 채로 쌓아 두면 게이지가 그만큼 늦게 빠져서,
// 많이 안아 준 사람일수록 다음에 왔을 때 채울 자리가 없고 경험치가 덜 쌓인다.
func (m *petMeter) add(c petCare, at time.Duration) {
	switch c.Action {
	case petStartAction:
		m.start = &at
	case "feed":
		// 밥은 100까지 채워서, 그 전에 먹은 간식까지 더하면 100을 넘는다.
		m.meal, m.snacks = petBoost{at, petStatMax, petFullnessSpan}, nil
	case "sleep":
		m.sleep = petBoost{at, petStatMax, petEnergySpan}
	case "snack":
		m.snacks = append(m.snacks, petBoost{at, math.Min(petSnackBonus*float64(c.Count), petStatMax-m.fullnessAt(at)), petSnackWindow})
	default:
		room := petStatMax - m.floorAt(at, petHappyWindow)
		joy := petBoost{at, math.Min(petHappyWeights[c.Action]*float64(c.Count), room), petHappyWindow}
		m.joys = append(fitBoosts(m.joys, at, room-joy.amount), joy)
	}
}

// fitBoosts는 at에 남은 양의 합이 room을 넘지 않게 오래된 것부터 버린다.
func fitBoosts(boosts []petBoost, at time.Duration, room float64) []petBoost {
	var kept []petBoost
	for _, b := range slices.Backward(boosts) {
		left := b.leftAt(at)
		if left <= 0 || room <= 0 {
			continue
		}
		if left > room {
			b.amount *= room / left
		}
		room -= left
		kept = append(kept, b)
	}
	slices.Reverse(kept)
	return kept
}

// 개발 서버에서 게이지를 0으로 내릴 때 기록을 옮길 돌보기. petCareWindow가 지난 기록은 PetCares가 읽지 않는다.
var petGaugeActions = map[string][]string{
	"fullness":  {"feed", "snack"},
	"energy":    {"sleep"},
	"happiness": {"walk", "hug", "sing", "pat", "love"},
}

func clampStat(v float64) int {
	return int(math.Round(math.Max(petStatFloor, math.Min(petStatMax, v))))
}

// petWaitOf는 action을 다시 할 수 있을 때까지 남은 시간이다. 지금 할 수 있으면 0이다.
func petWaitOf(cares []petCare, action string, now time.Time) time.Duration {
	var wait time.Duration
	for _, c := range cares {
		if c.Action != action {
			continue
		}
		if left := c.At.Add(petActions[action]).Sub(now); left > wait {
			wait = left
		}
	}
	return wait
}

// PetCares는 petID 캐릭터를 petCareWindow 안에 돌본 기록을 시간순으로 읽는다. 키우기 시작한 지 petStartWindow가 안 됐으면 그때도 petStartAction으로 끼워 넣는다.
// 트랜잭션 안팎에서 같이 쓰려고 q를 받는다.
func (a *Service) PetCares(ctx context.Context, q core.RowsQueryer, petID string) ([]petCare, error) {
	now := a.Now()
	rows, err := q.Query(ctx, `select action, created_at, count(*) from pet_cares where to_user_id = $1 and created_at > $2 group by action, created_at
		union all select $3, pet_started_at, 1 from users where id = $1 and pet_started_at > $4
		order by 2`, petID, now.Add(-petCareWindow), petStartAction, now.Add(-petStartWindow))
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	var cares []petCare
	for rows.Next() {
		var c petCare
		if err := rows.Scan(&c.Action, &c.At, &c.Count); err != nil {
			return nil, err
		}
		cares = append(cares, c)
	}
	return cares, rows.Err()
}

// petHistory는 한 행동을 지금까지 몇 번 했고 마지막으로 언제 했는지다. 통계 화면에 쓴다.
type petHistory struct {
	Action string    `json:"action"`
	Count  int       `json:"count"`
	LastAt time.Time `json:"lastAt"`
}

func petHistoryOf(ctx context.Context, q core.RowsQueryer, petID string) ([]petHistory, error) {
	rows, err := q.Query(ctx, `select action, count(*), max(created_at) from pet_cares where to_user_id = $1 group by action order by action`, petID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	history := []petHistory{}
	for rows.Next() {
		var h petHistory
		if err := rows.Scan(&h.Action, &h.Count, &h.LastAt); err != nil {
			return nil, err
		}
		history = append(history, h)
	}
	return history, rows.Err()
}

func petStateOf(cares []petCare, now time.Time) map[string]any {
	waits := map[string]int{}
	for action := range petActions {
		waits[action] = int(math.Ceil(petWaitOf(cares, action, now).Seconds()))
	}
	return map[string]any{"stats": PetStatsOf(cares, now), "waitSeconds": waits}
}

// GET /api/pet — 상대 캐릭터의 모습과 게이지, 돌봄별로 다시 할 수 있을 때까지 남은 초,
// 상대 캐릭터의 방(home)과 거기 자유롭게 놓은 가구(homeItems, 그렇게 저장한 적이 없으면 null), 상대의 지금 기분(mood)과 애정 레벨(affection), 의상 상점 목록과 상대 캐릭터의 옷장, 옷을 살 내 실타래, 상대가 돌보는 내 캐릭터의 모습과 게이지, 내 기분과 애정 레벨, 오늘 상대를 불렀는지, 아직 고맙다고 하지 않은 꾸며 준 것(mine), 지금 받을 수 있는 배지의 수(badgesReady).
func (a *Service) HandleGetPet(w http.ResponseWriter, r *http.Request) error {
	ctx := r.Context()
	u := core.CurrentUser(r)
	partner, err := a.PartnerID(ctx, a.DB, u)
	if err != nil {
		return err
	}
	var character, home json.RawMessage
	var layout *homeLayout
	var gender, name *string
	var renames int
	if err := a.DB.QueryRow(ctx, `select character, home, home_items, pet_gender, pet_name, (select count(*) from pet_renames where user_id = users.id)
		from users where id = $1`, partner).Scan(&character, &home, &layout, &gender, &name, &renames); err != nil {
		return err
	}
	cares, err := a.PetCares(ctx, a.DB, partner)
	if err != nil {
		return err
	}
	owned, err := ownedItemsOf(ctx, a.DB, partner)
	if err != nil {
		return err
	}
	// 상대가 키우는 내 캐릭터의 옷장. 선물은 여기로 가서, 여기 없는 것만 선물할 수 있다.
	myOwned, err := ownedItemsOf(ctx, a.DB, u.ID)
	if err != nil {
		return err
	}
	points, err := core.PointsOf(ctx, a.DB, u.ID)
	if err != nil {
		return err
	}
	// 내 캐릭터는 상대가 돌봐서 나는 게이지만 본다.
	var mine decoration
	var myLayout *homeLayout
	var myGender, myName *string
	if err := a.DB.QueryRow(ctx, `select character, home, home_items, pet_gender, pet_name from users where id = $1`, u.ID).Scan(&mine.character, &mine.home, &myLayout, &myGender, &myName); err != nil {
		return err
	}
	mine.homeItems = myLayout.shownIn(mine.home, myOwned)
	myCares, err := a.PetCares(ctx, a.DB, u.ID)
	if err != nil {
		return err
	}
	history, err := petHistoryOf(ctx, a.DB, partner)
	if err != nil {
		return err
	}
	myHistory, err := petHistoryOf(ctx, a.DB, u.ID)
	if err != nil {
		return err
	}
	partnerMood, err := a.petMoodOf(ctx, partner)
	if err != nil {
		return err
	}
	myMood, err := a.petMoodOf(ctx, u.ID)
	if err != nil {
		return err
	}
	affection, err := PetAffectionOf(ctx, a.DB, partner, true)
	if err != nil {
		return err
	}
	myAffection, err := PetAffectionOf(ctx, a.DB, u.ID, false)
	if err != nil {
		return err
	}
	asked, err := a.sentToday(ctx, a.DB, u.ID, askKindOf(myGender != nil))
	if err != nil {
		return err
	}
	made, err := a.petMakeoverOf(ctx, a.DB, u.ID, mine)
	if err != nil {
		return err
	}
	badgesReady, err := badgesReadyOf(ctx, a.DB, u, partner, history, affection.Level)
	if err != nil {
		return err
	}
	fever, err := a.FeverToday(ctx, *u.CoupleID)
	if err != nil {
		return err
	}
	if fever != nil {
		affection.Fever, myAffection.Fever = fever.Title, fever.Title
	}
	free := make([]string, 0, len(freeItems))
	for id := range freeItems {
		free = append(free, id)
	}
	sort.Strings(free)
	state := petStateOf(cares, a.Now())
	state["character"] = character
	state["gender"] = gender
	state["genderSwapPrice"] = petGenderSwapPrice
	state["name"] = name
	state["renamePrice"] = renamePriceOf(renames)
	state["home"] = home
	state["homeItems"] = layout.shownIn(home, owned)
	state["history"] = history
	state["shop"] = shopCatalog
	state["free"] = free
	state["owned"] = ownedList(owned)
	state["points"] = points
	state["mine"] = map[string]any{"character": mine.character, "home": mine.home, "homeItems": mine.homeItems, "gender": myGender, "name": myName, "stats": PetStatsOf(myCares, a.Now()), "history": myHistory, "mood": myMood, "affection": myAffection, "owned": ownedList(myOwned), "asked": asked, "makeover": made}
	state["mood"] = partnerMood
	state["affection"] = affection
	state["badgesReady"] = badgesReady
	state["devMode"] = a.Cfg.DevLogin
	state["meet"] = map[string]any{"partnerAt": a.meetPartnerAt(u)}
	return httpx.WriteJSON(w, http.StatusOK, state)
}

// POST /api/pet/care — 상대 캐릭터를 돌본다. action은 petActions의 키다(밥 feed, 간식 snack, 재우기 sleep, 산책 walk, 노래 sing, 안아주기 hug, 쓰다듬기 pat, 사랑해 love).
func (a *Service) HandlePetCare(w http.ResponseWriter, r *http.Request) error {
	var body struct {
		Action string `json:"action"`
		Count  int    `json:"count"`
	}
	if err := httpx.ReadJSON(r, &body, 1<<10); err != nil {
		return err
	}
	if _, ok := petActions[body.Action]; !ok {
		return httpx.Error(http.StatusBadRequest, fmt.Sprintf("모르는 돌보기예요: %q", body.Action))
	}
	count := min(max(body.Count, 1), maxCareCount)
	if petActions[body.Action] > 0 {
		count = 1
	}
	ctx := r.Context()
	u := core.CurrentUser(r)
	fever, err := a.FeverToday(ctx, *u.CoupleID)
	if err != nil {
		return err
	}
	tx, err := a.DB.Begin(ctx)
	if err != nil {
		return err
	}
	defer tx.Rollback(ctx)
	partner, err := a.PartnerID(ctx, tx, u)
	if err != nil {
		return err
	}
	// 두 기기에서 동시에 눌러도 쿨다운을 한 번만 통과하게 캐릭터 주인 행을 잠근다.
	if err := core.LockUser(ctx, tx, partner); err != nil {
		return err
	}
	cares, err := a.PetCares(ctx, tx, partner)
	if err != nil {
		return err
	}
	now := a.Now()
	// 개발 모드에서는 반응과 배경을 바로 다시 보려고 대기 시간과 가득 찬 게이지를 건너뛴다.
	if !a.Cfg.DevLogin {
		if petWaitOf(cares, body.Action, now) > 0 {
			return httpx.Error(http.StatusConflict, petBusyMessages[body.Action])
		}
		if petActions[body.Action] > 0 && PetStatsOf(cares, now).gaugeOf(body.Action) >= petStatMax {
			return httpx.Error(http.StatusConflict, petFullMessages[body.Action])
		}
	}
	care := petCare{Action: body.Action, At: now, Count: count}
	// 막 시작한 캐릭터의 바닥은 돌봐서 채운 것이 아니라서, 경험치는 0에서 시작한 것처럼 센다.
	filled := slices.DeleteFunc(slices.Clone(cares), func(past petCare) bool { return past.Action == petStartAction })
	xp := petXPGained(PetStatsOf(filled, now), PetStatsOf(append(filled, care), now))
	cares = append(cares, care)
	if fever != nil {
		xp *= petXPFeverTimes
	}
	if _, err := tx.Exec(ctx, `insert into pet_cares (from_user_id, to_user_id, action, created_at, xp)
		select $1, $2, $3, $4, case when g = 1 then $6 else 0 end from generate_series(1, $5) g`,
		u.ID, partner, body.Action, now, count, xp); err != nil {
		return err
	}
	history, err := petHistoryOf(ctx, tx, partner)
	if err != nil {
		return err
	}
	affection, err := PetAffectionOf(ctx, tx, partner, true)
	if err != nil {
		return err
	}
	if fever != nil {
		affection.Fever = fever.Title
	}
	news, err := a.countTask(ctx, tx, u, taskDeed{kind: body.Action, times: count}, now)
	if err != nil {
		return err
	}
	badgesReady, err := badgesReadyOf(ctx, tx, u, partner, history, affection.Level)
	if err != nil {
		return err
	}
	if err := tx.Commit(ctx); err != nil {
		return err
	}
	a.bumpTask(r, u, news, now)
	state := petStateOf(cares, now)
	state["history"] = history
	state["affection"] = affection
	state["badgesReady"] = badgesReady
	if news != nil {
		state["task"] = news
	}
	return httpx.WriteJSON(w, http.StatusOK, state)
}

// POST /api/pet/dev/drain — 개발 서버에서만 연다. 상대(whose=partner)나 내(mine) 캐릭터의 게이지 하나를
// 0으로 내린다. 그 게이지를 올린 돌봄 기록을 petCareWindow 밖으로 옮겨서, 통계의 횟수는 그대로 둔다.
func (a *Service) HandleDevDrainPet(w http.ResponseWriter, r *http.Request) error {
	if !a.Cfg.DevLogin {
		http.NotFound(w, r)
		return nil
	}
	var body struct {
		Whose string `json:"whose"`
		Gauge string `json:"gauge"`
	}
	if err := httpx.ReadJSON(r, &body, 1<<10); err != nil {
		return err
	}
	actions, ok := petGaugeActions[body.Gauge]
	if !ok || (body.Whose != "partner" && body.Whose != "mine") {
		return httpx.Error(http.StatusBadRequest, "whose는 partner나 mine, gauge는 fullness, energy, happiness 가운데 하나여야 해요")
	}
	ctx := r.Context()
	u := core.CurrentUser(r)
	target := u.ID
	if body.Whose == "partner" {
		partner, err := a.PartnerID(ctx, a.DB, u)
		if err != nil {
			return err
		}
		target = partner
	}
	if _, err := a.DB.Exec(ctx, `update pet_cares set created_at = created_at - make_interval(secs => $4)
		where to_user_id = $1 and action = any($2) and created_at > $3`, target, actions, a.Now().Add(-petCareWindow), petCareWindow.Seconds()); err != nil {
		return err
	}
	// 막 시작한 캐릭터는 바닥이 0이 아니라서 시작한 때도 같이 옮긴다.
	if _, err := a.DB.Exec(ctx, `update users set pet_started_at = pet_started_at - make_interval(secs => $2) where id = $1`, target, petStartWindow.Seconds()); err != nil {
		return err
	}
	return httpx.NoContent(w)
}
