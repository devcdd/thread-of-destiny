package geo

import (
	"context"
	"errors"
	"fmt"
	"math"
	"net/http"
	"slices"
	"strconv"
	"time"
	"unicode/utf8"

	"github.com/jackc/pgx/v5"

	"thread-of-destiny/server/internal/core"
	"thread-of-destiny/server/internal/httpx"
)

// 지도에서 상대에게 보내는 이동 수단. 두 사람이 같은 마커를 본다.
// kmh는 화면의 apps/web/src/features/map/travel.ts와 같아야 목록의 걸리는 시간과 실제로 가는 시간이 맞는다.
// 완주 보상은 거리(km)에 pointsPerKm을 곱하고 maxPoints에서 자른다. 느린 것일수록 오래 걸려서 km당 많이 준다.
type travelerSpec struct {
	ID          string
	Name        string
	Kmh         float64
	PointsPerKm float64
	MaxPoints   int
}

var travelerSpecs = []travelerSpec{
	{ID: "turtle", Name: "거북이", Kmh: 0.3, PointsPerKm: 20, MaxPoints: 2000},
	{ID: "rabbit", Name: "토끼", Kmh: 56, PointsPerKm: 0.7, MaxPoints: 150},
	{ID: "bolt", Name: "우사인 볼트", Kmh: 37.6, PointsPerKm: 1, MaxPoints: 200},
	{ID: "pigeon", Name: "비둘기", Kmh: 80, PointsPerKm: 0.6, MaxPoints: 120},
	{ID: "eagle", Name: "독수리", Kmh: 160, PointsPerKm: 0.4, MaxPoints: 70},
	{ID: "train", Name: "기차", Kmh: 100, PointsPerKm: 0.5, MaxPoints: 100},
	{ID: "plane", Name: "비행기", Kmh: 900, PointsPerKm: 0.1, MaxPoints: 20},
	{ID: "rocket", Name: "로켓", Kmh: 27_900},
	{ID: "light", Name: "빛", Kmh: 299_792.458 * 3600},
}

// 두 사람이 보낸 것이 실 위에서 만나면 두 사람에게 주는 실타래와, 사람마다 하루(한국 날짜)에 받을 수 있는 횟수.
// 빛처럼 바로 닿는 것을 번갈아 보내 계속 받지 못하게 막는다.
const meetPoints, meetRewardsPerDay = 20, 3

// 만나면 두 사람이 보낸 것이 그 자리에 이만큼 머물다 다시 간다.
const meetPause = 5 * time.Minute

// 다시 갈 때는 부스터를 써서, 머문 시간만큼 밀린 길을 이 시간 안에 따라잡는다. 그래서 도착은 이만큼만 늦다.
const MeetBoost = 5 * time.Second

// 부스터를 쓰는 동안의 빠르기는 평소의 몇 배인지.
const boostRate = float64(meetPause) / float64(MeetBoost)

// 만날 때나 도착할 때가 된 것을 이 간격으로 보고 알린다.
const MapMeetingTick = 5 * time.Second

// 출발하고 이만큼 안에 닿은 것은 보낸 사람이 아직 지도를 보고 있어서 도착을 따로 알리지 않는다.
const arrivalNoticeAfter = 10 * time.Second

// 상대가 출발 소식을 보고 마주 출발할 만한 시간. 이보다 빨리 닿는 것에는 마주 출발하자고 권하지 않는다.
const answerableTrip = 10 * time.Minute

// 찾아가기 알림을 누르면 꺼 둔 운명의 실을 켜고 지도를 연다(apps/web/src/app/router.ts의 travel).
const travelPath = "/settings/map?travel=1"

func FindTraveler(id string) (travelerSpec, bool) {
	for _, spec := range travelerSpecs {
		if spec.ID == id {
			return spec, true
		}
	}
	return travelerSpec{}, false
}

// travelDuration은 km를 쉬지 않고 가는 데 걸리는 시간이다.
func travelDuration(km, kmh float64) time.Duration {
	return time.Duration(km / kmh * float64(time.Hour))
}

// tripReward는 km를 완주했을 때 받는 실타래다. 주는 수단이면 아주 가까워도 1개는 준다.
func tripReward(spec travelerSpec, km float64) int {
	if spec.PointsPerKm <= 0 || spec.MaxPoints <= 0 {
		return 0
	}
	return min(spec.MaxPoints, max(1, int(math.Round(km*spec.PointsPerKm))))
}

type latLng struct {
	Lat float64 `json:"lat"`
	Lng float64 `json:"lng"`
}

// TripPath는 출발한 곳과 가는 곳, 그리고 언제 출발해 언제 닿는지다.
// Pauses는 만나서 멈추기 시작한 때들이다. 멈출 때마다 meetPause만큼 머물고, 다시 갈 때 부스터로 밀린 길을 따라잡는다.
// ArrivesAt은 그렇게 머물고 따라잡은 시간까지 넣은 때다.
type TripPath struct {
	From, To  latLng
	Km        float64
	StartedAt time.Time
	ArrivesAt time.Time
	Pauses    []time.Time
}

// tripLeg는 from부터 다음 구간이 시작할 때까지 평소 빠르기의 rate배로 간다. 멈춘 동안은 0, 부스터를 쓰는 동안은 boostRate다.
type tripLeg struct {
	From time.Time
	rate float64
}

// Legs는 출발부터 빠르기가 바뀌는 때마다 끊은 구간들이다. 마지막 구간은 평소 빠르기로 끝없이 이어진다.
// 멈춘 동안 또 만나면 마지막에 만난 때부터 meetPause 뒤에 다시 가고, 부스터를 쓰다가 또 만나면 못 따라잡은 길을 다음 부스터로 넘긴다.
func (p TripPath) Legs() []tripLeg {
	pauses := slices.Clone(p.Pauses)
	slices.SortFunc(pauses, time.Time.Compare)
	legs := []tripLeg{{From: p.StartedAt, rate: 1}}
	// 멈춰서 밀린 길을 평소 빠르기로 가는 시간으로 센 것.
	var owed time.Duration
	var boostFrom time.Time
	for i := 0; i < len(pauses); {
		start, end := pauses[i], pauses[i].Add(meetPause)
		for i++; i < len(pauses) && !pauses[i].After(end); i++ {
			end = pauses[i].Add(meetPause)
		}
		if start.Before(p.StartedAt) {
			start = p.StartedAt
		}
		if last := legs[len(legs)-1]; len(legs) > 1 && last.From.After(start) {
			legs = legs[:len(legs)-1]
			owed -= time.Duration(float64(start.Sub(boostFrom)) * boostRate)
		} else {
			owed = 0
		}
		owed += end.Sub(start)
		boostFrom = end
		legs = append(legs, tripLeg{From: start, rate: 0}, tripLeg{From: end, rate: boostRate},
			tripLeg{From: end.Add(time.Duration(float64(owed) / boostRate)), rate: 1})
	}
	return legs
}

// goneAt은 t까지 간 길을 평소 빠르기로 가는 시간으로 센 것이다.
func goneAt(legs []tripLeg, t time.Time) time.Duration {
	var gone float64
	for i, leg := range legs {
		until := t
		if i+1 < len(legs) && legs[i+1].From.Before(t) {
			until = legs[i+1].From
		}
		if until.After(leg.From) {
			gone += float64(until.Sub(leg.From)) * leg.rate
		}
	}
	return time.Duration(gone)
}

// moving은 쉬지 않고 평소 빠르기로 갈 때 걸리는 시간이다.
func (p TripPath) moving() time.Duration {
	return goneAt(p.Legs(), p.ArrivesAt)
}

// ProgressAt은 t에 실을 따라 간 몫(0~1)이다.
func (p TripPath) ProgressAt(t time.Time) float64 {
	legs := p.Legs()
	moving := goneAt(legs, p.ArrivesAt)
	if moving <= 0 {
		return 1
	}
	return min(1, max(0, float64(goneAt(legs, t))/float64(moving)))
}

// WithPauses는 멈추는 때를 pauses로 바꾸고 도착을 거기에 맞춘다.
func (p TripPath) WithPauses(pauses []time.Time) TripPath {
	left := float64(p.moving())
	p.Pauses = pauses
	legs := p.Legs()
	for i, leg := range legs {
		if i+1 == len(legs) {
			p.ArrivesAt = leg.From.Add(time.Duration(left))
			break
		}
		span := float64(legs[i+1].From.Sub(leg.From)) * leg.rate
		if leg.rate > 0 && span >= left {
			p.ArrivesAt = leg.From.Add(time.Duration(left / leg.rate))
			break
		}
		left -= span
	}
	return p
}

// meetingOf는 a와 b가 같은 실의 양 끝에서 마주 보고 갈 때 만나는 때와 자리다.
// 출발한 곳이 다르거나(그새 위치를 바꿨거나) 한쪽이 먼저 닿으면 만나지 않는다.
// 둘이 간 몫을 더해 1이 되는 때를 찾는다. 멈추거나 부스터를 쓰면 그 몫이 느는 빠르기가 달라서, 빠르기가 바뀌는 때마다 끊어서 본다.
func meetingOf(a, b TripPath) (time.Time, latLng, bool) {
	if a.From != b.To || a.To != b.From || a.Km <= 0 || a.moving() <= 0 || b.moving() <= 0 {
		return time.Time{}, latLng{}, false
	}
	from, to := a.StartedAt, a.ArrivesAt
	if b.StartedAt.After(from) {
		from = b.StartedAt
	}
	if b.ArrivesAt.Before(to) {
		to = b.ArrivesAt
	}
	if !to.After(from) {
		return time.Time{}, latLng{}, false
	}
	cuts := []time.Time{from, to}
	for _, leg := range slices.Concat(a.Legs(), b.Legs()) {
		if leg.From.After(from) && leg.From.Before(to) {
			cuts = append(cuts, leg.From)
		}
	}
	slices.SortFunc(cuts, time.Time.Compare)
	gone := func(t time.Time) float64 { return a.ProgressAt(t) + b.ProgressAt(t) }
	for i := 1; i < len(cuts); i++ {
		g0, g1 := gone(cuts[i-1]), gone(cuts[i])
		if g0 > 1 || g1 < 1 || g1 <= g0 {
			continue
		}
		span := cuts[i].Sub(cuts[i-1])
		metAt := cuts[i-1].Add(time.Duration((1 - g0) / (g1 - g0) * float64(span)))
		ratio := a.ProgressAt(metAt)
		at := latLng{Lat: a.From.Lat + (a.To.Lat-a.From.Lat)*ratio, Lng: a.From.Lng + (a.To.Lng-a.From.Lng)*ratio}
		return metAt, at, true
	}
	return time.Time{}, latLng{}, false
}

type mapTrip struct {
	ID         string    `json:"id"`
	Traveler   string    `json:"traveler"`
	FromMe     bool      `json:"fromMe"`
	From       latLng    `json:"from"`
	To         latLng    `json:"to"`
	DistanceKm float64   `json:"distanceKm"`
	StartedAt  time.Time `json:"startedAt"`
	ArrivesAt  time.Time `json:"arrivesAt"`
	// 마주 오던 것과 만나 멈추는 때들. 만날 때마다 거기서 meetPauseSeconds만큼 머물고, 다시 갈 때 밀린 길을 meetBoostSeconds 안에 따라잡는다.
	Pauses []time.Time `json:"pauses"`
	// 내가 보낸 것이면 완주했을 때 받을 실타래. 오늘 이 수단으로 이미 받았거나 상대가 보낸 것이면 0이다.
	Reward int `json:"reward"`
	// 실을 따라 지나는 시/군/구. 출발할 때 구하지 못했으면 비어 있다.
	Regions []tripRegion `json:"regions"`
}

type mapMeeting struct {
	ID    string    `json:"id"`
	MetAt time.Time `json:"metAt"`
	At    latLng    `json:"at"`
}

type mapReward struct {
	Traveler string `json:"traveler"`
	Points   int    `json:"points"`
	// 오늘 이 수단으로 완주 보상을 이미 받았는지
	RewardedToday bool `json:"rewardedToday"`
}

type mapState struct {
	// 서버의 지금. 화면이 기기 시계와 차이를 맞춰서 두 사람의 마커가 같은 자리에 보이게 한다.
	Now   time.Time `json:"now"`
	Trips []mapTrip `json:"trips"`
	// 두 사람이 보낸 것이 가는 중에 만나는 때. 이미 만났어도 둘 다 가는 동안은 남는다.
	Meeting *mapMeeting `json:"meeting"`
	// 지금 거리로 수단마다 완주하면 받을 실타래. 두 사람 위치가 없으면 비어 있다.
	Rewards    []mapReward `json:"rewards"`
	MeetPoints int         `json:"meetPoints"`
	// 만남 보상을 하루에 받을 수 있는 횟수
	MeetRewardsPerDay int `json:"meetRewardsPerDay"`
	// 만나서 머무는 시간(초)
	MeetPauseSeconds int `json:"meetPauseSeconds"`
	// 다시 갈 때 머문 시간만큼 밀린 길을 부스터로 따라잡는 데 걸리는 시간.
	MeetBoostSeconds int `json:"meetBoostSeconds"`
	// 두 사람이 꽂은 깃발. 꽂은 순서이고, 뽑아 둔 것(hidden)도 들어 있다.
	Flags []MapFlag `json:"flags"`
	// 보는 사람이 깃발을 새로 꽂을 때 따지는 두 사람의 깃발 수 한도. 한도가 없으면 0이다.
	FlagsMax int `json:"flagsMax"`
	// 색을 따로 고르지 않은 깃발을 칠할 규칙별 색
	FlagColors flagColors `json:"flagColors"`
	// 상대가 위치 공유를 켜 둔 동안의 기기 위치. 공유하지 않으면 null이다.
	PartnerLive *liveLocation `json:"partnerLive"`
}

// rewardedTravelersToday는 userID가 오늘 완주 보상을 받은 수단이다.
func rewardedTravelersToday(ctx context.Context, q core.RowsQueryer, userID string, today core.Day) (map[string]bool, error) {
	rows, err := q.Query(ctx, `select traveler from map_trips where user_id = $1 and reward_day = $2 and reward > 0`, userID, today)
	if err != nil {
		return nil, err
	}
	ids, err := pgx.CollectRows(rows, pgx.RowTo[string])
	if err != nil {
		return nil, err
	}
	done := map[string]bool{}
	for _, id := range ids {
		done[id] = true
	}
	return done, nil
}

func (a *Service) MapStateOf(ctx context.Context, q core.Reader, u core.User) (mapState, error) {
	now := a.Now()
	state := mapState{Now: now, Trips: []mapTrip{}, Rewards: []mapReward{}, MeetPoints: meetPoints, MeetRewardsPerDay: meetRewardsPerDay,
		MeetPauseSeconds: int(meetPause / time.Second), MeetBoostSeconds: int(MeetBoost / time.Second), Flags: []MapFlag{}, FlagsMax: FlagsLimit(u)}
	done, err := rewardedTravelersToday(ctx, q, u.ID, core.DayOf(now))
	if err != nil {
		return state, err
	}
	rows, err := q.Query(ctx, `select id::text, traveler, user_id = $2, from_lat, from_lng, to_lat, to_lng, distance_km, started_at, arrives_at, pauses, regions
		from map_trips where couple_id = $1 and ended_at is null and claimed_at is null order by started_at`, *u.CoupleID, u.ID)
	if err != nil {
		return state, err
	}
	state.Trips, err = pgx.CollectRows(rows, func(row pgx.CollectableRow) (mapTrip, error) {
		var t mapTrip
		err := row.Scan(&t.ID, &t.Traveler, &t.FromMe, &t.From.Lat, &t.From.Lng, &t.To.Lat, &t.To.Lng, &t.DistanceKm, &t.StartedAt, &t.ArrivesAt, &t.Pauses, &t.Regions)
		if spec, ok := FindTraveler(t.Traveler); ok && t.FromMe && !done[t.Traveler] {
			t.Reward = tripReward(spec, t.DistanceKm)
		}
		if t.Pauses == nil {
			t.Pauses = []time.Time{}
		}
		if t.Regions == nil {
			t.Regions = []tripRegion{}
		}
		return t, err
	})
	if err != nil {
		return state, err
	}
	var meeting mapMeeting
	err = q.QueryRow(ctx, `select m.id::text, m.met_at, m.at_lat, m.at_lng
		from map_meetings m join map_trips ta on ta.id = m.trip_a join map_trips tb on tb.id = m.trip_b
		where m.couple_id = $1 and ta.ended_at is null and ta.claimed_at is null and tb.ended_at is null and tb.claimed_at is null
		order by m.met_at desc limit 1`, *u.CoupleID).Scan(&meeting.ID, &meeting.MetAt, &meeting.At.Lat, &meeting.At.Lng)
	switch {
	case err == nil:
		state.Meeting = &meeting
	case !errors.Is(err, pgx.ErrNoRows):
		return state, err
	}
	if state.Flags, err = MapFlagsOf(ctx, q, u); err != nil {
		return state, err
	}
	if state.FlagColors, err = flagColorsOf(ctx, q, u); err != nil {
		return state, err
	}
	if state.PartnerLive, err = partnerLiveOf(ctx, q, u, now); err != nil {
		return state, err
	}
	locations, err := a.LocationsOf(ctx, u)
	if err != nil {
		return state, err
	}
	if locations.DistanceKm != nil {
		for _, spec := range travelerSpecs {
			state.Rewards = append(state.Rewards, mapReward{Traveler: spec.ID, Points: tripReward(spec, *locations.DistanceKm), RewardedToday: done[spec.ID]})
		}
	}
	return state, nil
}

// GET /api/map — 두 사람이 지도에서 보낸 것, 둘이 만나는 때, 수단마다 받을 완주 보상, 꽂아 둔 깃발.
func (a *Service) HandleGetMap(w http.ResponseWriter, r *http.Request) error {
	return a.writeMapState(w, r)
}

// endedTrip은 위치가 바뀌어 도착하기 전에 끝난 찾아가기다.
type endedTrip struct{ userID, traveler string }

// endMovingTrips는 coupleID에서 아직 가는 중인 것을 끝내고, 아직 알리지 않은 만남을 지운다. 위치가 바뀌면 실이 달라져서 부른다.
// 이미 닿은 것은 보낸 사람이 눌러 완주 보상을 받을 수 있게 둔다.
func endMovingTrips(ctx context.Context, tx pgx.Tx, coupleID string, now time.Time) ([]endedTrip, error) {
	rows, err := tx.Query(ctx, `update map_trips set ended_at = $2 where couple_id = $1 and ended_at is null and claimed_at is null and arrives_at > $2
		returning user_id::text, traveler`, coupleID, now)
	if err != nil {
		return nil, err
	}
	ended, err := pgx.CollectRows(rows, func(row pgx.CollectableRow) (endedTrip, error) {
		var t endedTrip
		err := row.Scan(&t.userID, &t.traveler)
		return t, err
	})
	if err != nil {
		return nil, err
	}
	return ended, deleteStaleMeetings(ctx, tx, coupleID)
}

// endingTripsText는 위치를 바꾸거나 지우기 전에 묻는 말이다. 끝나는 찾아가기를 두 사람 것 모두 적는다.
func endingTripsText(ended []endedTrip, me, partnerName string, clears bool) string {
	var mine, theirs string
	for _, t := range ended {
		spec, _ := FindTraveler(t.traveler)
		if t.userID == me {
			mine = "내 " + spec.Name
		} else {
			theirs = partnerName + "님의 " + spec.Name
		}
	}
	subject := josa(mine+theirs, "이", "가")
	if mine != "" && theirs != "" {
		subject = josa(mine, "과", "와") + " " + josa(theirs, "이", "가")
	}
	why := "위치를 바꾸면 운명의 실이 달라져서"
	if clears {
		why = "위치를 지우면 운명의 실이 끊겨서"
	}
	return fmt.Sprintf("%s 가는 중인 %s 사라져요. 완주 보상도 받을 수 없어요.", why, subject)
}

// 아직 만나지 않은 채 지운 만남에서는, 계속 가는 쪽이 그 자리에 멈추지 않게 고쳐 둔 도착을 되돌린다.
func deleteStaleMeetings(ctx context.Context, tx pgx.Tx, coupleID string) error {
	rows, err := tx.Query(ctx, `delete from map_meetings m where m.couple_id = $1 and m.sent_at is null
			and exists (select 1 from map_trips t where t.id in (m.trip_a, m.trip_b) and t.ended_at is not null)
		returning m.trip_a::text, m.trip_b::text, m.met_at`, coupleID)
	if err != nil {
		return err
	}
	type gone struct {
		tripA, tripB string
		metAt        time.Time
	}
	meetings, err := pgx.CollectRows(rows, func(row pgx.CollectableRow) (gone, error) {
		var g gone
		err := row.Scan(&g.tripA, &g.tripB, &g.metAt)
		return g, err
	})
	if err != nil {
		return err
	}
	for _, m := range meetings {
		for _, tripID := range []string{m.tripA, m.tripB} {
			var path TripPath
			err := tx.QueryRow(ctx, `select started_at, arrives_at, pauses from map_trips where id::text = $1 and ended_at is null and claimed_at is null`, tripID).
				Scan(&path.StartedAt, &path.ArrivesAt, &path.Pauses)
			if errors.Is(err, pgx.ErrNoRows) {
				continue
			}
			if err != nil {
				return err
			}
			path = path.WithPauses(slices.DeleteFunc(slices.Clone(path.Pauses), m.metAt.Equal))
			if _, err := tx.Exec(ctx, `update map_trips set arrives_at = $2, pauses = $3 where id::text = $1`, tripID, path.ArrivesAt, pausesOf(path)); err != nil {
				return err
			}
		}
	}
	return nil
}

// pauses 열은 null을 받지 않아서 멈춘 적이 없으면 빈 배열을 넣는다.
func pausesOf(p TripPath) []time.Time {
	if p.Pauses == nil {
		return []time.Time{}
	}
	return p.Pauses
}

// POST /api/map/trips — 고른 수단을 내 위치에서 상대 위치로 보낸다. 가는 중인 것이 있으면 끝내고 새로 보낸다.
// 상대가 보낸 것이 마주 오고 있으면 둘이 만나는 때를 적어 두고, 둘 다 거기서 meetPause만큼 머물다 부스터로 따라잡게 도착을 고친다.
// 상대가 보낸 것은 내가 새로 보낼 때마다 다시 만나서 여러 번 멈출 수 있다.
// 상대에게는 출발했다고 알린다. 하루의 첫 출발만 푸시로 가고, 그 뒤와 바로 닿는 것은 종 목록에만 남긴다.
func (a *Service) HandleStartTrip(w http.ResponseWriter, r *http.Request) error {
	var body struct {
		Traveler string `json:"traveler"`
	}
	if err := httpx.ReadJSON(r, &body, 1<<10); err != nil {
		return err
	}
	spec, ok := FindTraveler(body.Traveler)
	if !ok {
		return httpx.Error(http.StatusBadRequest, "모르는 수단이에요")
	}
	ctx := r.Context()
	u := core.CurrentUser(r)
	locations, err := a.LocationsOf(ctx, u)
	if err != nil {
		return err
	}
	if locations.DistanceKm == nil || *locations.DistanceKm <= 0 {
		return httpx.Error(http.StatusConflict, "두 사람이 서로 다른 곳에 위치를 등록해야 보낼 수 있어요")
	}
	from := latLng{Lat: locations.Mine.Lat, Lng: locations.Mine.Lng}
	to := latLng{Lat: locations.Partner.Lat, Lng: locations.Partner.Lng}
	// 카카오 API를 기다리는 동안 행을 잠그지 않게 트랜잭션 전에 구한다.
	regions := a.tripRegionsFor(ctx, a.DB, *u.CoupleID, from, to, *locations.DistanceKm)
	tx, err := a.DB.Begin(ctx)
	if err != nil {
		return err
	}
	defer tx.Rollback(ctx)
	// 두 기기에서 동시에 보내도 가는 것이 하나만 남게 내 행을 잠근다.
	if err := core.LockUser(ctx, tx, u.ID); err != nil {
		return err
	}
	now := a.Now()
	var arrived bool
	err = tx.QueryRow(ctx, `select arrives_at <= $2 from map_trips where user_id = $1 and ended_at is null and claimed_at is null`, u.ID, now).Scan(&arrived)
	if err != nil && !errors.Is(err, pgx.ErrNoRows) {
		return err
	}
	if arrived {
		return httpx.Error(http.StatusConflict, "도착한 찾아가기를 먼저 눌러 완주를 확인해 주세요")
	}
	isFirstToday, err := departsFirstToday(ctx, tx, u.ID, core.DayOf(now))
	if err != nil {
		return err
	}
	if _, err := tx.Exec(ctx, `update map_trips set ended_at = $2 where user_id = $1 and ended_at is null and claimed_at is null`, u.ID, now); err != nil {
		return err
	}
	if err := deleteStaleMeetings(ctx, tx, *u.CoupleID); err != nil {
		return err
	}
	mine := TripPath{
		From:      from,
		To:        to,
		Km:        *locations.DistanceKm,
		StartedAt: now,
		ArrivesAt: now.Add(travelDuration(*locations.DistanceKm, spec.Kmh)),
	}
	var (
		partnerTripID, partnerTraveler string
		partner                        TripPath
	)
	err = tx.QueryRow(ctx, `select id::text, traveler, from_lat, from_lng, to_lat, to_lng, distance_km, started_at, arrives_at, pauses from map_trips
		where couple_id = $1 and user_id <> $2 and ended_at is null and claimed_at is null and arrives_at > $3`, *u.CoupleID, u.ID, now).
		Scan(&partnerTripID, &partnerTraveler, &partner.From.Lat, &partner.From.Lng, &partner.To.Lat, &partner.To.Lng, &partner.Km, &partner.StartedAt, &partner.ArrivesAt, &partner.Pauses)
	if err != nil && !errors.Is(err, pgx.ErrNoRows) {
		return err
	}
	var (
		metAt  time.Time
		meetAt latLng
		meets  bool
	)
	if err == nil {
		metAt, meetAt, meets = meetingOf(partner, mine)
	}
	if meets {
		// DB는 마이크로초까지만 담는다. 만남을 지울 때 같은 때의 멈춤을 찾아 빼야 해서 미리 맞춘다.
		metAt = metAt.Truncate(time.Microsecond)
		mine = mine.WithPauses([]time.Time{metAt})
		partner = partner.WithPauses(append(slices.Clone(partner.Pauses), metAt))
		if _, err := tx.Exec(ctx, `update map_trips set arrives_at = $2, pauses = $3 where id::text = $1`, partnerTripID, partner.ArrivesAt, partner.Pauses); err != nil {
			return err
		}
	}
	var tripID string
	if err := tx.QueryRow(ctx, `insert into map_trips (couple_id, user_id, traveler, from_lat, from_lng, to_lat, to_lng, distance_km, started_at, arrives_at, pauses, regions)
		values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12) returning id::text`,
		*u.CoupleID, u.ID, spec.ID, mine.From.Lat, mine.From.Lng, mine.To.Lat, mine.To.Lng, mine.Km, mine.StartedAt, mine.ArrivesAt, pausesOf(mine), regions).Scan(&tripID); err != nil {
		return err
	}
	if meets {
		if _, err := tx.Exec(ctx, `insert into map_meetings (couple_id, trip_a, trip_b, met_at, at_lat, at_lng) values ($1, $2, $3, $4, $5, $6)`,
			*u.CoupleID, partnerTripID, tripID, metAt, meetAt.Lat, meetAt.Lng); err != nil {
			return err
		}
	}
	state, err := a.MapStateOf(ctx, tx, u)
	if err != nil {
		return err
	}
	if err := tx.Commit(ctx); err != nil {
		return err
	}
	var met travelerSpec
	if meets {
		met, _ = FindTraveler(partnerTraveler)
	}
	takes := mine.ArrivesAt.Sub(mine.StartedAt)
	note := departureNote(u.Nickname, spec.Name, met.Name, takes)
	if isFirstToday && takes >= arrivalNoticeAfter {
		a.NotifyPartner(u, note)
	} else {
		a.LeaveForPartner(u, note)
	}
	return httpx.WriteJSON(w, http.StatusOK, state)
}

// departsFirstToday는 userID가 오늘 아직 출발시킨 것이 없는지다. 바로 닿는 것은 상대에게 푸시하지 않아서 세지 않는다.
func departsFirstToday(ctx context.Context, q core.Queryer, userID string, today core.Day) (bool, error) {
	var departed bool
	err := q.QueryRow(ctx, `select exists (select 1 from map_trips
		where user_id = $1 and (started_at at time zone 'Asia/Seoul')::date = $2 and arrives_at - started_at >= $3::interval)`,
		userID, today, arrivalNoticeAfter).Scan(&departed)
	return !departed, err
}

// POST /api/map/trips/{id}/claim — 내가 보낸 것이 닿았으면 완주를 확인하고 보상을 받는다. 오늘 이 수단으로 이미 받았으면 reward가 0이다.
func (a *Service) HandleClaimTrip(w http.ResponseWriter, r *http.Request) error {
	ctx := r.Context()
	u := core.CurrentUser(r)
	tx, err := a.DB.Begin(ctx)
	if err != nil {
		return err
	}
	defer tx.Rollback(ctx)
	if err := core.LockUser(ctx, tx, u.ID); err != nil {
		return err
	}
	now := a.Now()
	var (
		traveler  string
		km        float64
		arrivesAt time.Time
	)
	err = tx.QueryRow(ctx, `select traveler, distance_km, arrives_at from map_trips
		where id::text = $1 and user_id = $2 and ended_at is null and claimed_at is null`, r.PathValue("id"), u.ID).Scan(&traveler, &km, &arrivesAt)
	if err != nil {
		return httpx.NotFound(err, "이미 끝난 길이에요")
	}
	if arrivesAt.After(now) {
		return httpx.Error(http.StatusConflict, "아직 가는 중이에요")
	}
	spec, _ := FindTraveler(traveler)
	today := core.DayOf(now)
	done, err := rewardedTravelersToday(ctx, tx, u.ID, today)
	if err != nil {
		return err
	}
	reward := 0
	if !done[traveler] {
		reward = tripReward(spec, km)
	}
	var grantID *string
	if reward > 0 {
		var id string
		if err := tx.QueryRow(ctx, `insert into point_grants (user_id, amount, reason, day, note) values ($1, $2, 'trip', $3, $4) returning id::text`,
			u.ID, reward, today, spec.Name+" 완주").Scan(&id); err != nil {
			return err
		}
		grantID = &id
	}
	if _, err := tx.Exec(ctx, `update map_trips set claimed_at = $2, reward = $3, reward_day = $4, grant_id = $5 where id::text = $1`,
		r.PathValue("id"), now, reward, today, grantID); err != nil {
		return err
	}
	points, err := core.PointsOf(ctx, tx, u.ID)
	if err != nil {
		return err
	}
	state, err := a.MapStateOf(ctx, tx, u)
	if err != nil {
		return err
	}
	if err := tx.Commit(ctx); err != nil {
		return err
	}
	return httpx.WriteJSON(w, http.StatusOK, map[string]any{"reward": reward, "points": points, "map": state})
}

func meetMessage(rewarded bool) string {
	if rewarded {
		return fmt.Sprintf("운명의 실 위에서 만났어요! 5분 동안 꽁냥대다 다시 출발해요. 실타래 %d개를 받았어요", meetPoints)
	}
	return "운명의 실 위에서 만났어요! 5분 동안 꽁냥대다 다시 출발해요"
}

func meetNote(rewarded bool) core.PushNote {
	return core.PushNote{Kind: core.PushMap, Body: meetMessage(rewarded), Path: travelPath, Thread: "map"}
}

// departureNote는 찾아가기가 출발했다고 상대에게 알리는 소식이다. meets는 실 위에서 만나게 될 상대의 수단이고, 만나지 않으면 비어 있다.
func departureNote(nickname, traveler, meets string, takes time.Duration) core.PushNote {
	body := fmt.Sprintf("%s님의 %s ", nickname, josa(traveler, "이", "가"))
	switch {
	case meets != "":
		body += fmt.Sprintf("마주 출발했어요. 내 %s 실 위에서 만나요", josa(meets, "과", "와"))
	case takes < arrivalNoticeAfter:
		body += "찾아왔어요"
	case takes < answerableTrip:
		body += "출발했어요. 곧 도착해요"
	default:
		body += "출발했어요. 나도 찾아가기를 시작하면 실 위에서 만나요"
	}
	// 수단을 바꿔 다시 보내면 앞의 것은 끝난 소식이라 마지막 출발만 남긴다.
	return core.PushNote{Kind: core.PushMap, Body: body, Path: travelPath, Thread: "map", Merge: &core.InboxMerge{Key: "trip-departure", Count: 1}}
}

// arrivalNote는 찾아가기가 상대에게 닿았을 때 보낸 사람에게 가는 알림이다. reward는 지금 완주를 확인하면 받을 실타래다.
func arrivalNote(traveler, partnerName string, reward int) core.PushNote {
	body := fmt.Sprintf("%s %s님에게 도착했어요! ", josa(traveler, "이", "가"), partnerName)
	if reward > 0 {
		body += fmt.Sprintf("눌러서 완주를 확인하고 실타래 %s개를 받아요", withCommas(reward))
	} else {
		body += "눌러서 완주를 확인해 주세요"
	}
	return core.PushNote{Kind: core.PushMap, Body: body, Path: travelPath, Thread: "map"}
}

// josa는 이름의 받침에 맞춰 조사를 골라 붙인다. 한글이 아니면 받침이 없는 것으로 본다(apps/web/src/shared/lib/josa.ts와 같다).
func josa(word, withFinal, withoutFinal string) string {
	last, _ := utf8.DecodeLastRuneInString(word)
	if last >= '가' && last <= '힣' && (last-'가')%28 != 0 {
		return word + withFinal
	}
	return word + withoutFinal
}

func withCommas(n int) string {
	s := strconv.Itoa(n)
	for i := len(s) - 3; i > 0; i -= 3 {
		s = s[:i] + "," + s[i:]
	}
	return s
}

// SendMapMeetings는 두 사람이 보낸 것이 실 위에서 만날 때가 되면 둘에게 알리고 실타래를 준다. 푸시를 꺼 둔 사람도 실타래가 늘어난 까닭을 알게 종 목록에도 남긴다.
func (a *Service) SendMapMeetings(ctx context.Context) error {
	now := a.Now()
	rows, err := a.DB.Query(ctx, `select m.id::text, m.couple_id::text, ta.user_id::text, tb.user_id::text
		from map_meetings m join map_trips ta on ta.id = m.trip_a join map_trips tb on tb.id = m.trip_b
		where m.sent_at is null and m.met_at <= $1 and ta.ended_at is null and tb.ended_at is null`, now)
	if err != nil {
		return err
	}
	type due struct{ id, coupleID, userA, userB string }
	meetings, err := pgx.CollectRows(rows, func(row pgx.CollectableRow) (due, error) {
		var d due
		err := row.Scan(&d.id, &d.coupleID, &d.userA, &d.userB)
		return d, err
	})
	if err != nil {
		return err
	}
	today := core.DayOf(now)
	for _, m := range meetings {
		// 먼저 sent_at을 적은 쪽만 알린다. 서버가 여러 대여도 한 번만 간다.
		tag, err := a.DB.Exec(ctx, `update map_meetings set sent_at = $2 where id::text = $1 and sent_at is null`, m.id, now)
		if err != nil {
			return err
		}
		if tag.RowsAffected() == 0 {
			continue
		}
		for _, userID := range []string{m.userA, m.userB} {
			// 만남을 알리는 곳은 이 루프 하나라서 센 뒤 넣는 사이에 다른 지급이 끼어들지 않는다.
			tag, err := a.DB.Exec(ctx, `insert into point_grants (user_id, amount, reason, day, note)
				select $1, $2, 'meet', $3, '실 위에서 만남'
				where (select count(*) from point_grants where user_id = $1 and reason = 'meet' and day = $3) < $4`, userID, meetPoints, today, meetRewardsPerDay)
			if err != nil {
				return err
			}
			a.NotifyUsersWithInbox(ctx, []string{userID}, meetNote(tag.RowsAffected() > 0))
		}
		a.Changes.Bump(m.coupleID, "", now, core.AreaMap, core.AreaGifts)
	}
	return nil
}

// SendMapArrivals는 찾아가기가 상대에게 닿으면 보낸 사람에게 알린다. 눌러야 완주 보상을 받는데, 며칠씩 걸리는 수단은 보낸 것까지 잊기 쉽다.
func (a *Service) SendMapArrivals(ctx context.Context) error {
	now := a.Now()
	rows, err := a.DB.Query(ctx, `select t.id::text, t.user_id::text, p.nickname, t.traveler, t.distance_km, t.started_at, t.arrives_at
		from map_trips t
		join users u on u.id = t.user_id and u.couple_id = t.couple_id
		join users p on p.couple_id = t.couple_id and p.id <> t.user_id
		where t.arrival_sent_at is null and t.ended_at is null and t.claimed_at is null and t.arrives_at <= $1`, now)
	if err != nil {
		return err
	}
	type due struct {
		id, userID, partnerName, traveler string
		km                                float64
		startedAt, arrivesAt              time.Time
	}
	arrivals, err := pgx.CollectRows(rows, func(row pgx.CollectableRow) (due, error) {
		var d due
		err := row.Scan(&d.id, &d.userID, &d.partnerName, &d.traveler, &d.km, &d.startedAt, &d.arrivesAt)
		return d, err
	})
	if err != nil {
		return err
	}
	for _, d := range arrivals {
		// 먼저 적은 쪽만 알린다. 서버가 여러 대이거나 다시 떠도 한 번만 가고, 그새 눌러서 완주를 확인했으면 가지 않는다.
		tag, err := a.DB.Exec(ctx, `update map_trips set arrival_sent_at = $2
			where id::text = $1 and arrival_sent_at is null and ended_at is null and claimed_at is null`, d.id, now)
		if err != nil {
			return err
		}
		spec, ok := FindTraveler(d.traveler)
		if tag.RowsAffected() == 0 || !ok || d.arrivesAt.Sub(d.startedAt) < arrivalNoticeAfter {
			continue
		}
		done, err := rewardedTravelersToday(ctx, a.DB, d.userID, core.DayOf(now))
		if err != nil {
			return err
		}
		reward := 0
		if !done[spec.ID] {
			reward = tripReward(spec, d.km)
		}
		a.NotifyUsersWithInbox(ctx, []string{d.userID}, arrivalNote(spec.Name, d.partnerName, reward))
	}
	return nil
}
