package main

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"log"
	"net/http"
	"net/url"
	"strconv"
	"strings"
	"time"

	"github.com/jackc/pgx/v5"
)

// 한국천문연구원 특일 정보(공공데이터포털). 임시공휴일은 정부가 정하면 며칠 안에 들어와서 하루 두 번 다시 받는다.
const (
	holidayAPIBase     = "https://apis.data.go.kr/B090041/openapi/service/SpcdeInfoService"
	holidayRefreshTick = 12 * time.Hour
)

// API 이름을 달력에서 흔히 부르는 이름으로 바꾼다. "대체공휴일(기독탄신일)"처럼 괄호 안에도 들어 있다.
var holidayDisplayNames = strings.NewReplacer("1월1일", "신정", "기독탄신일", "크리스마스")

// holiday는 쉬는 날 하나다. 캘린더 화면에만 보이고 ics 내려받기와 구독에는 넣지 않는다.
type holiday struct {
	Day  string `json:"day"`
	Name string `json:"name"`
}

func (a *app) runHolidayRefresh(ctx context.Context) {
	ticker := time.NewTicker(holidayRefreshTick)
	defer ticker.Stop()
	for {
		if err := a.refreshHolidays(ctx); err != nil {
			log.Printf("공휴일 받기: %v", err)
		}
		select {
		case <-ctx.Done():
			return
		case <-ticker.C:
		}
	}
}

// refreshHolidays는 작년부터 내년까지 공휴일을 받아 해마다 통째로 바꾼다. 한 해를 못 받으면 그해는 전에 받은 것을 그대로 둔다.
func (a *app) refreshHolidays(ctx context.Context) error {
	if a.cfg.HolidayAPIKey == "" {
		return nil
	}
	year := a.now().In(kst).Year()
	var errs []error
	for y := year - 1; y <= year+1; y++ {
		list, err := a.fetchHolidays(ctx, y)
		if err != nil {
			errs = append(errs, fmt.Errorf("%d년: %w", y, err))
			continue
		}
		// 내년 것은 천문연이 그해 중반에 올려서 그전에는 비어 온다. 비었을 때 지우면 받아 둔 것까지 사라진다.
		if len(list) == 0 {
			continue
		}
		if err := a.replaceHolidays(ctx, y, list); err != nil {
			errs = append(errs, fmt.Errorf("%d년 저장: %w", y, err))
		}
	}
	return errors.Join(errs...)
}

func (a *app) replaceHolidays(ctx context.Context, year int, list []holiday) error {
	tx, err := a.db.Begin(ctx)
	if err != nil {
		return err
	}
	defer tx.Rollback(ctx)
	from := time.Date(year, 1, 1, 0, 0, 0, 0, time.UTC)
	if _, err := tx.Exec(ctx, `delete from holidays where day >= $1 and day < $2`, from, from.AddDate(1, 0, 0)); err != nil {
		return err
	}
	for _, h := range list {
		if _, err := tx.Exec(ctx, `insert into holidays (day, name) values ($1, $2) on conflict do nothing`, h.Day, h.Name); err != nil {
			return err
		}
	}
	return tx.Commit(ctx)
}

func (a *app) fetchHolidays(ctx context.Context, year int) ([]holiday, error) {
	key := a.cfg.HolidayAPIKey
	// 포털이 주는 일반 인증키는 Encoding과 Decoding 두 가지다. 어느 쪽을 넣어도 한 번만 인코딩되게 푼다.
	if decoded, err := url.QueryUnescape(key); err == nil && strings.Contains(key, "%") {
		key = decoded
	}
	q := url.Values{"solYear": {strconv.Itoa(year)}, "numOfRows": {"100"}, "_type": {"json"}, "ServiceKey": {key}}
	base := a.holidayAPIBase
	if base == "" {
		base = holidayAPIBase
	}
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, base+"/getRestDeInfo?"+q.Encode(), nil)
	if err != nil {
		return nil, err
	}
	res, err := a.httpClient.Do(req)
	if err != nil {
		return nil, err
	}
	defer res.Body.Close()
	body, err := io.ReadAll(io.LimitReader(res.Body, 1<<20))
	if err != nil {
		return nil, err
	}
	return parseHolidays(res.StatusCode, body)
}

func parseHolidays(status int, body []byte) ([]holiday, error) {
	// 키가 틀리거나 등록 전이면 _type=json을 줘도 XML 오류가 온다.
	if trimmed := bytes.TrimSpace(body); len(trimmed) > 0 && trimmed[0] == '<' {
		return nil, fmt.Errorf("오류 응답(%d): %s", status, xmlText(trimmed, "returnAuthMsg", "resultMsg"))
	}
	if status != http.StatusOK {
		return nil, fmt.Errorf("응답 %d", status)
	}
	var payload struct {
		Response struct {
			Header struct {
				ResultCode string `json:"resultCode"`
				ResultMsg  string `json:"resultMsg"`
			} `json:"header"`
			Body struct {
				Items json.RawMessage `json:"items"`
			} `json:"body"`
		} `json:"response"`
	}
	if err := json.Unmarshal(body, &payload); err != nil {
		return nil, fmt.Errorf("응답 읽기: %w", err)
	}
	if code := payload.Response.Header.ResultCode; code != "00" {
		return nil, fmt.Errorf("결과 %s %s", code, payload.Response.Header.ResultMsg)
	}
	type item struct {
		Locdate   int    `json:"locdate"`
		DateName  string `json:"dateName"`
		IsHoliday string `json:"isHoliday"`
	}
	var items []item
	// 없으면 items가 빈 문자열로, 하나면 item이 배열이 아닌 객체로 온다.
	if raw := bytes.TrimSpace(payload.Response.Body.Items); len(raw) > 0 && raw[0] == '{' {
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
		if it.IsHoliday != "Y" {
			continue
		}
		d, err := time.Parse("20060102", strconv.Itoa(it.Locdate))
		if err != nil {
			return nil, fmt.Errorf("날짜 %d: %w", it.Locdate, err)
		}
		list = append(list, holiday{Day: formatDay(d), Name: holidayDisplayNames.Replace(strings.TrimSpace(it.DateName))})
	}
	return list, nil
}

// xmlText는 오류 XML에서 처음 찾은 태그의 글을 꺼낸다. 못 찾으면 앞부분을 그대로 준다.
func xmlText(body []byte, tags ...string) string {
	s := string(body)
	for _, tag := range tags {
		start := strings.Index(s, "<"+tag+">")
		end := strings.Index(s, "</"+tag+">")
		if start >= 0 && end > start {
			return s[start+len(tag)+2 : end]
		}
	}
	if len(s) > 200 {
		s = s[:200]
	}
	return s
}

func (a *app) holidaysBetween(ctx context.Context, from, to day) ([]holiday, error) {
	rows, err := a.db.Query(ctx, `select day, name from holidays where day >= $1 and day <= $2 order by day, name`, from, to)
	if err != nil {
		return nil, err
	}
	list, err := pgx.CollectRows(rows, func(row pgx.CollectableRow) (holiday, error) {
		var (
			h holiday
			d time.Time
		)
		err := row.Scan(&d, &h.Name)
		h.Day = formatDay(d)
		return h, err
	})
	if list == nil {
		list = []holiday{}
	}
	return list, err
}
