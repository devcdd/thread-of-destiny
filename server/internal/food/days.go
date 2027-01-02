package food

import (
	"context"
	"errors"
	"net/http"
	"slices"
	"time"

	"github.com/jackc/pgx/v5"

	"thread-of-destiny/server/internal/core"
	"thread-of-destiny/server/internal/httpx"
)

const (
	eatenDaysMaxBytes = 64 << 10
	eatenDaysChanged  = "그 사이 먹은 날이 바뀌었어요. 바뀐 날을 보고 다시 눌러 주세요"
	// 먹은 날을 하나만 아는 예전 화면이 여러 날을 한꺼번에 지우려 할 때 준다.
	eatenDaysHidden = "여러 번 먹은 음식이에요. 화면을 새로 고친 뒤 다시 해 주세요"
)

// EatenDay는 같이 먹은 날 하나다. Time은 먹은 시각(HH:MM)이고 안 적었으면 null이다. By와 At은 그 날을 누가 언제 적었는지고, 먹은 날을 쌓기 전에 적은 날은 둘 다 null이다.
type EatenDay struct {
	Day  string     `json:"day"`
	Time *string    `json:"time"`
	By   *string    `json:"by"`
	At   *time.Time `json:"at"`
}

// parseEatenOn은 먹은 날이 오늘이나 그 전인지 본다. nil이면 아직 안 먹은 음식이다.
func parseEatenOn(s *string, today core.Day) (*core.Day, error) {
	if s == nil {
		return nil, nil
	}
	d, err := core.ParseDay(*s)
	if err != nil {
		return nil, err
	}
	if d.After(today) {
		return nil, errors.New("먹은 날은 오늘까지만 고를 수 있어요")
	}
	return &d, nil
}

// parseEatenDays는 같은 날을 하루로 친다.
func parseEatenDays(days []string, today core.Day) ([]core.Day, error) {
	var parsed []core.Day
	for _, s := range days {
		d, err := parseEatenOn(&s, today)
		if err != nil {
			return nil, err
		}
		if !slices.ContainsFunc(parsed, d.Equal) {
			parsed = append(parsed, *d)
		}
	}
	return parsed, nil
}

// parseEatenTimes는 days와 순서를 맞춰 시각을 준다. 시각을 안 적은 날은 nil이다.
func parseEatenTimes(days []core.Day, times map[string]string) ([]*string, error) {
	clocks := make([]*string, len(days))
	for i, d := range days {
		clock, _, err := core.ParseClock(times[core.FormatDay(d)])
		if err != nil {
			return nil, err
		}
		clocks[i] = clock
	}
	return clocks, nil
}

// daysNotIn은 days 가운데 other에 없는 날을 준다.
func daysNotIn(days, other []core.Day) []core.Day {
	return slices.DeleteFunc(slices.Clone(days), func(d core.Day) bool { return slices.ContainsFunc(other, d.Equal) })
}

// lockFood는 음식을 고치는 동안 다른 요청이 끼어들지 못하게 잡고, 마지막으로 고친 때와 foodFields, 먹은 날을 최근 것부터 준다.
func lockFood(ctx context.Context, tx pgx.Tx, id string, u core.User) (updatedAt time.Time, fields string, days []core.Day, err error) {
	err = tx.QueryRow(ctx, `select f.updated_at, `+foodFields+` from food_items f where f.id::text = $1 and f.couple_id = $2 for update`, id, u.CoupleID).Scan(&updatedAt, &fields)
	if err != nil {
		return updatedAt, fields, nil, httpx.NotFound(err, foodNotFound)
	}
	rows, err := tx.Query(ctx, `select day from food_eaten_days where food_id::text = $1 order by day desc`, id)
	if err != nil {
		return updatedAt, fields, nil, err
	}
	days, err = pgx.CollectRows(rows, pgx.RowTo[core.Day])
	return updatedAt, fields, days, err
}

// writeEatenDays는 먹은 날을 before에서 after로 바꾼다. 날짜만 고친 것은 처음 체크한 사람과 때를 그대로 둔다.
// 체크한 때보다 뒤의 날로 바뀌었으면 고친 것이 아니라 그날을 빼고 또 먹은 날을 적은 것이라, 지금 저장한 사람이 적은 것으로 한다.
func writeEatenDays(ctx context.Context, tx pgx.Tx, id string, u core.User, before, after []core.Day) error {
	removed, added := daysNotIn(before, after), daysNotIn(after, before)
	for len(removed) > 0 && len(added) > 0 {
		if _, err := tx.Exec(ctx, `update food_eaten_days set day = $3,
				checked_by = case when (checked_at at time zone 'Asia/Seoul')::date < $3 then $4::uuid else checked_by end,
				checked_at = case when (checked_at at time zone 'Asia/Seoul')::date < $3 then now() else checked_at end,
				eaten_time = case when (checked_at at time zone 'Asia/Seoul')::date < $3 then null else eaten_time end
			where food_id::text = $1 and day = $2`, id, removed[0], added[0], u.ID); err != nil {
			return err
		}
		removed, added = removed[1:], added[1:]
	}
	if _, err := tx.Exec(ctx, `delete from food_eaten_days where food_id::text = $1 and day = any($2::date[])`, id, removed); err != nil {
		return err
	}
	_, err := tx.Exec(ctx, `insert into food_eaten_days (food_id, day, checked_by, checked_at) select $1::uuid, day, $2::uuid, now() from unnest($3::date[]) day`, id, u.ID, added)
	return err
}

// writeEatenTimes는 days의 먹은 시각을 clocks로 바꾼다. clocks가 비어 있으면 원래 시각을 그대로 둔다.
func writeEatenTimes(ctx context.Context, tx pgx.Tx, id string, days []core.Day, clocks []*string) error {
	if len(clocks) == 0 {
		return nil
	}
	_, err := tx.Exec(ctx, `update food_eaten_days d set eaten_time = t.clock::time from unnest($2::date[], $3::text[]) as t(day, clock)
		where d.food_id::text = $1 and d.day = t.day`, id, days, clocks)
	return err
}

// touchFood는 eaten_on을 가장 최근에 먹은 날로 맞추고 고친 때를 올린 뒤, 답에 쓸 음식을 준다. 음식을 고친 요청은 모두 이것으로 끝낸다.
func touchFood(ctx context.Context, tx pgx.Tx, id string) (FoodItem, error) {
	return scanFood(tx.QueryRow(ctx, `update food_items f set eaten_on = (select max(d.day) from food_eaten_days d where d.food_id = f.id), updated_at = now()
		where f.id::text = $1 returning `+foodCols, id))
}

// notifyEaten은 먹은 날이 늘었을 때만 상대에게 알린다.
func (a *Service) notifyEaten(ctx context.Context, u core.User, item FoodItem, before int) {
	if len(item.EatenDays) > before {
		a.queuePush(ctx, u, core.ItemPush{ID: item.ID, IsDone: true, DaysBefore: before})
	}
}

// changeEatenDays는 음식을 잡아 둔 채 change로 먹은 날을 고치고 답을 쓴다. before는 고치기 전의 먹은 날이고 최근 것부터다.
func (a *Service) changeEatenDays(w http.ResponseWriter, r *http.Request, isQuiet bool, change func(tx pgx.Tx, before []core.Day) error) error {
	ctx, id, u := r.Context(), r.PathValue("id"), core.CurrentUser(r)
	tx, err := a.DB.Begin(ctx)
	if err != nil {
		return err
	}
	defer tx.Rollback(ctx)
	_, _, before, err := lockFood(ctx, tx, id, u)
	if err != nil {
		return err
	}
	if err := change(tx, before); err != nil {
		return err
	}
	item, err := touchFood(ctx, tx, id)
	if err != nil {
		return err
	}
	if err := tx.Commit(ctx); err != nil {
		return err
	}
	if !isQuiet {
		a.notifyEaten(ctx, u, item, len(before))
	}
	if len(item.EatenDays) < len(before) {
		a.queuePush(ctx, u, core.ItemPush{ID: item.ID, IsUndone: true, DaysBefore: len(before)})
	}
	return httpx.WriteJSON(w, http.StatusOK, item.seenBy(core.CurrentUser(r)))
}

// POST /api/foods/{id}/days — 같이 먹은 날을 하루 더한다. 처음 먹은 날과 또 먹은 날을 모두 여기로 받고 상대에게 알린다.
// 이미 적은 날이면 하루로 쳐서 그대로 둔다.
func (a *Service) HandleAddFoodDay(w http.ResponseWriter, r *http.Request) error {
	var body struct {
		Day string `json:"day"`
		// 먹은 시각(HH:MM). 안 적었으면 비어 있다.
		Time string `json:"time"`
	}
	if err := httpx.ReadJSON(r, &body, 1<<10); err != nil {
		return err
	}
	day, err := parseEatenOn(&body.Day, core.DayOf(a.Now()))
	if err != nil {
		return httpx.BadRequest(err)
	}
	clock, _, err := core.ParseClock(body.Time)
	if err != nil {
		return httpx.BadRequest(err)
	}
	return a.changeEatenDays(w, r, false, func(tx pgx.Tx, before []core.Day) error {
		added := daysNotIn([]core.Day{*day}, before)
		if len(added) == 0 {
			return nil
		}
		ctx, id := r.Context(), r.PathValue("id")
		if err := writeEatenDays(ctx, tx, id, core.CurrentUser(r), before, append(slices.Clone(before), added...)); err != nil {
			return err
		}
		return writeEatenTimes(ctx, tx, id, added, []*string{clock})
	})
}

// DELETE /api/foods/{id}/days/{day} — 방금 더한 날 하나를 되돌린다. 마지막 하루였으면 먹을 음식이 된다. 없는 날이면 그대로 둔다.
func (a *Service) HandleRemoveFoodDay(w http.ResponseWriter, r *http.Request) error {
	day, err := core.ParseDay(r.PathValue("day"))
	if err != nil {
		return httpx.BadRequest(err)
	}
	return a.changeEatenDays(w, r, true, func(tx pgx.Tx, before []core.Day) error {
		return writeEatenDays(r.Context(), tx, r.PathValue("id"), core.CurrentUser(r), before, daysNotIn(before, []core.Day{day}))
	})
}

// PUT /api/foods/{id}/eaten — eaten이 false면 먹은 날을 모두 지워 먹을 음식으로 바꾼다. 장소와 지도에서 뽑은 표시는 건드리지 않는다.
// 지울 때는 화면에 보이던 먹은 날을 days에 모두 보낸다. 그사이 상대가 날을 더하거나 고쳤으면 지우지 않고 409로 답한다.
// 지운 것을 되돌릴 때는 eaten을 true로 하고 restore에 지우기 전의 날을 모두 보낸다. 알림은 보내지 않는다.
// 예전 화면은 먹은 날을 하나만 알아서, 체크할 때 오늘을 넣고 되돌릴 때 eatenOn에 날 하나를 보낸다. 여러 번 먹은 음식은 예전 화면에서 풀지 못한다.
func (a *Service) HandleSetFoodEaten(w http.ResponseWriter, r *http.Request) error {
	var body struct {
		Eaten   bool       `json:"eaten"`
		EatenOn *string    `json:"eatenOn"`
		Days    []string   `json:"days"`
		Restore []EatenDay `json:"restore"`
	}
	if err := httpx.ReadJSON(r, &body, eatenDaysMaxBytes); err != nil {
		return err
	}
	today := core.DayOf(a.Now())
	eatenOn, err := parseEatenOn(body.EatenOn, today)
	if err != nil {
		return httpx.BadRequest(err)
	}
	shown, err := parseEatenDays(body.Days, today)
	if err != nil {
		return httpx.BadRequest(err)
	}
	restored := make([]core.Day, len(body.Restore))
	for i, each := range body.Restore {
		day, err := parseEatenOn(&each.Day, today)
		if err != nil {
			return httpx.BadRequest(err)
		}
		restored[i] = *day
		if each.Time != nil {
			if body.Restore[i].Time, _, err = core.ParseClock(*each.Time); err != nil {
				return httpx.BadRequest(err)
			}
		}
	}
	ctx, id, u := r.Context(), r.PathValue("id"), core.CurrentUser(r)
	return a.changeEatenDays(w, r, eatenOn != nil || len(restored) > 0, func(tx pgx.Tx, before []core.Day) error {
		switch {
		case body.Eaten && len(restored) > 0:
			return restoreEatenDays(ctx, tx, id, u, restored, body.Restore)
		case body.Eaten && eatenOn != nil:
			return writeEatenDays(ctx, tx, id, u, before, append(daysNotIn(before, []core.Day{*eatenOn}), *eatenOn))
		case body.Eaten && len(before) > 0:
			return nil
		case body.Eaten:
			return writeEatenDays(ctx, tx, id, u, nil, []core.Day{today})
		case shown == nil && len(before) > 1:
			return httpx.Error(http.StatusConflict, eatenDaysHidden)
		case shown != nil && len(daysNotIn(before, shown)) > 0:
			return httpx.Error(http.StatusConflict, eatenDaysChanged)
		}
		return writeEatenDays(ctx, tx, id, u, before, nil)
	})
}

// restoreEatenDays는 지우기 전의 먹은 날을 체크한 사람과 때, 먹은 시각까지 그대로 다시 적는다. 그사이 누가 적은 날은 그대로 두고, 이 커플이 아닌 사람은 비운다.
func restoreEatenDays(ctx context.Context, tx pgx.Tx, id string, u core.User, days []core.Day, marks []EatenDay) error {
	by, at, clocks := make([]*string, len(marks)), make([]*time.Time, len(marks)), make([]*string, len(marks))
	for i, each := range marks {
		by[i], at[i], clocks[i] = each.By, each.At, each.Time
	}
	_, err := tx.Exec(ctx, `insert into food_eaten_days (food_id, day, checked_by, checked_at, eaten_time)
		select $1::uuid, d.day, p.id, case when d.at is not null then least(d.at, now()) end, d.clock::time
		from unnest($3::date[], $4::text[], $5::timestamptz[], $6::text[]) as d(day, by, at, clock) left join users p on p.id::text = d.by and p.couple_id = $2
		on conflict do nothing`, id, u.CoupleID, days, by, at, clocks)
	return err
}
