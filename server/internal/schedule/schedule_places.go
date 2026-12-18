package schedule

import (
	"context"
	"errors"
	"fmt"
	"net/http"
	"strings"
	"unicode/utf8"

	"github.com/jackc/pgx/v5"

	"thread-of-destiny/server/internal/core"
	"thread-of-destiny/server/internal/httpx"
)

// 하루 일정에 들르는 곳을 넉넉히 잡은 수다. 지도와 장소 칸이 감당할 만큼만 둔다.
const schedulePlacesMax = 10

// SchedulePlace는 일정의 장소 하나다. 장소 검색으로 고른 곳이면 좌표가 있고, 글로만 적은 곳이면 Lat과 Lng이 null이다.
type SchedulePlace struct {
	ID      string   `json:"id"`
	Label   string   `json:"label"`
	Address string   `json:"address"`
	Lat     *float64 `json:"lat"`
	Lng     *float64 `json:"lng"`
	// 지도에서 뽑은 장소면 true다. 장소는 그대로 있다.
	MapHidden bool `json:"mapHidden"`
}

type schedulePlaceInput struct {
	Label   string   `json:"label"`
	Address string   `json:"address"`
	Lat     *float64 `json:"lat"`
	Lng     *float64 `json:"lng"`
}

func cleanSchedulePlaces(in []schedulePlaceInput) ([]SchedulePlace, error) {
	if len(in) > schedulePlacesMax {
		return nil, fmt.Errorf("장소는 %d곳까지 넣을 수 있습니다", schedulePlacesMax)
	}
	places := make([]SchedulePlace, 0, len(in))
	for _, p := range in {
		label, address := strings.TrimSpace(stripControl(p.Label)), strings.TrimSpace(stripControl(p.Address))
		if label == "" || utf8.RuneCountInString(label) > core.LocationLabelMaxRunes || utf8.RuneCountInString(address) > core.LocationLabelMaxRunes {
			return nil, errors.New("장소가 올바르지 않습니다")
		}
		place := SchedulePlace{Label: label, Address: address}
		if (p.Lat == nil) != (p.Lng == nil) || (p.Lat != nil && !core.ValidCoordinate(*p.Lat, *p.Lng)) {
			return nil, errors.New("장소가 올바르지 않습니다")
		}
		if p.Lat != nil {
			lat, lng := core.RoundCoordinate(*p.Lat), core.RoundCoordinate(*p.Lng)
			place.Lat, place.Lng = &lat, &lng
		}
		places = append(places, place)
	}
	return places, nil
}

// schedulePlacesLabel은 schedules.location에 넣을 글이다. ics와 위젯이 장소를 이 한 줄로 읽는다.
func schedulePlacesLabel(places []SchedulePlace) string {
	labels := make([]string, len(places))
	for i, p := range places {
		labels[i] = p.Label
	}
	return strings.Join(labels, ", ")
}

func sameSpot(a, b SchedulePlace) bool {
	if a.Label != b.Label || a.Address != b.Address || (a.Lat == nil) != (b.Lat == nil) {
		return false
	}
	return a.Lat == nil || (*a.Lat == *b.Lat && *a.Lng == *b.Lng)
}

// replaceSchedulePlaces는 일정의 장소를 places로 통째로 바꾼다.
// 고치기 전에도 있던 장소는 id와 지도에서 뽑은 것을 그대로 두어서, 다른 칸만 고쳤는데 뽑은 장소가 지도에 다시 뜨지 않게 한다.
func replaceSchedulePlaces(ctx context.Context, tx pgx.Tx, scheduleID string, places []SchedulePlace) ([]SchedulePlace, error) {
	before, err := placesOf(ctx, tx, []string{scheduleID})
	if err != nil {
		return nil, err
	}
	old := before[scheduleID]
	if _, err := tx.Exec(ctx, `delete from schedule_places where schedule_id::text = $1`, scheduleID); err != nil {
		return nil, err
	}
	saved := make([]SchedulePlace, 0, len(places))
	for i, p := range places {
		id := ""
		for j, kept := range old {
			if sameSpot(kept, p) {
				id, p.MapHidden = kept.ID, kept.MapHidden
				old = append(old[:j:j], old[j+1:]...)
				break
			}
		}
		if err := tx.QueryRow(ctx, `insert into schedule_places (id, schedule_id, position, label, address, lat, lng, map_hidden)
			values (coalesce(nullif($1, '')::uuid, gen_random_uuid()), $2::uuid, $3, $4, $5, $6, $7, $8) returning id::text`,
			id, scheduleID, i, p.Label, p.Address, p.Lat, p.Lng, p.MapHidden).Scan(&p.ID); err != nil {
			return nil, err
		}
		saved = append(saved, p)
	}
	return saved, nil
}

// placesOf는 일정마다 장소를 적은 순서대로 준다.
func placesOf(ctx context.Context, q core.RowsQueryer, scheduleIDs []string) (map[string][]SchedulePlace, error) {
	byID := map[string][]SchedulePlace{}
	if len(scheduleIDs) == 0 {
		return byID, nil
	}
	rows, err := q.Query(ctx, `select schedule_id::text, id::text, label, address, lat, lng, map_hidden from schedule_places
		where schedule_id::text = any($1) order by schedule_id, position`, scheduleIDs)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	for rows.Next() {
		var scheduleID string
		var p SchedulePlace
		if err := rows.Scan(&scheduleID, &p.ID, &p.Label, &p.Address, &p.Lat, &p.Lng, &p.MapHidden); err != nil {
			return nil, err
		}
		byID[scheduleID] = append(byID[scheduleID], p)
	}
	return byID, rows.Err()
}

// withPlaces는 list의 일정마다 장소를 채운다. 장소가 없는 일정은 빈 목록이다.
func withPlaces(ctx context.Context, q core.RowsQueryer, list []Schedule) error {
	ids := make([]string, len(list))
	for i, s := range list {
		ids[i] = s.ID
	}
	byID, err := placesOf(ctx, q, ids)
	if err != nil {
		return err
	}
	for i := range list {
		list[i].Places = byID[list[i].ID]
		if list[i].Places == nil {
			list[i].Places = []SchedulePlace{}
		}
	}
	return nil
}

// GET /api/schedules/places — 장소 검색으로 고른 장소가 있는 일정을 모두 준다. 지도가 그 자리마다 일정을 띄운다.
// 반복하는 일정도 한 건이고 날짜는 첫 회차다.
func (a *Service) HandleListSchedulePlaces(w http.ResponseWriter, r *http.Request) error {
	ctx := r.Context()
	rows, err := a.DB.Query(ctx, `select `+scheduleCols+` from schedules s
		where couple_id = $1 and exists (select 1 from schedule_places p where p.schedule_id = s.id and p.lat is not null)
		order by starts_on desc, start_time nulls first, created_at`, core.CurrentUser(r).CoupleID)
	if err != nil {
		return err
	}
	list, err := pgx.CollectRows(rows, func(row pgx.CollectableRow) (Schedule, error) { return scanSchedule(row) })
	if err != nil {
		return err
	}
	if list == nil {
		list = []Schedule{}
	}
	if err := withPlaces(ctx, a.DB, list); err != nil {
		return err
	}
	return httpx.WriteJSON(w, http.StatusOK, map[string]any{"schedules": list})
}
