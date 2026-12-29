package schedule

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"net/url"
	"strconv"
	"strings"
	"time"

	"github.com/jackc/pgx/v5"

	"thread-of-destiny/server/internal/core"
)

// 한국천문연구원 특일 정보(공공데이터포털). 임시공휴일은 정부가 정하면 며칠 안에 들어와서 하루 두 번 다시 받는다.
const (
	holidayAPIBase     = "https://apis.data.go.kr/B090041/openapi/service/SpcdeInfoService"
	HolidayRefreshTick = 12 * time.Hour
)

// API 이름을 달력에서 흔히 부르는 이름으로 바꾼다. "대체공휴일(기독탄신일)"처럼 괄호 안에도 들어 있다.
var holidayDisplayNames = strings.NewReplacer("1월1일", "신정", "기독탄신일", "크리스마스")

// holiday는 쉬는 날 하나다. 캘린더 화면에만 보이고 ics 내려받기와 구독에는 넣지 않는다.
type holiday struct {
	Day  string `json:"day"`
	Name string `json:"name"`
}

// RefreshHolidays는 작년부터 내년까지 공휴일과, 기념일과 잡절을 받아 해마다 통째로 바꾼다.
// 한 해를 못 받으면 그해는 전에 받은 것을 그대로 둔다.
func (a *Service) RefreshHolidays(ctx context.Context) error {
	if a.Cfg.HolidayAPIKey == "" {
		return nil
	}
	year := a.Now().In(core.KST).Year()
	var errs []error
	for y := year - 1; y <= year+1; y++ {
		if err := a.refreshYear(ctx, "holidays", y, func(ctx context.Context) ([]holiday, error) {
			return a.fetchSpecialDays(ctx, "getRestDeInfo", y, true)
		}); err != nil {
			errs = append(errs, fmt.Errorf("%d년 공휴일: %w", y, err))
		}
		if err := a.refreshYear(ctx, "observance_dates", y, func(ctx context.Context) ([]holiday, error) {
			anniversaries, err := a.fetchSpecialDays(ctx, "getAnniversaryInfo", y, false)
			if err != nil {
				return nil, err
			}
			sundry, err := a.fetchSpecialDays(ctx, "getSundryDayInfo", y, false)
			return append(anniversaries, sundry...), err
		}); err != nil {
			errs = append(errs, fmt.Errorf("%d년 기념일: %w", y, err))
		}
	}
	return errors.Join(errs...)
}

func (a *Service) refreshYear(ctx context.Context, table string, year int, fetch func(context.Context) ([]holiday, error)) error {
	list, err := fetch(ctx)
	if err != nil {
		return err
	}
	// 내년 것은 천문연이 그해 중반에 올려서 그전에는 비어 온다. 비었을 때 지우면 받아 둔 것까지 사라진다.
	if len(list) == 0 {
		return nil
	}
	return a.replaceYear(ctx, table, year, list)
}

// replaceYear의 table은 holidays나 observance_dates다. 둘은 열이 같다.
func (a *Service) replaceYear(ctx context.Context, table string, year int, list []holiday) error {
	tx, err := a.DB.Begin(ctx)
	if err != nil {
		return err
	}
	defer tx.Rollback(ctx)
	from := time.Date(year, 1, 1, 0, 0, 0, 0, time.UTC)
	if _, err := tx.Exec(ctx, `delete from `+table+` where day >= $1 and day < $2`, from, from.AddDate(1, 0, 0)); err != nil {
		return err
	}
	for _, h := range list {
		if _, err := tx.Exec(ctx, `insert into `+table+` (day, name) values ($1, $2) on conflict do nothing`, h.Day, h.Name); err != nil {
			return err
		}
	}
	return tx.Commit(ctx)
}

// fetchSpecialDays는 특일 정보의 한 목록(op)에서 그해 날짜를 받는다. restOnly면 쉬는 날만 남긴다.
func (a *Service) fetchSpecialDays(ctx context.Context, op string, year int, restOnly bool) ([]holiday, error) {
	q := url.Values{"solYear": {strconv.Itoa(year)}, "numOfRows": {"300"}, "_type": {"json"}, "ServiceKey": {core.DataPortalKey(a.Cfg.HolidayAPIKey)}}
	base := a.holidayAPIBase
	if base == "" {
		base = holidayAPIBase
	}
	status, body, err := a.DataPortalGet(ctx, base+"/"+op, q)
	if err != nil {
		return nil, err
	}
	return parseSpecialDays(status, body, restOnly)
}

func parseSpecialDays(status int, body []byte, restOnly bool) ([]holiday, error) {
	raw, err := core.DataPortalItems(status, body)
	if err != nil {
		return nil, err
	}
	type item struct {
		Locdate   int    `json:"locdate"`
		DateName  string `json:"dateName"`
		IsHoliday string `json:"isHoliday"`
	}
	var items []item
	// 없으면 items가 빈 문자열로, 하나면 item이 배열이 아닌 객체로 온다.
	if len(raw) > 0 && raw[0] == '{' {
		var wrapper struct {
			Item json.RawMessage `json:"item"`
		}
		if err := json.Unmarshal(raw, &wrapper); err != nil {
			return nil, fmt.Errorf("items 읽기: %w", err)
		}
		if one := bytes.TrimSpace(wrapper.Item); len(one) > 0 && one[0] == '{' {
			wrapper.Item = append(append([]byte{'['}, one...), ']')
		}
		if len(wrapper.Item) > 0 {
			if err := json.Unmarshal(wrapper.Item, &items); err != nil {
				return nil, fmt.Errorf("item 읽기: %w", err)
			}
		}
	}
	list := []holiday{}
	for _, it := range items {
		if restOnly && it.IsHoliday != "Y" {
			continue
		}
		d, err := time.Parse("20060102", strconv.Itoa(it.Locdate))
		if err != nil {
			return nil, fmt.Errorf("날짜 %d: %w", it.Locdate, err)
		}
		name := strings.TrimSpace(it.DateName)
		// 기념일과 잡절은 어드민이 고를 때 천문연 이름 그대로 찾아서 바꾸지 않는다.
		if restOnly {
			name = holidayDisplayNames.Replace(name)
		}
		list = append(list, holiday{Day: core.FormatDay(d), Name: name})
	}
	return list, nil
}

// HolidaysBetween은 from과 to 사이의 쉬는 날이다. 날짜순이다.
func (a *Service) HolidaysBetween(ctx context.Context, from, to core.Day) ([]holiday, error) {
	rows, err := a.DB.Query(ctx, `select day, name from holidays where day >= $1 and day <= $2 order by day, name`, from, to)
	if err != nil {
		return nil, err
	}
	list, err := pgx.CollectRows(rows, func(row pgx.CollectableRow) (holiday, error) {
		var (
			h holiday
			d time.Time
		)
		err := row.Scan(&d, &h.Name)
		h.Day = core.FormatDay(d)
		return h, err
	})
	if list == nil {
		list = []holiday{}
	}
	return list, err
}
