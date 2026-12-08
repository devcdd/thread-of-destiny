package main

import (
	"context"
	"errors"
	"fmt"
	"log"
	"math"
	"net/http"
	"time"

	"github.com/jackc/pgx/v5"
)

// 지도에서 상대에게 보내는 이동 수단. 두 사람이 같은 마커를 본다.
// kmh는 화면의 apps/web/src/travel.ts와 같아야 목록의 걸리는 시간과 실제로 가는 시간이 맞는다.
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
	{ID: "train", Name: "기차", Kmh: 100, PointsPerKm: 0.5, MaxPoints: 100},
	{ID: "plane", Name: "비행기", Kmh: 900, PointsPerKm: 0.1, MaxPoints: 20},
	{ID: "rocket", Name: "로켓", Kmh: 27_900},
	{ID: "light", Name: "빛", Kmh: 299_792.458 * 3600},
}

// 두 사람이 보낸 것이 실 위에서 만나면 두 사람에게 주는 실타래와, 사람마다 하루(한국 날짜)에 받을 수 있는 횟수.
// 빛처럼 바로 닿는 것을 번갈아 보내 계속 받지 못하게 막는다.
const meetPoints, meetRewardsPerDay = 20, 3

// 만나면 두 사람이 보낸 것이 그 자리에 이만큼 머물다 다시 간다. 도착도 그만큼 늦다.
const meetPause = 5 * time.Minute

// 만날 때가 된 것을 이 간격으로 보고 알린다.
const mapMeetingTick = 5 * time.Second

func findTraveler(id string) (travelerSpec, bool) {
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

// tripPath는 출발한 곳과 가는 곳, 그리고 언제 출발해 언제 닿는지다.
type tripPath struct {
	From, To  latLng
	Km        float64
	StartedAt time.Time
	ArrivesAt time.Time
}

// meetingOf는 a와 b가 같은 실의 양 끝에서 마주 보고 갈 때 스쳐 지나가는 때와 자리다.
// 출발한 곳이 다르거나(그새 위치를 바꿨거나) 한쪽이 먼저 닿으면 만나지 않는다.
func meetingOf(a, b tripPath) (time.Time, latLng, bool) {
	if a.From != b.To || a.To != b.From || a.Km <= 0 {
		return time.Time{}, latLng{}, false
	}
	durA := a.ArrivesAt.Sub(a.StartedAt).Seconds()
	durB := b.ArrivesAt.Sub(b.StartedAt).Seconds()
	if durA <= 0 || durB <= 0 {
		return time.Time{}, latLng{}, false
	}
	// a는 a.From에서, b는 a.To에서 출발한다. a가 간 거리와 b가 간 거리를 더해 전체 거리가 되는 때를 a.StartedAt부터 센다.
	speedA, speedB := a.Km/durA, b.Km/durB
	offsetB := b.StartedAt.Sub(a.StartedAt).Seconds()
	t := (a.Km + speedB*offsetB) / (speedA + speedB)
	if t < max(0, offsetB) || t > min(durA, offsetB+durB) {
		return time.Time{}, latLng{}, false
	}
	ratio := speedA * t / a.Km
	at := latLng{Lat: a.From.Lat + (a.To.Lat-a.From.Lat)*ratio, Lng: a.From.Lng + (a.To.Lng-a.From.Lng)*ratio}
	return a.StartedAt.Add(time.Duration(t * float64(time.Second))), at, true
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
	// 마주 오던 것과 만나 멈추는 때. 거기서 meetPauseSeconds만큼 머문다. 멈추지 않으면 null이다.
	PausedAt *time.Time `json:"pausedAt"`
	// 내가 보낸 것이면 완주했을 때 받을 실타래. 오늘 이 수단으로 이미 받았거나 상대가 보낸 것이면 0이다.
	Reward int `json:"reward"`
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
}

type mapQueryer interface {
	queryer
	rowsQueryer
}

// rewardedTravelersToday는 userID가 오늘 완주 보상을 받은 수단이다.
func rewardedTravelersToday(ctx context.Context, q rowsQueryer, userID string, today day) (map[string]bool, error) {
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

func (a *app) mapStateOf(ctx context.Context, q mapQueryer, u user) (mapState, error) {
	now := a.now()
	state := mapState{Now: now, Trips: []mapTrip{}, Rewards: []mapReward{}, MeetPoints: meetPoints, MeetRewardsPerDay: meetRewardsPerDay,
		MeetPauseSeconds: int(meetPause / time.Second)}
	done, err := rewardedTravelersToday(ctx, q, u.ID, dayOf(now))
	if err != nil {
		return state, err
	}
	rows, err := q.Query(ctx, `select id::text, traveler, user_id = $2, from_lat, from_lng, to_lat, to_lng, distance_km, started_at, arrives_at, paused_at
		from map_trips where couple_id = $1 and ended_at is null and claimed_at is null order by started_at`, *u.CoupleID, u.ID)
	if err != nil {
		return state, err
	}
	state.Trips, err = pgx.CollectRows(rows, func(row pgx.CollectableRow) (mapTrip, error) {
		var t mapTrip
		err := row.Scan(&t.ID, &t.Traveler, &t.FromMe, &t.From.Lat, &t.From.Lng, &t.To.Lat, &t.To.Lng, &t.DistanceKm, &t.StartedAt, &t.ArrivesAt, &t.PausedAt)
		if spec, ok := findTraveler(t.Traveler); ok && t.FromMe && !done[t.Traveler] {
			t.Reward = tripReward(spec, t.DistanceKm)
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
	locations, err := a.locationsOf(ctx, u)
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

// GET /api/map — 두 사람이 지도에서 보낸 것, 둘이 만나는 때, 수단마다 받을 완주 보상.
func (a *app) handleGetMap(w http.ResponseWriter, r *http.Request) {
	state, err := a.mapStateOf(r.Context(), a.db, currentUser(r))
	if err != nil {
		a.internalError(w, r, err)
		return
	}
	writeJSON(w, http.StatusOK, state)
}

// endMovingTrips는 coupleID에서 아직 가는 중인 것을 끝내고, 아직 알리지 않은 만남을 지운다. 위치가 바뀌면 실이 달라져서 부른다.
// 이미 닿은 것은 보낸 사람이 눌러 완주 보상을 받을 수 있게 둔다.
func endMovingTrips(ctx context.Context, tx pgx.Tx, coupleID string, now time.Time) error {
	if _, err := tx.Exec(ctx, `update map_trips set ended_at = $2 where couple_id = $1 and ended_at is null and claimed_at is null and arrives_at > $2`, coupleID, now); err != nil {
		return err
	}
	return deleteStaleMeetings(ctx, tx, coupleID)
}

// 아직 만나지 않은 채 지운 만남에서는, 계속 가는 쪽이 그 자리에 멈추지 않게 늦춰 둔 도착을 되돌린다.
func deleteStaleMeetings(ctx context.Context, tx pgx.Tx, coupleID string) error {
	_, err := tx.Exec(ctx, `with gone as (
			delete from map_meetings m where m.couple_id = $1 and m.sent_at is null
				and exists (select 1 from map_trips t where t.id in (m.trip_a, m.trip_b) and t.ended_at is not null)
			returning m.trip_a, m.trip_b, m.met_at)
		update map_trips t set arrives_at = t.arrives_at - make_interval(secs => $2), paused_at = null
		from gone where t.id in (gone.trip_a, gone.trip_b) and t.ended_at is null and t.claimed_at is null and t.paused_at = gone.met_at`,
		coupleID, meetPause.Seconds())
	return err
}

// POST /api/map/trips — 고른 수단을 내 위치에서 상대 위치로 보낸다. 가는 중인 것이 있으면 끝내고 새로 보낸다.
// 상대가 보낸 것이 마주 오고 있으면 둘이 만나는 때를 적어 두고, 둘 다 거기서 meetPause만큼 머물게 도착을 늦춘다.
// 이미 한 번 멈춘 것은 다시 멈추지 않아서, 그때는 만나지 않고 지나간다.
func (a *app) handleStartTrip(w http.ResponseWriter, r *http.Request) {
	var body struct {
		Traveler string `json:"traveler"`
	}
	if err := readJSON(r, &body, 1<<10); err != nil {
		writeError(w, http.StatusBadRequest, "요청을 읽지 못했습니다")
		return
	}
	spec, ok := findTraveler(body.Traveler)
	if !ok {
		writeError(w, http.StatusBadRequest, "모르는 이동 수단입니다")
		return
	}
	ctx := r.Context()
	u := currentUser(r)
	locations, err := a.locationsOf(ctx, u)
	if err != nil {
		a.internalError(w, r, err)
		return
	}
	if locations.DistanceKm == nil || *locations.DistanceKm <= 0 {
		writeError(w, http.StatusConflict, "두 사람이 서로 다른 곳에 위치를 등록해야 보낼 수 있어요")
		return
	}
	tx, err := a.db.Begin(ctx)
	if err != nil {
		a.internalError(w, r, err)
		return
	}
	defer tx.Rollback(ctx)
	// 두 기기에서 동시에 보내도 가는 것이 하나만 남게 내 행을 잠근다.
	if _, err := tx.Exec(ctx, `select 1 from users where id = $1 for update`, u.ID); err != nil {
		a.internalError(w, r, err)
		return
	}
	now := a.now()
	var arrived bool
	err = tx.QueryRow(ctx, `select arrives_at <= $2 from map_trips where user_id = $1 and ended_at is null and claimed_at is null`, u.ID, now).Scan(&arrived)
	if err != nil && !errors.Is(err, pgx.ErrNoRows) {
		a.internalError(w, r, err)
		return
	}
	if arrived {
		writeError(w, http.StatusConflict, "도착한 것을 먼저 눌러 완주를 확인해 주세요")
		return
	}
	if _, err := tx.Exec(ctx, `update map_trips set ended_at = $2 where user_id = $1 and ended_at is null and claimed_at is null`, u.ID, now); err != nil {
		a.internalError(w, r, err)
		return
	}
	if err := deleteStaleMeetings(ctx, tx, *u.CoupleID); err != nil {
		a.internalError(w, r, err)
		return
	}
	mine := tripPath{
		From:      latLng{Lat: locations.Mine.Lat, Lng: locations.Mine.Lng},
		To:        latLng{Lat: locations.Partner.Lat, Lng: locations.Partner.Lng},
		Km:        *locations.DistanceKm,
		StartedAt: now,
		ArrivesAt: now.Add(travelDuration(*locations.DistanceKm, spec.Kmh)),
	}
	var (
		partnerTripID string
		partner       tripPath
		partnerPaused *time.Time
	)
	err = tx.QueryRow(ctx, `select id::text, from_lat, from_lng, to_lat, to_lng, distance_km, started_at, arrives_at, paused_at from map_trips
		where couple_id = $1 and user_id <> $2 and ended_at is null and claimed_at is null and arrives_at > $3`, *u.CoupleID, u.ID, now).
		Scan(&partnerTripID, &partner.From.Lat, &partner.From.Lng, &partner.To.Lat, &partner.To.Lng, &partner.Km, &partner.StartedAt, &partner.ArrivesAt, &partnerPaused)
	if err != nil && !errors.Is(err, pgx.ErrNoRows) {
		a.internalError(w, r, err)
		return
	}
	var (
		metAt    time.Time
		meetAt   latLng
		meets    bool
		pausedAt *time.Time
	)
	if err == nil && partnerPaused == nil {
		metAt, meetAt, meets = meetingOf(partner, mine)
	}
	if meets {
		pausedAt = &metAt
		mine.ArrivesAt = mine.ArrivesAt.Add(meetPause)
		if _, err := tx.Exec(ctx, `update map_trips set arrives_at = arrives_at + make_interval(secs => $2), paused_at = $3 where id::text = $1`,
			partnerTripID, meetPause.Seconds(), metAt); err != nil {
			a.internalError(w, r, err)
			return
		}
	}
	var tripID string
	if err := tx.QueryRow(ctx, `insert into map_trips (couple_id, user_id, traveler, from_lat, from_lng, to_lat, to_lng, distance_km, started_at, arrives_at, paused_at)
		values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11) returning id::text`,
		*u.CoupleID, u.ID, spec.ID, mine.From.Lat, mine.From.Lng, mine.To.Lat, mine.To.Lng, mine.Km, mine.StartedAt, mine.ArrivesAt, pausedAt).Scan(&tripID); err != nil {
		a.internalError(w, r, err)
		return
	}
	if meets {
		if _, err := tx.Exec(ctx, `insert into map_meetings (couple_id, trip_a, trip_b, met_at, at_lat, at_lng) values ($1, $2, $3, $4, $5, $6)`,
			*u.CoupleID, partnerTripID, tripID, metAt, meetAt.Lat, meetAt.Lng); err != nil {
			a.internalError(w, r, err)
			return
		}
	}
	state, err := a.mapStateOf(ctx, tx, u)
	if err != nil {
		a.internalError(w, r, err)
		return
	}
	if err := tx.Commit(ctx); err != nil {
		a.internalError(w, r, err)
		return
	}
	writeJSON(w, http.StatusOK, state)
}

// POST /api/map/trips/{id}/claim — 내가 보낸 것이 닿았으면 완주를 확인하고 보상을 받는다. 오늘 이 수단으로 이미 받았으면 reward가 0이다.
func (a *app) handleClaimTrip(w http.ResponseWriter, r *http.Request) {
	ctx := r.Context()
	u := currentUser(r)
	tx, err := a.db.Begin(ctx)
	if err != nil {
		a.internalError(w, r, err)
		return
	}
	defer tx.Rollback(ctx)
	if _, err := tx.Exec(ctx, `select 1 from users where id = $1 for update`, u.ID); err != nil {
		a.internalError(w, r, err)
		return
	}
	now := a.now()
	var (
		traveler  string
		km        float64
		arrivesAt time.Time
	)
	err = tx.QueryRow(ctx, `select traveler, distance_km, arrives_at from map_trips
		where id::text = $1 and user_id = $2 and ended_at is null and claimed_at is null`, r.PathValue("id"), u.ID).Scan(&traveler, &km, &arrivesAt)
	if errors.Is(err, pgx.ErrNoRows) {
		writeError(w, http.StatusNotFound, "이미 끝난 길이에요")
		return
	}
	if err != nil {
		a.internalError(w, r, err)
		return
	}
	if arrivesAt.After(now) {
		writeError(w, http.StatusConflict, "아직 가는 중이에요")
		return
	}
	spec, _ := findTraveler(traveler)
	today := dayOf(now)
	done, err := rewardedTravelersToday(ctx, tx, u.ID, today)
	if err != nil {
		a.internalError(w, r, err)
		return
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
			a.internalError(w, r, err)
			return
		}
		grantID = &id
	}
	if _, err := tx.Exec(ctx, `update map_trips set claimed_at = $2, reward = $3, reward_day = $4, grant_id = $5 where id::text = $1`,
		r.PathValue("id"), now, reward, today, grantID); err != nil {
		a.internalError(w, r, err)
		return
	}
	points, err := pointsOf(ctx, tx, u.ID)
	if err != nil {
		a.internalError(w, r, err)
		return
	}
	state, err := a.mapStateOf(ctx, tx, u)
	if err != nil {
		a.internalError(w, r, err)
		return
	}
	if err := tx.Commit(ctx); err != nil {
		a.internalError(w, r, err)
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"reward": reward, "points": points, "map": state})
}

// runMapMeetings는 두 사람이 보낸 것이 실 위에서 만날 때가 되면 둘에게 알리고 실타래를 준다. 서버가 꺼질 때까지 돈다.
func (a *app) runMapMeetings(ctx context.Context) {
	ticker := time.NewTicker(mapMeetingTick)
	defer ticker.Stop()
	for {
		if err := a.sendMapMeetings(ctx); err != nil {
			log.Printf("map meetings: %v", err)
		}
		select {
		case <-ctx.Done():
			return
		case <-ticker.C:
		}
	}
}

func meetMessage(rewarded bool) string {
	if rewarded {
		return fmt.Sprintf("운명의 실 위에서 만났어요! 5분 동안 꽁냥대다 다시 출발해요. 실타래 %d개를 받았어요", meetPoints)
	}
	return "운명의 실 위에서 만났어요! 5분 동안 꽁냥대다 다시 출발해요"
}

func (a *app) sendMapMeetings(ctx context.Context) error {
	now := a.now()
	rows, err := a.db.Query(ctx, `select m.id::text, m.couple_id::text, ta.user_id::text, tb.user_id::text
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
	today := dayOf(now)
	for _, m := range meetings {
		// 먼저 sent_at을 적은 쪽만 알린다. 서버가 여러 대여도 한 번만 간다.
		tag, err := a.db.Exec(ctx, `update map_meetings set sent_at = $2 where id::text = $1 and sent_at is null`, m.id, now)
		if err != nil {
			return err
		}
		if tag.RowsAffected() == 0 {
			continue
		}
		for _, userID := range []string{m.userA, m.userB} {
			// 만남을 알리는 곳은 이 루프 하나라서 센 뒤 넣는 사이에 다른 지급이 끼어들지 않는다.
			tag, err := a.db.Exec(ctx, `insert into point_grants (user_id, amount, reason, day, note)
				select $1, $2, 'meet', $3, '실 위에서 만남'
				where (select count(*) from point_grants where user_id = $1 and reason = 'meet' and day = $3) < $4`, userID, meetPoints, today, meetRewardsPerDay)
			if err != nil {
				return err
			}
			a.notifyUsers(ctx, []string{userID}, pushNote{Kind: pushMap, Body: meetMessage(tag.RowsAffected() > 0), Path: "/settings/map", Thread: "map"})
		}
		a.changes.bump(m.coupleID, "", now, areaMap, areaGifts)
	}
	return nil
}
