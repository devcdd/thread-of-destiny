package widget

import (
	"context"
	"errors"
	"hash/fnv"
	"log"
	"maps"
	"net/http"
	"strings"
	"sync"
	"time"
	"unicode/utf8"

	"github.com/jackc/pgx/v5"

	"thread-of-destiny/server/internal/core"
	"thread-of-destiny/server/internal/geo"
	"thread-of-destiny/server/internal/httpx"
	"thread-of-destiny/server/internal/pet"
	"thread-of-destiny/server/internal/schedule"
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
// 화면에 늘 있는 음식 카테고리를 더하면 widgetTexts에 "food.category.<id>"로 이름을 넣는다. 두 사람이 직접 추가한 것은 widgetTextsOf가 넣는다.
var (
	widgetTexts = map[string]string{}
	widgetLinks = map[string]string{}
)

// 색을 고르지 않은 사람에게 주는 기본 색. 화면의 colorsOf와 같이 id가 앞선 사람이 파랑이다.
const widgetColorFirst, widgetColorSecond = "#5b7fa6", "#c4697c"

// POST /api/widget/token — 이 기기의 위젯이 쓸 토큰을 새로 준다. 토큰은 해시만 저장해서 다시 볼 수 없다.
func (a *Service) HandleCreateWidgetToken(w http.ResponseWriter, r *http.Request) error {
	ctx := r.Context()
	u := core.CurrentUser(r)
	token := core.RandomToken(32)
	if _, err := a.DB.Exec(ctx, `insert into widget_tokens (token_hash, user_id) values ($1, $2)`, core.HashToken(token), u.ID); err != nil {
		return err
	}
	if _, err := a.DB.Exec(ctx, `delete from widget_tokens where user_id = $1 and token_hash not in (
		select token_hash from widget_tokens where user_id = $1 order by created_at desc limit $2)`, u.ID, widgetTokensPerUser); err != nil {
		return err
	}
	return httpx.WriteJSON(w, http.StatusOK, map[string]string{"token": token})
}

// DELETE /api/widget/token — Authorization에 실린 위젯 토큰을 지운다. 로그아웃할 때 화면이 부른다.
func (a *Service) HandleDeleteWidgetToken(w http.ResponseWriter, r *http.Request) error {
	token, err := core.BearerToken(r.Header.Get("Authorization"))
	if err != nil {
		return httpx.Error(http.StatusUnauthorized, err.Error())
	}
	if _, err := a.DB.Exec(r.Context(), `delete from widget_tokens where token_hash = $1`, core.HashToken(token)); err != nil {
		return err
	}
	return httpx.NoContent(w)
}

// RequireWidget은 위젯 토큰으로 들어온 요청을 들인다. 위젯이 주기적으로 부르는 것이라 접속 기록(markActive)에는 넣지 않는다.
func (a *Service) RequireWidget(next httpx.Handler) httpx.Handler {
	return func(w http.ResponseWriter, r *http.Request) error {
		token, err := core.BearerToken(r.Header.Get("Authorization"))
		if err != nil {
			return httpx.Error(http.StatusUnauthorized, err.Error())
		}
		var userID string
		err = a.DB.QueryRow(r.Context(), `select user_id::text from widget_tokens where token_hash = $1`, core.HashToken(token)).Scan(&userID)
		if err != nil {
			return httpx.NoRows(err, http.StatusUnauthorized, "위젯 토큰이 올바르지 않아요")
		}
		u, err := a.GetUser(r.Context(), userID)
		if err != nil {
			return httpx.Error(http.StatusUnauthorized, "사용자를 찾지 못했어요")
		}
		if u.LeavingOn != nil {
			return httpx.Error(http.StatusForbidden, "탈퇴를 신청한 계정이에요. 되돌린 뒤에 쓸 수 있어요")
		}
		return next(w, r.WithContext(context.WithValue(r.Context(), core.CtxKey{}, u)))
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
	// both는 함께하는 일정, anniversary는 기념일과 생일이다. 한 사람 일정은 고르지 않는다.
	Owner string `json:"owner"`
	// 오늘부터 남은 날. 오늘이거나 이미 시작한 일정이면 0이다.
	DaysLeft int `json:"daysLeft"`
}

type widgetPet struct {
	// 캐릭터 이름. 아직 짓지 않았으면 그 사람의 닉네임이다.
	Name  string       `json:"name"`
	Level int          `json:"level"`
	Stats pet.PetStats `json:"stats"`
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
func trackFrom(p geo.TripPath, now time.Time) []widgetTrackPoint {
	track := []widgetTrackPoint{{At: now, Progress: p.ProgressAt(now)}}
	if !p.ArrivesAt.After(now) {
		return track
	}
	for _, leg := range p.Legs() {
		if leg.From.After(now) && leg.From.Before(p.ArrivesAt) {
			track = append(track, widgetTrackPoint{At: leg.From, Progress: p.ProgressAt(leg.From)})
		}
	}
	return append(track, widgetTrackPoint{At: p.ArrivesAt, Progress: 1})
}

type widgetMap struct {
	Mine       *geo.UserLocation `json:"mine"`
	Partner    *geo.UserLocation `json:"partner"`
	DistanceKm *float64          `json:"distanceKm"`
	Trips      []widgetTrip      `json:"trips"`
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
	Calendar  *widgetCalendar `json:"calendar"`
	// mine은 상대가 돌보는 내 캐릭터, partner는 내가 돌보는 상대 캐릭터다.
	Pets  map[string]widgetPet `json:"pets"`
	Diary widgetDiary          `json:"diary"`
	Map   widgetMap            `json:"map"`
	Foods widgetFoods          `json:"foods"`
	// 위젯이 제 것 대신 쓸 문구와 주소. 예전 앱은 읽지 않는다. 일정 위젯의 주소(schedule)는 고른 날의 캘린더로 요청마다 바꿔 준다.
	Texts          map[string]string `json:"texts"`
	Links          map[string]string `json:"links"`
	RefreshSeconds int               `json:"refreshSeconds"`
}

// GET /api/widget — 위젯들이 그릴 것을 한 번에 준다.
func (a *Service) HandleWidgetSummary(w http.ResponseWriter, r *http.Request) error {
	u := core.CurrentUser(r)
	now := a.Now()
	res := widgetSummary{Now: now, Today: core.FormatDay(core.DayOf(now)), Texts: widgetTexts, Links: widgetLinks, RefreshSeconds: widgetRefreshSeconds}
	if u.CoupleID == nil {
		return httpx.WriteJSON(w, http.StatusOK, res)
	}
	ctx := r.Context()
	partner, err := a.PartnerOf(ctx, u)
	if errors.Is(err, pgx.ErrNoRows) {
		return httpx.WriteJSON(w, http.StatusOK, res)
	}
	if err != nil {
		return err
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
			err := a.DB.QueryRow(ctx, `select total from poke_totals where user_id = $1 and couple_id = $2`, u.ID, *u.CoupleID).Scan(&res.PokeTotal)
			if errors.Is(err, pgx.ErrNoRows) {
				return nil
			}
			return err
		},
		func() error {
			next, day, err := a.widgetScheduleOf(ctx, u, now)
			if next != nil {
				res.Schedule = next
				res.Links = map[string]string{"schedule": "/calendar?day=" + day}
				for key, link := range widgetLinks {
					if key != "schedule" {
						res.Links[key] = link
					}
				}
			}
			return err
		},
		func() (err error) { res.Calendar, err = a.widgetCalendarOf(ctx, u, core.DayOf(now)); return },
		func() (err error) { res.Pets, err = a.widgetPetsOf(ctx, u, partner); return },
		func() (err error) { res.Diary, err = a.widgetDiaryOf(ctx, u, partner, core.DayOf(now)); return },
		func() (err error) { res.Map, err = a.widgetMapOf(ctx, u); return },
		func() (err error) { res.Foods, err = a.widgetFoodsOf(ctx, *u.CoupleID, core.DayOf(now)); return },
		func() (err error) { res.Texts, err = a.widgetTextsOf(ctx, *u.CoupleID, res.Pets, res.Map); return },
	}
	for _, step := range steps {
		if err := step(); err != nil {
			return err
		}
	}
	return httpx.WriteJSON(w, http.StatusOK, res)
}

func colorOr(color *string, fallback string) string {
	if color == nil {
		return fallback
	}
	return *color
}

// widgetScheduleOf는 위젯에 띄울 다음 함께하는 날과 그날(YYYY-MM-DD)을 돌려준다. 없으면 nil과 빈 글이다.
func (a *Service) widgetScheduleOf(ctx context.Context, u core.User, now time.Time) (*widgetSchedule, string, error) {
	today := core.DayOf(now)
	to := today.AddDate(0, 0, widgetUpcomingDays)
	schedules, err := a.Schedule.SchedulesBetween(ctx, *u.CoupleID, today, to)
	if err != nil {
		return nil, "", err
	}
	anniversaries, err := a.Schedule.CoupleAnniversaries(ctx, *u.CoupleID, today, to)
	if err != nil {
		return nil, "", err
	}
	next, day := nextWidgetSchedule(schedules, anniversaries, today, now.In(core.KST).Format("15:04"))
	return next, day, nil
}

// 같은 날에 겹쳤을 때의 순서. 기념일, 그날 시작하는 일정, 앞에서 이어지는 일정 순이다.
const (
	rankAnniversary = iota
	rankStarting
	rankOngoing
)

// nextWidgetSchedule은 끄적끄적 머리 띠(apps/web/src/shared/lib/dday.ts의 nextTogetherDay)와 같은 규칙이라 둘을 같이 고친다.
// 기념일과 함께하는 일정 가운데 가까운 날이 먼저고, 이미 시작한 일정은 오늘로 친다.
// 같은 날이면 기념일, 그날 시작하는 일정, 앞에서 이어지는 일정 순이다. 오늘 끝나는 시각이 지난 일정과 놀도감에 본 날을 적어 생긴 일정은 건너뛴다.
// clock은 한국 시간의 지금 시각(HH:MM)이고, schedules는 날짜순이어야 한다.
// 고른 것과 그날(이미 시작한 일정이면 오늘)을 돌려준다. 없으면 nil과 빈 글이다.
func nextWidgetSchedule(schedules []schedule.Schedule, anniversaries []core.Anniversary, today core.Day, clock string) (*widgetSchedule, string) {
	var (
		next     *widgetSchedule
		nextDay  string
		nextRank int
	)
	todayText := core.FormatDay(today)
	// 같은 날 같은 순위면 먼저 본 것을 둔다. 일정은 종일 먼저, 그다음 시작 시각순으로 온다.
	offer := func(day string, rank int, candidate widgetSchedule) {
		if next == nil || day < nextDay || (day == nextDay && rank < nextRank) {
			next, nextDay, nextRank = &candidate, day, rank
		}
	}
	for _, an := range anniversaries {
		if an.Day >= todayText {
			offer(an.Day, rankAnniversary, widgetSchedule{Title: an.Title, StartsOn: an.Day, EndsOn: an.Day, Owner: "anniversary"})
		}
	}
	for _, s := range schedules {
		// 끝나는 시각이 없으면 그날이 지나야 끝난 것으로 본다.
		over := s.EndsOn < todayText || (s.EndsOn == todayText && s.EndTime != nil && *s.EndTime <= clock)
		if !s.Together || s.FromSeen || over {
			continue
		}
		day, rank := s.StartsOn, rankStarting
		if s.StartsOn < todayText {
			day, rank = todayText, rankOngoing
		}
		offer(day, rank, widgetSchedule{Title: s.Title, StartsOn: s.StartsOn, EndsOn: s.EndsOn, StartTime: s.StartTime, Owner: "both"})
	}
	if next == nil {
		return nil, ""
	}
	if d, err := core.ParseDay(nextDay); err == nil {
		next.DaysLeft = int(d.Sub(today).Hours() / 24)
	}
	return next, nextDay
}

func (a *Service) widgetPetsOf(ctx context.Context, me, partner core.User) (map[string]widgetPet, error) {
	pets := map[string]widgetPet{}
	for key, owner := range map[string]core.User{"mine": me, "partner": partner} {
		var gender, name *string
		if err := a.DB.QueryRow(ctx, `select pet_gender, pet_name from users where id = $1`, owner.ID).Scan(&gender, &name); err != nil {
			return nil, err
		}
		cares, err := a.Pet.PetCares(ctx, a.DB, owner.ID)
		if err != nil {
			return nil, err
		}
		affection, err := pet.PetAffectionOf(ctx, a.DB, owner.ID, false)
		if err != nil {
			return nil, err
		}
		pet := widgetPet{Name: owner.Nickname, Level: affection.Level, Stats: pet.PetStatsOf(cares, a.Now()), Ready: gender != nil}
		if name != nil && *name != "" {
			pet.Name = *name
		}
		pets[key] = pet
	}
	return pets, nil
}

func (a *Service) widgetDiaryOf(ctx context.Context, me, partner core.User, today core.Day) (widgetDiary, error) {
	var diary widgetDiary
	rows, err := a.DB.Query(ctx, `select e.user_id::text, e.body, (select count(*) from comments c where c.entry_id = e.id)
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

func (a *Service) widgetMapOf(ctx context.Context, u core.User) (widgetMap, error) {
	res := widgetMap{Trips: []widgetTrip{}}
	locations, err := a.Geo.LocationsOf(ctx, u)
	if err != nil {
		return res, err
	}
	res.Mine, res.Partner, res.DistanceKm = locations.Mine, locations.Partner, locations.DistanceKm
	state, err := a.Geo.MapStateOf(ctx, a.DB, u)
	if err != nil {
		return res, err
	}
	for _, t := range state.Trips {
		spec, ok := geo.FindTraveler(t.Traveler)
		if !ok {
			continue
		}
		path := geo.TripPath{From: t.From, To: t.To, Km: t.DistanceKm, StartedAt: t.StartedAt, ArrivesAt: t.ArrivesAt, Pauses: t.Pauses}
		res.Trips = append(res.Trips, widgetTrip{Traveler: t.Traveler, Name: spec.Name, FromMe: t.FromMe, Progress: path.ProgressAt(state.Now), ArrivesAt: t.ArrivesAt,
			Track: trackFrom(path, state.Now)})
	}
	return res, nil
}

func (a *Service) widgetFoodsOf(ctx context.Context, coupleID string, today core.Day) (widgetFoods, error) {
	var res widgetFoods
	rows, err := a.DB.Query(ctx, `select no, name, categories || custom_categories::text[], eaten_on is not null from food_items where couple_id = $1 order by created_at, id`, coupleID)
	if err != nil {
		return res, err
	}
	defer rows.Close()
	var todo []widgetFood
	for rows.Next() {
		var (
			food  widgetFood
			eaten bool
		)
		if err := rows.Scan(&food.No, &food.Name, &food.Categories, &eaten); err != nil {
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

// widgetTextsOf는 widgetTexts에 두 사람이 직접 추가한 음식 카테고리의 이름을 더한다. 위젯은 이름을 모르는 카테고리를 id 그대로 그린다.
// 이미 깔린 앱이 까닭이 다른 두 경우에 같은 안내를 보여 주는 자리에는 지금 맞는 문구를 넣는다.
func (a *Service) widgetTextsOf(ctx context.Context, coupleID string, pets map[string]widgetPet, m widgetMap) (map[string]string, error) {
	texts := maps.Clone(widgetTexts)
	if !pets["mine"].Ready {
		// 내 캐릭터는 상대만 고를 수 있다. 둘 다 없으면 두 칸에 같은 문구가 나온다.
		texts["pet.create"] = "상대가 고르면 여기에 나와요"
		if !pets["partner"].Ready {
			texts["pet.create"] = "앱에서 서로의 캐릭터를 골라 주세요"
		}
	}
	if m.Mine != nil && m.Partner != nil {
		// 두 사람 위치가 다 있는데 안내가 보이면 지도 그림을 못 받은 것이다.
		texts["map.register"] = "잠시 뒤에 다시 보여 줄게요"
	}
	rows, err := a.DB.Query(ctx, `select id::text, name from food_categories where couple_id = $1`, coupleID)
	if err != nil {
		return nil, err
	}
	var id, name string
	_, err = pgx.ForEachRow(rows, []any{&id, &name}, func() error {
		texts["food.category."+id] = name
		return nil
	})
	return texts, err
}

// dailyPick은 0부터 n-1 가운데 하나를 고른다. 같은 커플이 같은 날 물으면 늘 같은 값이라 두 사람 위젯에 같은 메뉴가 뜬다.
func dailyPick(coupleID string, today core.Day, n int) int {
	h := fnv.New32a()
	h.Write([]byte(coupleID + core.FormatDay(today)))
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
	b.pending[userID] = min(count+1, core.PokesPerRequestMax)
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

// POST /api/widget/poke — 위젯의 콕 찌르기 버튼. 한 번 누른 것을 모아 두었다가 core.PokeMinInterval 뒤에 한꺼번에 찌른다.
func (a *Service) HandleWidgetPoke(w http.ResponseWriter, r *http.Request) error {
	u := core.CurrentUser(r)
	if u.CoupleID == nil {
		return core.ErrNoPartner
	}
	if a.pokeBursts.add(u.ID) {
		time.AfterFunc(core.PokeMinInterval, func() { a.flushWidgetPokes(u.ID) })
	}
	w.WriteHeader(http.StatusAccepted)
	return nil
}

// flushWidgetPokes는 모아 둔 찌르기를 한 번에 보낸다. 앱에서 방금 찔러서 거절되면 모은 것은 버린다.
func (a *Service) flushWidgetPokes(userID string) {
	count := a.pokeBursts.take(userID)
	if count == 0 {
		return
	}
	ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()
	u, err := a.GetUser(ctx, userID)
	if err != nil || u.CoupleID == nil {
		return
	}
	accepted, _, err := a.PokePartner(ctx, u, count)
	if err != nil {
		log.Printf("widget poke: %v", err)
		return
	}
	if accepted {
		a.Changes.Bump(*u.CoupleID, "", a.Now(), core.AreaPoke)
	}
}
