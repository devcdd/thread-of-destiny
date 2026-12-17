package schedule

import (
	"context"
	"errors"
	"net/http"
	"sort"
	"strings"
	"time"
	"unicode/utf8"

	"github.com/jackc/pgx/v5"

	"thread-of-destiny/server/internal/core"
	"thread-of-destiny/server/internal/httpx"
)

// specialDay는 캘린더에 보여 줄 기념일이나 잡절 하나다. 모든 커플이 같은 목록을 보고, 어드민이 고친다.
// 날짜가 매년 같으면 Month와 Day로, 음력처럼 해마다 바뀌면 천문연 목록의 이름(SourceName)으로 날짜를 찾는다.
type specialDay struct {
	ID         string  `json:"id"`
	Name       string  `json:"name"`
	Month      *int    `json:"month"`
	Day        *int    `json:"day"`
	SourceName *string `json:"sourceName"`
	Enabled    bool    `json:"enabled"`
	// 오늘부터 가장 가까운 날. 천문연에서 아직 받지 못했으면 없다.
	Next *string `json:"next"`
}

const maxSpecialDayNameRunes = 20

type seedSpecialDay struct {
	name       string
	month, day int
	sourceName string
}

// 처음 한 번 넣는 목록. 연인들이 챙길 만한 유명한 날만 둔다.
var specialDaySeed = []seedSpecialDay{
	{name: "발렌타인데이", month: 2, day: 14},
	{name: "화이트데이", month: 3, day: 14},
	{name: "어버이날", month: 5, day: 8},
	{name: "스승의 날", month: 5, day: 15},
	{name: "부부의 날", month: 5, day: 21},
	{name: "칠석", sourceName: "칠석"},
	{name: "빼빼로데이", month: 11, day: 11},
	{name: "크리스마스 이브", month: 12, day: 24},
}

func (a *Service) SeedSpecialDays(ctx context.Context) error {
	tx, err := a.DB.Begin(ctx)
	if err != nil {
		return err
	}
	defer tx.Rollback(ctx)
	tag, err := tx.Exec(ctx, `insert into data_migrations (name) values ('seed-special-days') on conflict do nothing`)
	if err != nil {
		return err
	}
	if tag.RowsAffected() == 0 {
		return nil
	}
	for i, s := range specialDaySeed {
		var month, day *int
		var source *string
		if s.sourceName != "" {
			source = &s.sourceName
		} else {
			month, day = &specialDaySeed[i].month, &specialDaySeed[i].day
		}
		if _, err := tx.Exec(ctx, `insert into special_days (name, month, day, source_name) values ($1, $2, $3, $4)`, s.name, month, day, source); err != nil {
			return err
		}
	}
	return tx.Commit(ctx)
}

// fixedDate는 그해의 month월 day일이다. 2월 29일처럼 그해에 없는 날이면 false다.
func fixedDate(year, month, d int) (core.Day, bool) {
	t := time.Date(year, time.Month(month), d, 0, 0, 0, 0, time.UTC)
	return t, int(t.Month()) == month && t.Day() == d
}

// specialDaysBetween은 from과 to 사이에 켜 둔 기념일과 잡절이다. 날짜순이다.
func (a *Service) specialDaysBetween(ctx context.Context, from, to core.Day) ([]holiday, error) {
	rows, err := a.DB.Query(ctx, `select name, month, day from special_days where enabled and month is not null`)
	if err != nil {
		return nil, err
	}
	type fixed struct {
		name       string
		month, day int
	}
	fixedList, err := pgx.CollectRows(rows, func(row pgx.CollectableRow) (fixed, error) {
		var f fixed
		err := row.Scan(&f.name, &f.month, &f.day)
		return f, err
	})
	if err != nil {
		return nil, err
	}
	list := []holiday{}
	for y := from.Year(); y <= to.Year(); y++ {
		for _, f := range fixedList {
			if d, ok := fixedDate(y, f.month, f.day); ok && !d.Before(from) && !d.After(to) {
				list = append(list, holiday{Day: core.FormatDay(d), Name: f.name})
			}
		}
	}
	rows, err = a.DB.Query(ctx, `select o.day, s.name from special_days s join observance_dates o on o.name = s.source_name
		where s.enabled and o.day >= $1 and o.day <= $2`, from, to)
	if err != nil {
		return nil, err
	}
	sourced, err := pgx.CollectRows(rows, func(row pgx.CollectableRow) (holiday, error) {
		var (
			h holiday
			d time.Time
		)
		err := row.Scan(&d, &h.Name)
		h.Day = core.FormatDay(d)
		return h, err
	})
	if err != nil {
		return nil, err
	}
	list = append(list, sourced...)
	sort.Slice(list, func(i, j int) bool {
		if list[i].Day != list[j].Day {
			return list[i].Day < list[j].Day
		}
		return list[i].Name < list[j].Name
	})
	return list, nil
}

const specialDayCols = `id::text, name, month, day, source_name, enabled`

func (a *Service) loadSpecialDays(ctx context.Context) ([]specialDay, error) {
	rows, err := a.DB.Query(ctx, `select `+specialDayCols+` from special_days order by coalesce(month, 13), coalesce(day, 0), name`)
	if err != nil {
		return nil, err
	}
	list, err := pgx.CollectRows(rows, func(row pgx.CollectableRow) (specialDay, error) {
		var s specialDay
		err := row.Scan(&s.ID, &s.Name, &s.Month, &s.Day, &s.SourceName, &s.Enabled)
		return s, err
	})
	if err != nil {
		return nil, err
	}
	today := core.DayOf(a.Now())
	for i := range list {
		if err := a.fillNext(ctx, &list[i], today); err != nil {
			return nil, err
		}
	}
	if list == nil {
		list = []specialDay{}
	}
	return list, nil
}

func (a *Service) fillNext(ctx context.Context, s *specialDay, today core.Day) error {
	if s.Month != nil && s.Day != nil {
		// 2월 29일은 다음 윤년까지 넘어갈 수 있다.
		for y := today.Year(); y <= today.Year()+8; y++ {
			if d, ok := fixedDate(y, *s.Month, *s.Day); ok && !d.Before(today) {
				next := core.FormatDay(d)
				s.Next = &next
				return nil
			}
		}
		return nil
	}
	// 천문연에서 아직 받지 못한 날이면 null이다.
	var d *time.Time
	if err := a.DB.QueryRow(ctx, `select min(day) from observance_dates where name = $1 and day >= $2`, s.SourceName, today).Scan(&d); err != nil || d == nil {
		return err
	}
	next := core.FormatDay(*d)
	s.Next = &next
	return nil
}

// GET /api/admin/special-days — 기념일 목록과, 천문연에서 받아 둔 이름 목록. 이름 목록에서 골라 음력 날을 넣는다.
func (a *Service) HandleAdminListSpecialDays(w http.ResponseWriter, r *http.Request) error {
	ctx := r.Context()
	list, err := a.loadSpecialDays(ctx)
	if err != nil {
		return err
	}
	rows, err := a.DB.Query(ctx, `select distinct name from observance_dates order by name`)
	if err != nil {
		return err
	}
	names, err := pgx.CollectRows(rows, pgx.RowTo[string])
	if err != nil {
		return err
	}
	if names == nil {
		names = []string{}
	}
	return httpx.WriteJSON(w, http.StatusOK, map[string]any{"days": list, "sourceNames": names})
}

type specialDayInput struct {
	Name       string  `json:"name"`
	Month      *int    `json:"month"`
	Day        *int    `json:"day"`
	SourceName *string `json:"sourceName"`
	Enabled    *bool   `json:"enabled"`
}

func (in *specialDayInput) clean() error {
	in.Name = strings.TrimSpace(in.Name)
	if in.Name == "" {
		return errors.New("이름을 적어 주세요")
	}
	if utf8.RuneCountInString(in.Name) > maxSpecialDayNameRunes {
		return errors.New("이름은 20자까지 적을 수 있습니다")
	}
	if in.SourceName != nil {
		source := strings.TrimSpace(*in.SourceName)
		if source == "" {
			return errors.New("천문연 목록에서 날을 골라 주세요")
		}
		in.SourceName, in.Month, in.Day = &source, nil, nil
		return nil
	}
	if in.Month == nil || in.Day == nil {
		return errors.New("날짜를 골라 주세요")
	}
	// 윤년(2024)에도 없는 날이면 어느 해에도 없다.
	if _, ok := fixedDate(2024, *in.Month, *in.Day); !ok {
		return errors.New("없는 날짜입니다")
	}
	return nil
}

const specialDayNotFound = "기념일을 찾지 못했습니다"

func readSpecialDayInput(r *http.Request) (specialDayInput, error) {
	var in specialDayInput
	if err := httpx.ReadJSON(r, &in, 4<<10); err != nil {
		return in, err
	}
	if err := in.clean(); err != nil {
		return in, httpx.BadRequest(err)
	}
	return in, nil
}

func (a *Service) writeSpecialDay(w http.ResponseWriter, r *http.Request, status int, id string) error {
	ctx := r.Context()
	var s specialDay
	err := a.DB.QueryRow(ctx, `select `+specialDayCols+` from special_days where id::text = $1`, id).Scan(&s.ID, &s.Name, &s.Month, &s.Day, &s.SourceName, &s.Enabled)
	if err == nil {
		err = a.fillNext(ctx, &s, core.DayOf(a.Now()))
	}
	if err != nil {
		return httpx.NotFound(err, specialDayNotFound)
	}
	return httpx.WriteJSON(w, status, s)
}

// POST /api/admin/special-days
func (a *Service) HandleAdminCreateSpecialDay(w http.ResponseWriter, r *http.Request) error {
	in, err := readSpecialDayInput(r)
	if err != nil {
		return err
	}
	enabled := in.Enabled == nil || *in.Enabled
	var id string
	if err := a.DB.QueryRow(r.Context(), `insert into special_days (name, month, day, source_name, enabled) values ($1, $2, $3, $4, $5) returning id::text`,
		in.Name, in.Month, in.Day, in.SourceName, enabled).Scan(&id); err != nil {
		return err
	}
	a.LogAdminAction(r, "special-day-save", "", in.Name)
	return a.writeSpecialDay(w, r, http.StatusCreated, id)
}

// PUT /api/admin/special-days/{id} — 이름, 날짜, 켜고 끄기를 통째로 바꾼다. enabled를 빼면 그대로 둔다.
func (a *Service) HandleAdminUpdateSpecialDay(w http.ResponseWriter, r *http.Request) error {
	in, err := readSpecialDayInput(r)
	if err != nil {
		return err
	}
	id := r.PathValue("id")
	tag, err := a.DB.Exec(r.Context(), `update special_days set name = $2, month = $3, day = $4, source_name = $5, enabled = coalesce($6, enabled)
		where id::text = $1`, id, in.Name, in.Month, in.Day, in.SourceName, in.Enabled)
	if err := httpx.Affected(tag, err, specialDayNotFound); err != nil {
		return err
	}
	a.LogAdminAction(r, "special-day-save", "", in.Name)
	return a.writeSpecialDay(w, r, http.StatusOK, id)
}

// DELETE /api/admin/special-days/{id}
func (a *Service) HandleAdminDeleteSpecialDay(w http.ResponseWriter, r *http.Request) error {
	id := r.PathValue("id")
	var name string
	err := a.DB.QueryRow(r.Context(), `delete from special_days where id::text = $1 returning name`, id).Scan(&name)
	if err != nil {
		return httpx.NotFound(err, specialDayNotFound)
	}
	a.LogAdminAction(r, "special-day-delete", "", name)
	return httpx.NoContent(w)
}
