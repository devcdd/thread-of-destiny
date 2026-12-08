package main

import (
	"context"
	"encoding/json"
	"fmt"
	"math"
	"net/http"
	"sort"
	"time"

	"github.com/jackc/pgx/v5"
)

// 연인 키우기 돌보기. 내 캐릭터는 상대가 돌보고, 나는 상대 캐릭터를 돌본다.
// 게이지는 돌봄 기록으로 계산한다. 시간이 지나면 0까지 내려가지만 캐릭터가 아프거나 죽지는 않는다.
// 화면은 10 이하를 배고픔, 수면부족, 삐짐으로 보여 주고, 셋 다 0이면 뒤돌아 앉는다.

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

type petCare struct {
	Action string
	At     time.Time
}

type petStats struct {
	Fullness  int `json:"fullness"`
	Energy    int `json:"energy"`
	Happiness int `json:"happiness"`
}

// petStatsOf는 최근 하루의 돌봄 기록(순서 상관없음)으로 배부름, 기운, 기분을 계산한다.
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
	day := from.In(kst)
	for d := time.Date(day.Year(), day.Month(), day.Day(), 0, 0, 0, 0, kst); d.Before(to); d = d.AddDate(0, 0, 1) {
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

// 배부름과 기운은 마지막 밥과 잠에서부터 내려가고, 간식과 기분은 기록마다 더한 뒤 시간이 지나며 빠진다.
func petStatsOf(cares []petCare, now time.Time) petStats {
	var lastFeed, lastSleep time.Time
	happy := float64(petStatFloor)
	var snack float64
	fading := func(at time.Time, window time.Duration) float64 {
		age := petAwakeBetween(at, now)
		if age < 0 || age >= window {
			return 0
		}
		return 1 - float64(age)/float64(window)
	}
	for _, c := range cares {
		switch c.Action {
		case "feed":
			if c.At.After(lastFeed) {
				lastFeed = c.At
			}
		case "sleep":
			if c.At.After(lastSleep) {
				lastSleep = c.At
			}
		case "snack":
			snack += petSnackBonus * fading(c.At, petSnackWindow)
		default:
			happy += petHappyWeights[c.Action] * fading(c.At, petHappyWindow)
		}
	}
	decay := func(last time.Time, span time.Duration) float64 {
		if last.IsZero() {
			return petStatFloor
		}
		return math.Max(petStatFloor, petStatMax*(1-float64(petAwakeBetween(last, now))/float64(span)))
	}
	return petStats{Fullness: clampStat(decay(lastFeed, petFullnessSpan) + snack), Energy: clampStat(decay(lastSleep, petEnergySpan)), Happiness: clampStat(happy)}
}

// 개발 서버에서 게이지를 0으로 내릴 때 기록을 옮길 돌보기. 하루가 지난 기록은 petCares가 읽지 않는다.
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

// rowsQueryer는 트랜잭션 안팎에서 여러 행 조회를 같이 쓰려고 둔다.
type rowsQueryer interface {
	Query(ctx context.Context, sql string, args ...any) (pgx.Rows, error)
}

func (a *app) petCares(ctx context.Context, q rowsQueryer, petID string) ([]petCare, error) {
	rows, err := q.Query(ctx, `select action, created_at from pet_cares where to_user_id = $1 and created_at > $2`, petID, a.now().Add(-24*time.Hour))
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	var cares []petCare
	for rows.Next() {
		var c petCare
		if err := rows.Scan(&c.Action, &c.At); err != nil {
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

func petHistoryOf(ctx context.Context, q rowsQueryer, petID string) ([]petHistory, error) {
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
	return map[string]any{"stats": petStatsOf(cares, now), "waitSeconds": waits}
}

// GET /api/pet — 상대 캐릭터의 모습과 게이지, 돌봄별로 다시 할 수 있을 때까지 남은 초,
// 상대의 지금 기분(mood)과 애정 레벨(affection), 의상 상점 목록과 상대 캐릭터의 옷장, 옷을 살 내 실타래, 상대가 돌보는 내 캐릭터의 모습과 게이지, 내 기분과 애정 레벨(mine).
func (a *app) handleGetPet(w http.ResponseWriter, r *http.Request) {
	ctx := r.Context()
	u := currentUser(r)
	partner, err := a.partnerID(ctx, a.db, u)
	if err != nil {
		a.internalError(w, r, err)
		return
	}
	var character, home json.RawMessage
	var gender, name *string
	var renames int
	if err := a.db.QueryRow(ctx, `select character, home, pet_gender, pet_name, (select count(*) from pet_renames where user_id = users.id)
		from users where id = $1`, partner).Scan(&character, &home, &gender, &name, &renames); err != nil {
		a.internalError(w, r, err)
		return
	}
	cares, err := a.petCares(ctx, a.db, partner)
	if err != nil {
		a.internalError(w, r, err)
		return
	}
	owned, err := ownedItemsOf(ctx, a.db, partner)
	if err != nil {
		a.internalError(w, r, err)
		return
	}
	// 상대가 키우는 내 캐릭터의 옷장. 선물은 여기로 가서, 여기 없는 것만 선물할 수 있다.
	myOwned, err := ownedItemsOf(ctx, a.db, u.ID)
	if err != nil {
		a.internalError(w, r, err)
		return
	}
	points, err := pointsOf(ctx, a.db, u.ID)
	if err != nil {
		a.internalError(w, r, err)
		return
	}
	// 내 캐릭터는 상대가 돌봐서 나는 게이지만 본다.
	var myCharacter, myHome json.RawMessage
	var myGender, myName *string
	if err := a.db.QueryRow(ctx, `select character, home, pet_gender, pet_name from users where id = $1`, u.ID).Scan(&myCharacter, &myHome, &myGender, &myName); err != nil {
		a.internalError(w, r, err)
		return
	}
	myCares, err := a.petCares(ctx, a.db, u.ID)
	if err != nil {
		a.internalError(w, r, err)
		return
	}
	history, err := petHistoryOf(ctx, a.db, partner)
	if err != nil {
		a.internalError(w, r, err)
		return
	}
	myHistory, err := petHistoryOf(ctx, a.db, u.ID)
	if err != nil {
		a.internalError(w, r, err)
		return
	}
	partnerMood, err := a.petMoodOf(ctx, partner)
	if err != nil {
		a.internalError(w, r, err)
		return
	}
	myMood, err := a.petMoodOf(ctx, u.ID)
	if err != nil {
		a.internalError(w, r, err)
		return
	}
	affection, err := petAffectionOf(ctx, a.db, partner, true)
	if err != nil {
		a.internalError(w, r, err)
		return
	}
	myAffection, err := petAffectionOf(ctx, a.db, u.ID, false)
	if err != nil {
		a.internalError(w, r, err)
		return
	}
	fever, err := a.feverToday(ctx, *u.CoupleID)
	if err != nil {
		a.internalError(w, r, err)
		return
	}
	if fever != nil {
		affection.Fever, myAffection.Fever = fever.Title, fever.Title
	}
	free := make([]string, 0, len(freeItems))
	for id := range freeItems {
		free = append(free, id)
	}
	sort.Strings(free)
	state := petStateOf(cares, a.now())
	state["character"] = character
	state["gender"] = gender
	state["genderSwapPrice"] = petGenderSwapPrice
	state["name"] = name
	state["renamePrice"] = renamePriceOf(renames)
	state["home"] = home
	state["history"] = history
	state["shop"] = shopCatalog
	state["free"] = free
	state["owned"] = ownedList(owned)
	state["points"] = points
	state["mine"] = map[string]any{"character": myCharacter, "home": myHome, "gender": myGender, "name": myName, "stats": petStatsOf(myCares, a.now()), "history": myHistory, "mood": myMood, "affection": myAffection, "owned": ownedList(myOwned)}
	state["mood"] = partnerMood
	state["affection"] = affection
	state["devMode"] = a.cfg.DevLogin
	writeJSON(w, http.StatusOK, state)
}

// POST /api/pet/care — 상대 캐릭터를 돌본다. action은 petActions의 키다(밥 feed, 간식 snack, 재우기 sleep, 산책 walk, 노래 sing, 안아주기 hug, 쓰다듬기 pat, 사랑해 love).
func (a *app) handlePetCare(w http.ResponseWriter, r *http.Request) {
	var body struct {
		Action string `json:"action"`
		Count  int    `json:"count"`
	}
	if err := readJSON(r, &body, 1<<10); err != nil {
		writeError(w, http.StatusBadRequest, "요청을 읽지 못했습니다")
		return
	}
	if _, ok := petActions[body.Action]; !ok {
		writeError(w, http.StatusBadRequest, fmt.Sprintf("모르는 돌보기입니다: %q", body.Action))
		return
	}
	count := min(max(body.Count, 1), maxCareCount)
	if petActions[body.Action] > 0 {
		count = 1
	}
	ctx := r.Context()
	u := currentUser(r)
	fever, err := a.feverToday(ctx, *u.CoupleID)
	if err != nil {
		a.internalError(w, r, err)
		return
	}
	tx, err := a.db.Begin(ctx)
	if err != nil {
		a.internalError(w, r, err)
		return
	}
	defer tx.Rollback(ctx)
	partner, err := a.partnerID(ctx, tx, u)
	if err != nil {
		a.internalError(w, r, err)
		return
	}
	// 두 기기에서 동시에 눌러도 쿨다운을 한 번만 통과하게 캐릭터 주인 행을 잠근다.
	if _, err := tx.Exec(ctx, `select 1 from users where id = $1 for update`, partner); err != nil {
		a.internalError(w, r, err)
		return
	}
	cares, err := a.petCares(ctx, tx, partner)
	if err != nil {
		a.internalError(w, r, err)
		return
	}
	now := a.now()
	// 개발 모드에서는 반응과 배경을 바로 다시 보려고 대기 시간을 건너뛴다.
	if !a.cfg.DevLogin && petWaitOf(cares, body.Action, now) > 0 {
		writeError(w, http.StatusConflict, petBusyMessages[body.Action])
		return
	}
	before := petStatsOf(cares, now)
	for range count {
		cares = append(cares, petCare{Action: body.Action, At: now})
	}
	xp := petXPGained(before, petStatsOf(cares, now))
	if fever != nil {
		xp *= petXPFeverTimes
	}
	if _, err := tx.Exec(ctx, `insert into pet_cares (from_user_id, to_user_id, action, created_at, xp)
		select $1, $2, $3, $4, case when g = 1 then $6 else 0 end from generate_series(1, $5) g`,
		u.ID, partner, body.Action, now, count, xp); err != nil {
		a.internalError(w, r, err)
		return
	}
	history, err := petHistoryOf(ctx, tx, partner)
	if err != nil {
		a.internalError(w, r, err)
		return
	}
	affection, err := petAffectionOf(ctx, tx, partner, true)
	if err != nil {
		a.internalError(w, r, err)
		return
	}
	if fever != nil {
		affection.Fever = fever.Title
	}
	if err := tx.Commit(ctx); err != nil {
		a.internalError(w, r, err)
		return
	}
	state := petStateOf(cares, now)
	state["history"] = history
	state["affection"] = affection
	writeJSON(w, http.StatusOK, state)
}

// POST /api/pet/dev/drain — 개발 서버에서만 연다. 상대(whose=partner)나 내(mine) 캐릭터의 게이지 하나를
// 0으로 내린다. 그 게이지를 올린 최근 하루의 돌봄 기록을 하루 전으로 옮겨서, 통계의 횟수는 그대로 둔다.
func (a *app) handleDevDrainPet(w http.ResponseWriter, r *http.Request) {
	if !a.cfg.DevLogin {
		http.NotFound(w, r)
		return
	}
	var body struct {
		Whose string `json:"whose"`
		Gauge string `json:"gauge"`
	}
	if err := readJSON(r, &body, 1<<10); err != nil {
		writeError(w, http.StatusBadRequest, "요청을 읽지 못했습니다")
		return
	}
	actions, ok := petGaugeActions[body.Gauge]
	if !ok || (body.Whose != "partner" && body.Whose != "mine") {
		writeError(w, http.StatusBadRequest, "whose는 partner나 mine, gauge는 fullness, energy, happiness 가운데 하나여야 합니다")
		return
	}
	ctx := r.Context()
	u := currentUser(r)
	target := u.ID
	if body.Whose == "partner" {
		partner, err := a.partnerID(ctx, a.db, u)
		if err != nil {
			a.internalError(w, r, err)
			return
		}
		target = partner
	}
	if _, err := a.db.Exec(ctx, `update pet_cares set created_at = created_at - interval '24 hours'
		where to_user_id = $1 and action = any($2) and created_at > $3`, target, actions, a.now().Add(-24*time.Hour)); err != nil {
		a.internalError(w, r, err)
		return
	}
	w.WriteHeader(http.StatusNoContent)
}
