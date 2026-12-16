package main

import (
	"context"
	"crypto/rand"
	"encoding/base64"
	"errors"
	"hash/fnv"
	"log"
	"net/http"
	"strings"
	"sync"
	"time"
	"unicode/utf8"

	"github.com/jackc/pgx/v5"
)

// iOS 홈 화면 위젯. 위젯은 웹뷰의 로그인 정보를 못 읽어서 위젯만 쓰는 토큰을 따로 받는다.
// 이 토큰으로는 아래 요약을 읽고 콕 찌르기만 할 수 있다.

const (
	// 기기마다 토큰을 하나씩 받는다. 앱을 지웠다 다시 깔면 옛 토큰이 남아서 사람마다 이만큼만 둔다.
	widgetTokensPerUser = 5
	// 위젯이 보여 주는 다가오는 일정의 범위. 화면의 UPCOMING_DAYS와 같다.
	widgetUpcomingDays = 100
	// 위젯에 보이는 상대 글은 앞부분만 보낸다.
	widgetDiaryRunes = 80
	// 위젯이 요약을 다시 받는 간격(초). 위젯은 5분보다 자주 받지 않는다.
	widgetRefreshSeconds = 15 * 60
)

// 위젯은 문구와 누르면 열 주소를 제 코드에 갖고 있고, 여기 적은 것만 바꿔 쓴다. 앱을 다시 내지 않고 고치려고 둔다.
// 열쇠와 원래 값은 apps/ios/ThreadWidgets에서 text("…")와 link("…")로 찾는다. 문구의 {이름} 자리는 위젯이 채운다.
// 화면에 음식 카테고리를 더하면 widgetTexts에 "food.category.<id>"로 이름을 넣는다.
var (
	widgetTexts = map[string]string{}
	widgetLinks = map[string]string{}
)

// 색을 고르지 않은 사람에게 주는 기본 색. 화면의 colorsOf와 같이 id가 앞선 사람이 파랑이다.
const widgetColorFirst, widgetColorSecond = "#5b7fa6", "#c4697c"

// POST /api/widget/token — 이 기기의 위젯이 쓸 토큰을 새로 준다. 토큰은 해시만 저장해서 다시 볼 수 없다.
func (a *app) handleCreateWidgetToken(w http.ResponseWriter, r *http.Request) {
	ctx := r.Context()
	u := currentUser(r)
	raw := make([]byte, 32)
	if _, err := rand.Read(raw); err != nil {
		a.internalError(w, r, err)
		return
	}
	token := base64.RawURLEncoding.EncodeToString(raw)
	if _, err := a.db.Exec(ctx, `insert into widget_tokens (token_hash, user_id) values ($1, $2)`, hashToken(token), u.ID); err != nil {
		a.internalError(w, r, err)
		return
	}
	if _, err := a.db.Exec(ctx, `delete from widget_tokens where user_id = $1 and token_hash not in (
		select token_hash from widget_tokens where user_id = $1 order by created_at desc limit $2)`, u.ID, widgetTokensPerUser); err != nil {
		a.internalError(w, r, err)
		return
	}
	writeJSON(w, http.StatusOK, map[string]string{"token": token})
}

// DELETE /api/widget/token — Authorization에 실린 위젯 토큰을 지운다. 로그아웃할 때 화면이 부른다.
func (a *app) handleDeleteWidgetToken(w http.ResponseWriter, r *http.Request) {
	token, err := bearerToken(r.Header.Get("Authorization"))
	if err != nil {
		writeError(w, http.StatusUnauthorized, err.Error())
		return
	}
	if _, err := a.db.Exec(r.Context(), `delete from widget_tokens where token_hash = $1`, hashToken(token)); err != nil {
		a.internalError(w, r, err)
		return
	}
	w.WriteHeader(http.StatusNoContent)
}

// requireWidget은 위젯 토큰으로 들어온 요청을 들인다. 위젯이 주기적으로 부르는 것이라 접속 기록(markActive)에는 넣지 않는다.
func (a *app) requireWidget(next http.HandlerFunc) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		token, err := bearerToken(r.Header.Get("Authorization"))
		if err != nil {
			writeError(w, http.StatusUnauthorized, err.Error())
			return
		}
		var userID string
		err = a.db.QueryRow(r.Context(), `select user_id::text from widget_tokens where token_hash = $1`, hashToken(token)).Scan(&userID)
		if errors.Is(err, pgx.ErrNoRows) {
			writeError(w, http.StatusUnauthorized, "위젯 토큰이 올바르지 않습니다")
			return
		}
		if err != nil {
			a.internalError(w, r, err)
			return
		}
		u, err := a.getUser(r.Context(), userID)
		if err != nil {
			writeError(w, http.StatusUnauthorized, "사용자를 찾지 못했습니다")
			return
		}
		if u.LeavingOn != nil {
			writeError(w, http.StatusForbidden, "탈퇴를 신청한 계정이에요. 되돌린 뒤에 쓸 수 있어요")
			return
		}
		next(w, r.WithContext(context.WithValue(r.Context(), ctxKey{}, u)))
	}
}

type widgetPerson struct {
	ID       string `json:"id"`
	Nickname string `json:"nickname"`
	Color    string `json:"color"`
}

type widgetSchedule struct {
	Title    string `json:"title"`
	StartsOn string `json:"startsOn"`
	EndsOn   string `json:"endsOn"`
	// 종일 일정과 기념일은 null이다.
	StartTime *string `json:"startTime"`
	// both는 함께하는 일정, me와 partner는 한 사람 일정, anniversary는 기념일과 생일이다.
	Owner string `json:"owner"`
	// 오늘부터 남은 날. 오늘이거나 이미 시작한 일정이면 0이다.
	DaysLeft int `json:"daysLeft"`
}

type widgetPet struct {
	// 캐릭터 이름. 아직 짓지 않았으면 그 사람의 닉네임이다.
	Name  string   `json:"name"`
	Level int      `json:"level"`
	Stats petStats `json:"stats"`
	// 성별을 골라 캐릭터가 생겼는지
	Ready bool `json:"ready"`
}

type widgetDiary struct {
	Mine    bool `json:"mine"`
	Partner bool `json:"partner"`
	// 상대가 오늘 쓴 글의 앞부분. 줄바꿈은 빈칸으로 바꾼다.
	PartnerBody string `json:"partnerBody"`
	// 오늘 두 사람 글에 달린 댓글 수
	Comments int `json:"comments"`
}

type widgetTrip struct {
	Traveler string `json:"traveler"`
	Name     string `json:"name"`
	FromMe   bool   `json:"fromMe"`
	// 지금 실을 따라 간 몫(0~1)
	Progress  float64   `json:"progress"`
	ArrivesAt time.Time `json:"arrivesAt"`
	// 지금부터 닿을 때까지 빠르기가 바뀌는 때마다 찍은 자리. 위젯은 점 사이를 고르게 간다고 보고 그리고,
	// 이어진 두 점의 몫이 같으면 만나서 멈춘 동안으로 본다.
	Track []widgetTrackPoint `json:"track"`
}

type widgetTrackPoint struct {
	At       time.Time `json:"at"`
	Progress float64   `json:"progress"`
}

// trackFrom은 now부터 닿을 때까지 빠르기가 바뀌는 때마다 간 몫을 적는다. 이미 닿았으면 점 하나다.
func (p tripPath) trackFrom(now time.Time) []widgetTrackPoint {
	track := []widgetTrackPoint{{At: now, Progress: p.progressAt(now)}}
	if !p.ArrivesAt.After(now) {
		return track
	}
	for _, leg := range p.legs() {
		if leg.from.After(now) && leg.from.Before(p.ArrivesAt) {
			track = append(track, widgetTrackPoint{At: leg.from, Progress: p.progressAt(leg.from)})
		}
	}
	return append(track, widgetTrackPoint{At: p.ArrivesAt, Progress: 1})
}

type widgetMap struct {
	Mine       *userLocation `json:"mine"`
	Partner    *userLocation `json:"partner"`
	DistanceKm *float64      `json:"distanceKm"`
	Trips      []widgetTrip  `json:"trips"`
}

type widgetFood struct {
	// 담은 순서로 매긴 도감 번호
	No         int      `json:"no"`
	Name       string   `json:"name"`
	Categories []string `json:"categories"`
}

type widgetFoods struct {
	// 오늘의 메뉴. 먹을 음식이 없으면 null이다.
	Today *widgetFood `json:"today"`
	Todo  int         `json:"todo"`
	Done  int         `json:"done"`
}

type widgetSummary struct {
	// 상대와 이어지지 않았으면 false이고 나머지는 비어 있다.
	Linked  bool          `json:"linked"`
	Now     time.Time     `json:"now"`
	Today   string        `json:"today"`
	Me      *widgetPerson `json:"me"`
	Partner *widgetPerson `json:"partner"`
	// 이 커플에서 내가 지금까지 찌른 횟수
	PokeTotal int             `json:"pokeTotal"`
	Schedule  *widgetSchedule `json:"schedule"`
	// mine은 상대가 돌보는 내 캐릭터, partner는 내가 돌보는 상대 캐릭터다.
	Pets  map[string]widgetPet `json:"pets"`
	Diary widgetDiary          `json:"diary"`
	Map   widgetMap            `json:"map"`
	Foods widgetFoods          `json:"foods"`
	// 위젯이 제 것 대신 쓸 문구와 주소. 예전 앱은 읽지 않는다.
	Texts          map[string]string `json:"texts"`
	Links          map[string]string `json:"links"`
	RefreshSeconds int               `json:"refreshSeconds"`
}

// GET /api/widget — 위젯들이 그릴 것을 한 번에 준다.
func (a *app) handleWidgetSummary(w http.ResponseWriter, r *http.Request) {
	u := currentUser(r)
	now := a.now()
	res := widgetSummary{Now: now, Today: formatDay(dayOf(now)), Texts: widgetTexts, Links: widgetLinks, RefreshSeconds: widgetRefreshSeconds}
	if u.CoupleID == nil {
		writeJSON(w, http.StatusOK, res)
		return
	}
	ctx := r.Context()
	partner, err := a.partnerOf(ctx, u)
	if errors.Is(err, pgx.ErrNoRows) {
		writeJSON(w, http.StatusOK, res)
		return
	}
	if err != nil {
		a.internalError(w, r, err)
		return
	}
	res.Linked = true
	mine, yours := widgetColorFirst, widgetColorSecond
	if u.ID > partner.ID {
		mine, yours = yours, mine
	}
	res.Me = &widgetPerson{ID: u.ID, Nickname: u.Nickname, Color: colorOr(u.Color, mine)}
	res.Partner = &widgetPerson{ID: partner.ID, Nickname: partner.Nickname, Color: colorOr(partner.Color, yours)}
	steps := []func() error{
		func() error {
			err := a.db.QueryRow(ctx, `select total from poke_totals where user_id = $1 and couple_id = $2`, u.ID, *u.CoupleID).Scan(&res.PokeTotal)
			if errors.Is(err, pgx.ErrNoRows) {
				return nil
			}
			return err
		},
		func() (err error) { res.Schedule, err = a.widgetScheduleOf(ctx, u, dayOf(now)); return },
		func() (err error) { res.Pets, err = a.widgetPetsOf(ctx, u, partner); return },
		func() (err error) { res.Diary, err = a.widgetDiaryOf(ctx, u, partner, dayOf(now)); return },
		func() (err error) { res.Map, err = a.widgetMapOf(ctx, u); return },
		func() (err error) { res.Foods, err = a.widgetFoodsOf(ctx, *u.CoupleID, dayOf(now)); return },
	}
	for _, step := range steps {
		if err := step(); err != nil {
			a.internalError(w, r, err)
			return
		}
	}
	writeJSON(w, http.StatusOK, res)
}

func colorOr(color *string, fallback string) string {
	if color == nil {
		return fallback
	}
	return *color
}

func (a *app) widgetScheduleOf(ctx context.Context, u user, today day) (*widgetSchedule, error) {
	to := today.AddDate(0, 0, widgetUpcomingDays)
	schedules, err := a.schedulesBetween(ctx, *u.CoupleID, today, to)
	if err != nil {
		return nil, err
	}
	anniversaries, err := a.coupleAnniversaries(ctx, *u.CoupleID, today, to)
	if err != nil {
		return nil, err
	}
	return nextWidgetSchedule(schedules, anniversaries, u.ID, today), nil
}

// nextWidgetSchedule은 오늘 걸쳐 있거나 오늘 뒤에 시작하는 것 가운데 가장 이른 하나다. 같은 날이면 기념일이 앞이다.
// schedules와 anniversaries는 날짜순이어야 한다.
func nextWidgetSchedule(schedules []schedule, anniversaries []anniversary, myID string, today day) *widgetSchedule {
	var next *widgetSchedule
	var nextDay string
	todayText := formatDay(today)
	for _, an := range anniversaries {
		if an.Day < todayText {
			continue
		}
		next, nextDay = &widgetSchedule{Title: an.Title, StartsOn: an.Day, EndsOn: an.Day, Owner: "anniversary"}, an.Day
		break
	}
	for _, s := range schedules {
		if s.EndsOn < todayText {
			continue
		}
		// 이미 시작한 일정은 오늘 일정으로 친다.
		on := max(s.StartsOn, todayText)
		if next == nil || on < nextDay {
			owner := "partner"
			if s.Together {
				owner = "both"
			} else if s.AuthorID == myID {
				owner = "me"
			}
			next, nextDay = &widgetSchedule{Title: s.Title, StartsOn: s.StartsOn, EndsOn: s.EndsOn, StartTime: s.StartTime, Owner: owner}, on
		}
		break
	}
	if next != nil {
		if d, err := parseDay(nextDay); err == nil {
			next.DaysLeft = int(d.Sub(today).Hours() / 24)
		}
	}
	return next
}

func (a *app) widgetPetsOf(ctx context.Context, me, partner user) (map[string]widgetPet, error) {
	pets := map[string]widgetPet{}
	for key, owner := range map[string]user{"mine": me, "partner": partner} {
		var gender, name *string
		if err := a.db.QueryRow(ctx, `select pet_gender, pet_name from users where id = $1`, owner.ID).Scan(&gender, &name); err != nil {
			return nil, err
		}
		cares, err := a.petCares(ctx, a.db, owner.ID)
		if err != nil {
			return nil, err
		}
		affection, err := petAffectionOf(ctx, a.db, owner.ID, false)
		if err != nil {
			return nil, err
		}
		pet := widgetPet{Name: owner.Nickname, Level: affection.Level, Stats: petStatsOf(cares, a.now()), Ready: gender != nil}
		if name != nil && *name != "" {
			pet.Name = *name
		}
		pets[key] = pet
	}
	return pets, nil
}

func (a *app) widgetDiaryOf(ctx context.Context, me, partner user, today day) (widgetDiary, error) {
	var diary widgetDiary
	rows, err := a.db.Query(ctx, `select e.user_id::text, e.body, (select count(*) from comments c where c.entry_id = e.id)
		from entries e where e.day = $1 and e.user_id in ($2, $3)`, today, me.ID, partner.ID)
	if err != nil {
		return diary, err
	}
	defer rows.Close()
	for rows.Next() {
		var userID, body string
		var comments int
		if err := rows.Scan(&userID, &body, &comments); err != nil {
			return diary, err
		}
		diary.Comments += comments
		if userID == me.ID {
			diary.Mine = true
			continue
		}
		diary.Partner = true
		diary.PartnerBody = widgetSnippet(body)
	}
	return diary, rows.Err()
}

// widgetSnippet은 글을 한 줄로 펴고 앞부분만 남긴다.
func widgetSnippet(body string) string {
	line := strings.Join(strings.Fields(body), " ")
	if utf8.RuneCountInString(line) <= widgetDiaryRunes {
		return line
	}
	return string([]rune(line)[:widgetDiaryRunes]) + "…"
}

func (a *app) widgetMapOf(ctx context.Context, u user) (widgetMap, error) {
	res := widgetMap{Trips: []widgetTrip{}}
	locations, err := a.locationsOf(ctx, u)
	if err != nil {
		return res, err
	}
	res.Mine, res.Partner, res.DistanceKm = locations.Mine, locations.Partner, locations.DistanceKm
	state, err := a.mapStateOf(ctx, a.db, u)
	if err != nil {
		return res, err
	}
	for _, t := range state.Trips {
		spec, ok := findTraveler(t.Traveler)
		if !ok {
			continue
		}
		path := tripPath{From: t.From, To: t.To, Km: t.DistanceKm, StartedAt: t.StartedAt, ArrivesAt: t.ArrivesAt, Pauses: t.Pauses}
		res.Trips = append(res.Trips, widgetTrip{Traveler: t.Traveler, Name: spec.Name, FromMe: t.FromMe, Progress: path.progressAt(state.Now), ArrivesAt: t.ArrivesAt,
			Track: path.trackFrom(state.Now)})
	}
	return res, nil
}

func (a *app) widgetFoodsOf(ctx context.Context, coupleID string, today day) (widgetFoods, error) {
	var res widgetFoods
	rows, err := a.db.Query(ctx, `select name, categories, eaten_on is not null from food_items where couple_id = $1 order by created_at, id`, coupleID)
	if err != nil {
		return res, err
	}
	defer rows.Close()
	var todo []widgetFood
	for no := 1; rows.Next(); no++ {
		food := widgetFood{No: no}
		var eaten bool
		if err := rows.Scan(&food.Name, &food.Categories, &eaten); err != nil {
			return res, err
		}
		if eaten {
			res.Done++
			continue
		}
		if food.Categories == nil {
			food.Categories = []string{}
		}
		todo = append(todo, food)
	}
	if err := rows.Err(); err != nil {
		return res, err
	}
	res.Todo = len(todo)
	if len(todo) > 0 {
		res.Today = &todo[dailyPick(coupleID, today, len(todo))]
	}
	return res, nil
}

// dailyPick은 0부터 n-1 가운데 하나를 고른다. 같은 커플이 같은 날 물으면 늘 같은 값이라 두 사람 위젯에 같은 메뉴가 뜬다.
func dailyPick(coupleID string, today day, n int) int {
	h := fnv.New32a()
	h.Write([]byte(coupleID + formatDay(today)))
	return int(h.Sum32() % uint32(n))
}

// pokeBursts는 위젯에서 연달아 누른 찌르기를 사람마다 모아 둔다.
// 위젯은 누를 때마다 요청을 하나씩 보내서, 그대로 받으면 누른 만큼 푸시가 나간다.
type pokeBursts struct {
	mu      sync.Mutex
	pending map[string]int
}

// add는 userID의 찌르기를 하나 더하고, 새로 모으기 시작했는지 알려 준다.
func (b *pokeBursts) add(userID string) (started bool) {
	b.mu.Lock()
	defer b.mu.Unlock()
	if b.pending == nil {
		b.pending = map[string]int{}
	}
	count, ok := b.pending[userID]
	b.pending[userID] = min(count+1, pokesPerRequestMax)
	return !ok
}

// take는 userID가 모은 찌르기 수를 꺼내고 비운다.
func (b *pokeBursts) take(userID string) int {
	b.mu.Lock()
	defer b.mu.Unlock()
	count := b.pending[userID]
	delete(b.pending, userID)
	return count
}

// POST /api/widget/poke — 위젯의 콕 찌르기 버튼. 한 번 누른 것을 모아 두었다가 pokeMinInterval 뒤에 한꺼번에 찌른다.
func (a *app) handleWidgetPoke(w http.ResponseWriter, r *http.Request) {
	u := currentUser(r)
	if u.CoupleID == nil {
		writeError(w, http.StatusForbidden, "아직 상대와 연결되지 않았습니다")
		return
	}
	if a.pokeBursts.add(u.ID) {
		time.AfterFunc(pokeMinInterval, func() { a.flushWidgetPokes(u.ID) })
	}
	w.WriteHeader(http.StatusAccepted)
}

// flushWidgetPokes는 모아 둔 찌르기를 한 번에 보낸다. 앱에서 방금 찔러서 거절되면 모은 것은 버린다.
func (a *app) flushWidgetPokes(userID string) {
	count := a.pokeBursts.take(userID)
	if count == 0 {
		return
	}
	ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()
	u, err := a.getUser(ctx, userID)
	if err != nil || u.CoupleID == nil {
		return
	}
	accepted, _, err := a.pokePartner(ctx, u, count)
	if err != nil {
		log.Printf("widget poke: %v", err)
		return
	}
	if accepted {
		a.changes.bump(*u.CoupleID, "", a.now(), areaPoke)
	}
}
