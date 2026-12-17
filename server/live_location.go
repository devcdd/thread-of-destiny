package main

import (
	"context"
	"encoding/json"
	"errors"
	"log"
	"math"
	"net/http"
	"time"

	"github.com/jackc/pgx/v5"
)

// 공유를 켠 앱은 가만히 있어도 1분마다 다시 보낸다. 그보다 넉넉히 기다려도 안 오면 앱을 닫았거나 끊긴 것으로 보고 지운다.
const liveLocationStale = 2 * time.Minute

// 상대가 지도에서 위치 공유를 켜 둔 동안의 기기 위치. 사람마다 마지막 한 줄만 두고 지나간 위치는 남기지 않는다.
type liveLocation struct {
	Lat float64 `json:"lat"`
	Lng float64 `json:"lng"`
	// 바라보는 방향(북쪽에서 시계 방향 도). 모르면 null이다.
	Heading *float64  `json:"heading"`
	At      time.Time `json:"at"`
}

// myLiveOf는 내가 공유 중인 위치다. 공유를 켜지 않았거나 끊긴 지 오래면 nil이다.
func myLiveOf(ctx context.Context, q mapQueryer, u user, now time.Time) (*liveLocation, error) {
	var l liveLocation
	err := q.QueryRow(ctx, `select lat, lng, heading, updated_at from live_locations
		where user_id = $1 and updated_at > $2`, u.ID, now.Add(-liveLocationStale)).Scan(&l.Lat, &l.Lng, &l.Heading, &l.At)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	return &l, nil
}

func partnerLiveOf(ctx context.Context, q mapQueryer, u user, now time.Time) (*liveLocation, error) {
	var l liveLocation
	err := q.QueryRow(ctx, `select lat, lng, heading, updated_at from live_locations
		where couple_id = $1 and user_id <> $2 and updated_at > $3`, *u.CoupleID, u.ID, now.Add(-liveLocationStale)).Scan(&l.Lat, &l.Lng, &l.Heading, &l.At)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	return &l, nil
}

var errLiveTakenOver = errors.New("다른 기기에서 위치 공유를 켰습니다")

// PUT /api/map/live — 내 지금 위치를 상대에게 보여 준다. 앱이 지도 화면에서 공유를 켠 동안 보낸다.
// 공유를 켠 뒤 처음 보내는 위치는 start를 붙여 이 화면이 공유를 가져간다. 그 뒤로는 가져간 화면의 위치만 받고, 다른 화면이 가져갔으면 409를 돌려준다.
// 상대 화면에는 변경 스트림으로 좌표를 바로 보낸다. 스트림이 없는 화면을 위해 공유를 처음 켤 때만 지도 번호를 올린다.
func (a *app) handleShareLive(w http.ResponseWriter, r *http.Request) {
	var body struct {
		Lat     float64  `json:"lat"`
		Lng     float64  `json:"lng"`
		Heading *float64 `json:"heading"`
		Start   bool     `json:"start"`
	}
	if err := readJSON(r, &body, 1<<10); err != nil {
		writeError(w, http.StatusBadRequest, "요청을 읽지 못했습니다")
		return
	}
	if !validCoordinate(body.Lat, body.Lng) {
		writeError(w, http.StatusBadRequest, "위치가 올바르지 않습니다")
		return
	}
	if body.Heading != nil {
		if math.IsNaN(*body.Heading) || *body.Heading < 0 || *body.Heading >= 360 {
			body.Heading = nil
		}
	}
	u := currentUser(r)
	now := a.now()
	var isNew bool
	err := a.db.QueryRow(r.Context(), `insert into live_locations (user_id, couple_id, lat, lng, heading, updated_at, device_id) values ($1, $2, $3, $4, $5, $6, $7)
		on conflict (user_id) do update set couple_id = excluded.couple_id, lat = excluded.lat, lng = excluded.lng, heading = excluded.heading, updated_at = excluded.updated_at, device_id = excluded.device_id
		where $8 or live_locations.device_id = excluded.device_id
		returning xmax = 0`,
		u.ID, *u.CoupleID, body.Lat, body.Lng, body.Heading, now, clientIDOf(r), body.Start).Scan(&isNew)
	if errors.Is(err, pgx.ErrNoRows) {
		writeError(w, http.StatusConflict, errLiveTakenOver.Error())
		return
	}
	if err != nil {
		a.internalError(w, r, err)
		return
	}
	a.sendLive(*u.CoupleID, u.ID, &liveLocation{Lat: body.Lat, Lng: body.Lng, Heading: body.Heading, At: now})
	if isNew {
		a.changes.bump(*u.CoupleID, clientIDOf(r), now, areaMap)
	}
	w.WriteHeader(http.StatusNoContent)
}

// sendLive는 상대 화면에 실시간 위치를 보낸다. l이 nil이면 공유를 멈췄다고 알린다.
func (a *app) sendLive(coupleID, fromUserID string, l *liveLocation) {
	data, err := json.Marshal(l)
	if err != nil {
		log.Printf("live location: %v", err)
		return
	}
	a.changes.sendLive(coupleID, fromUserID, data)
}

// DELETE /api/map/live — 위치 공유를 멈추고 남은 위치를 지운다. 다른 기기가 가져간 공유는 그대로 둔다.
func (a *app) handleStopLive(w http.ResponseWriter, r *http.Request) {
	u := currentUser(r)
	tag, err := a.db.Exec(r.Context(), `delete from live_locations where user_id = $1 and device_id = $2`, u.ID, clientIDOf(r))
	if err != nil {
		a.internalError(w, r, err)
		return
	}
	if tag.RowsAffected() > 0 {
		a.sendLive(*u.CoupleID, u.ID, nil)
	}
	w.WriteHeader(http.StatusNoContent)
}

// sweepLiveLocations는 오래 새 위치가 오지 않은 공유를 지우고, 상대 화면에서도 사라지게 그 커플에 알린다.
func (a *app) sweepLiveLocations(ctx context.Context) {
	now := a.now()
	rows, err := a.db.Query(ctx, `delete from live_locations where updated_at <= $1 returning couple_id::text, user_id::text`, now.Add(-liveLocationStale))
	if err != nil {
		log.Printf("sweep live locations: %v", err)
		return
	}
	defer rows.Close()
	for rows.Next() {
		var coupleID, userID string
		if rows.Scan(&coupleID, &userID) == nil {
			a.sendLive(coupleID, userID, nil)
			a.changes.bump(coupleID, "", now, areaMap)
		}
	}
}
