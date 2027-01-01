package schedule

import (
	"context"
	"net/http"
	"sort"
	"strings"

	"github.com/jackc/pgx/v5"

	"thread-of-destiny/server/internal/core"
	"thread-of-destiny/server/internal/httpx"
)

const searchPage = 30

// searchHit은 검색 결과 한 줄이다. 일정과 기념일 가운데 하나만 있다.
type searchHit struct {
	// 반복하는 일정은 회차마다 나누지 않고 한 건이고, startsOn과 endsOn은 오늘에서 가장 가까운 회차의 날짜다.
	Schedule    *Schedule         `json:"schedule,omitempty"`
	Anniversary *core.Anniversary `json:"anniversary,omitempty"`
}

// days는 결과를 놓을 자리를 정하는 시작일과 마지막 날이다.
func (h searchHit) days() (startsOn, endsOn string) {
	if h.Anniversary != nil {
		return h.Anniversary.Day, h.Anniversary.Day
	}
	return h.Schedule.StartsOn, h.Schedule.EndsOn
}

// clock은 같은 날 안의 순서다. 기념일, 종일 일정, 이른 시각 순이다.
func (h searchHit) clock() string {
	switch {
	case h.Anniversary != nil:
		return ""
	case h.Schedule.StartTime == nil:
		return "0"
	}
	return *h.Schedule.StartTime
}

// sortHits는 오늘에 걸치거나 앞으로 올 것을 가까운 날부터 놓고, 그 뒤에 지난 것을 최근 것부터 놓는다. 화면의 scheduleSearch.ts와 같은 순서다.
func sortHits(hits []searchHit, today string) {
	sort.SliceStable(hits, func(i, j int) bool {
		x, y := hits[i], hits[j]
		xStart, xEnd := x.days()
		yStart, yEnd := y.days()
		if isPast := xEnd < today; isPast != (yEnd < today) {
			return !isPast
		} else if c := strings.Compare(xStart+" "+x.clock(), yStart+" "+y.clock()); c != 0 {
			return (c < 0) != isPast
		}
		return x.Schedule != nil && y.Schedule != nil && x.Schedule.ID < y.Schedule.ID
	})
}

// nearestTo는 반복하는 일정의 날짜를 오늘에서 가장 가까운 회차로 바꾼다.
func (s Schedule) nearestTo(today core.Day) Schedule {
	f := s.fields()
	start := f.nearestStart(today)
	s.StartsOn, s.EndsOn = core.FormatDay(start), core.FormatDay(start.Add(f.EndsOn.Sub(f.StartsOn)))
	return s
}

func isDigit(b byte) bool { return '0' <= b && b <= '9' }

// titleHas는 기념일 이름에 q가 있는지다. 3주년을 찾을 때 13주년이, 100일을 찾을 때 1100일이 나오지 않게 숫자는 통째로 견준다.
func titleHas(title, q string) bool {
	title, q = strings.ToLower(title), strings.ToLower(q)
	for from := 0; ; {
		at := strings.Index(title[from:], q)
		if at < 0 {
			return false
		}
		start := from + at
		end := start + len(q)
		cutsHead := isDigit(q[0]) && start > 0 && isDigit(title[start-1])
		cutsTail := isDigit(q[len(q)-1]) && end < len(title) && isDigit(title[end])
		if !cutsHead && !cutsTail {
			return true
		}
		from = start + 1
	}
}

// matchingAnniversaries는 이름에 q가 있는 기념일이다. list는 날짜순이어야 한다.
// 100일 단위, 주년, 사람마다의 생일은 해마다 늘어서서, 묶음마다 오늘에서 가장 가까운 것 하나만 준다.
func matchingAnniversaries(list []core.Anniversary, q, today string) []core.Anniversary {
	var picked []core.Anniversary
	at := map[string]int{}
	for _, each := range list {
		if !titleHas(each.Title, q) {
			continue
		}
		series := each.Key[:strings.LastIndex(each.Key, "-")]
		i, seen := at[series]
		if !seen {
			at[series] = len(picked)
			picked = append(picked, each)
		} else if picked[i].Day < today {
			picked[i] = each
		}
	}
	return picked
}

// searchSchedules는 이름, 장소, 메모에 q가 있는 일정이다. 반복하는 일정은 가장 가까운 회차의 날짜로 한 건만 주고, Places는 비어 있다.
func (a *Service) searchSchedules(ctx context.Context, coupleID, q string, today core.Day) ([]Schedule, error) {
	rows, err := a.DB.Query(ctx, `select `+scheduleCols+` from schedules s
		where couple_id = $1 and (title ilike $2 or location ilike $2 or memo ilike $2
			or exists (select 1 from schedule_places p where p.schedule_id = s.id and (p.label ilike $2 or p.address ilike $2)))`, coupleID, core.LikePattern(q))
	if err != nil {
		return nil, err
	}
	return pgx.CollectRows(rows, func(row pgx.CollectableRow) (Schedule, error) {
		s, err := scanSchedule(row)
		if err != nil {
			return s, err
		}
		return s.nearestTo(today), nil
	})
}

// GET /api/schedules/search?q=&offset=N — 지난 것까지 모든 일정을 이름, 장소, 메모로, 기념일을 이름으로 찾는다. 순서는 sortHits가 정한다.
// 쪽을 넘기는 사이에 일정이 바뀔 수 있지만, 바뀌면 화면이 받은 쪽을 모두 다시 받아서 offset으로 넘긴다.
func (a *Service) HandleSearchSchedules(w http.ResponseWriter, r *http.Request) error {
	q, err := core.ReadSearch(r)
	if err != nil {
		return err
	}
	offset, err := httpx.ReadOffset(r)
	if err != nil {
		return err
	}
	ctx := r.Context()
	coupleID := *core.CurrentUser(r).CoupleID
	today := core.DayOf(a.Now())
	found, err := a.searchSchedules(ctx, coupleID, q, today)
	if err != nil {
		return err
	}
	startedOn, err := a.StartedOn(ctx, coupleID)
	if err != nil {
		return err
	}
	anniversaries, err := a.CoupleAnniversaries(ctx, coupleID, startedOn, today.AddDate(anniversaryFeedYears, 0, 0))
	if err != nil {
		return err
	}
	hits := []searchHit{}
	for _, each := range matchingAnniversaries(anniversaries, q, core.FormatDay(today)) {
		hits = append(hits, searchHit{Anniversary: &each})
	}
	for i := range found {
		hits = append(hits, searchHit{Schedule: &found[i]})
	}
	sortHits(hits, core.FormatDay(today))

	hits = hits[min(offset, len(hits)):]
	var next *int
	if len(hits) > searchPage {
		hits = hits[:searchPage]
		next = new(offset + searchPage)
	}
	if err := a.fillHitPlaces(ctx, hits); err != nil {
		return err
	}
	// 화면이 폰 일정과 먹은 음식을 같은 기준으로 끼워 넣게 지난 것을 가른 날을 같이 준다.
	return httpx.WriteJSON(w, http.StatusOK, map[string]any{"hits": hits, "nextOffset": next, "today": core.FormatDay(today)})
}

// fillHitPlaces는 이번에 줄 일정에만 장소를 채운다.
func (a *Service) fillHitPlaces(ctx context.Context, hits []searchHit) error {
	var ids []string
	for _, h := range hits {
		if h.Schedule != nil {
			ids = append(ids, h.Schedule.ID)
		}
	}
	byID, err := placesOf(ctx, a.DB, ids)
	if err != nil {
		return err
	}
	for _, h := range hits {
		if h.Schedule == nil {
			continue
		}
		if h.Schedule.Places = byID[h.Schedule.ID]; h.Schedule.Places == nil {
			h.Schedule.Places = []SchedulePlace{}
		}
	}
	return nil
}
