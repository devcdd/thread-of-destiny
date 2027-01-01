package schedule

import (
	"context"
	"encoding/json"
	"fmt"
	"net/http"
	"net/http/httptest"
	"net/url"
	"slices"
	"strings"
	"testing"
	"time"

	"thread-of-destiny/server/internal/core"
	"thread-of-destiny/server/internal/httpx"
)

type searchResult struct {
	Hits []struct {
		Schedule    *Schedule
		Anniversary *core.Anniversary
	}
	NextOffset *int
	Today      string
}

func searchSchedules(t *testing.T, a *Service, u core.User, q string, offset int) (int, searchResult) {
	t.Helper()
	r := httptest.NewRequest(http.MethodGet, fmt.Sprintf("/api/schedules/search?q=%s&offset=%d", url.QueryEscape(q), offset), nil)
	r = r.WithContext(context.WithValue(r.Context(), core.CtxKey{}, u))
	rec := httptest.NewRecorder()
	httpx.Handler(a.HandleSearchSchedules).ServeHTTP(rec, r)
	var res searchResult
	if rec.Code == http.StatusOK {
		if err := json.Unmarshal(rec.Body.Bytes(), &res); err != nil || res.Hits == nil {
			t.Fatalf("검색 결과: %v %s", err, rec.Body)
		}
	}
	return rec.Code, res
}

// linesOf는 결과를 "2026-12-24 저녁"처럼 날짜와 이름으로 줄인다.
func linesOf(res searchResult) []string {
	lines := []string{}
	for _, h := range res.Hits {
		if h.Anniversary != nil {
			lines = append(lines, h.Anniversary.Day+" "+h.Anniversary.Title)
		} else {
			lines = append(lines, h.Schedule.StartsOn+" "+h.Schedule.Title)
		}
	}
	return lines
}

func newSearchApp(t *testing.T) *Service {
	a := newDBApp(t)
	a.Now = func() time.Time { return time.Date(2026, 12, 20, 12, 0, 0, 0, core.KST) }
	return a
}

func addSchedule(t *testing.T, a *Service, u core.User, body string) Schedule {
	t.Helper()
	code, s := scheduleRequest(t, a, u, http.MethodPost, "", body)
	if code != http.StatusCreated {
		t.Fatalf("일정 등록 %d: %s", code, body)
	}
	return s
}

func TestSearchSchedules(t *testing.T) {
	a := newSearchApp(t)
	me, partner := newTestCouple(t, a)
	stranger, _ := newTestCouple(t, a)
	addSchedule(t, a, me, `{"title":"바다 여행","startsOn":"2027-01-10","endsOn":"2027-01-12","together":true,"places":[{"label":"속초 중앙시장","address":"강원 속초시 중앙로","lat":38.2,"lng":128.59},{"label":"안목해변","address":"강원 강릉시 창해로","lat":37.77,"lng":128.94}]}`)
	addSchedule(t, a, partner, `{"title":"먼저 간 여행","startsOn":"2026-12-18","endsOn":"2026-12-20"}`)
	addSchedule(t, a, me, `{"title":"짐 싸기","startsOn":"2027-01-09","startTime":"20:00","memo":"여행 가방 꺼내기"}`)
	addSchedule(t, a, me, `{"title":"예매","startsOn":"2027-01-09","memo":"여행 기차표"}`)
	addSchedule(t, a, me, `{"title":"지난 여행","startsOn":"2020-05-05"}`)
	addSchedule(t, a, me, `{"title":"가을 여행","startsOn":"2026-10-03"}`)
	addSchedule(t, a, stranger, `{"title":"남의 여행","startsOn":"2026-12-25","memo":"안목해변"}`)

	for q, want := range map[string][]string{
		// 오늘에 걸친 것부터 앞으로 올 것을 가까운 순으로, 그 뒤에 지난 것을 최근 순으로 준다.
		" 여행 ": {"2026-12-18 먼저 간 여행", "2027-01-09 예매", "2027-01-09 짐 싸기", "2027-01-10 바다 여행", "2026-10-03 가을 여행", "2020-05-05 지난 여행"},
		"안목":   {"2027-01-10 바다 여행"},
		"강릉시":  {"2027-01-10 바다 여행"},
		"기차표":  {"2027-01-09 예매"},
		"없는 말": {},
	} {
		if code, res := searchSchedules(t, a, partner, q, 0); code != http.StatusOK || !slices.Equal(linesOf(res), want) || res.NextOffset != nil || res.Today != "2026-12-20" {
			t.Errorf("%q: %d %v %v %s", q, code, linesOf(res), res.NextOffset, res.Today)
		}
	}
	if _, res := searchSchedules(t, a, me, "안목", 0); len(res.Hits[0].Schedule.Places) != 2 || res.Hits[0].Schedule.Places[1].Label != "안목해변" {
		t.Errorf("장소가 여럿이면 적은 순서대로 모두 줘야 한다: %+v", res.Hits[0].Schedule.Places)
	}
	if _, res := searchSchedules(t, a, stranger, "여행", 0); !slices.Equal(linesOf(res), []string{"2026-12-25 남의 여행"}) {
		t.Errorf("다른 커플의 일정이 섞였다: %v", linesOf(res))
	}
}

func TestSearchSchedulesLiteral(t *testing.T) {
	a := newSearchApp(t)
	me, _ := newTestCouple(t, a)
	for _, title := range []string{"50% 할인", "500원", "team_lunch", "teamXlunch", `C:\temp`, "Movie Night"} {
		body, _ := json.Marshal(map[string]string{"title": title, "startsOn": "2026-12-24"})
		addSchedule(t, a, me, string(body))
	}
	for q, want := range map[string]string{"50%": "50% 할인", "%": "50% 할인", "team_": "team_lunch", `\`: `C:\temp`, "movie": "Movie Night"} {
		if _, res := searchSchedules(t, a, me, q, 0); !slices.Equal(linesOf(res), []string{"2026-12-24 " + want}) {
			t.Errorf("%q를 글자 그대로 찾아야 한다: %v", q, linesOf(res))
		}
	}
	for _, q := range []string{"", "  ", strings.Repeat("가", 101), "a\x00", "\xff"} {
		if code, _ := searchSchedules(t, a, me, q, 0); code != http.StatusBadRequest {
			t.Errorf("%q는 막아야 한다: %d", q, code)
		}
	}
	if code, _ := searchSchedules(t, a, me, strings.Repeat("가", 100), 0); code != http.StatusOK {
		t.Errorf("100자까지는 찾아야 한다: %d", code)
	}
}

func TestSearchRepeatingSchedules(t *testing.T) {
	a := newSearchApp(t)
	me, _ := newTestCouple(t, a)
	// 2026-12-20은 일요일이다.
	addSchedule(t, a, me, `{"title":"반복 운동","startsOn":"2025-01-06","repeat":{"unit":"week","weekdays":[1,3]}}`)
	addSchedule(t, a, me, `{"title":"반복 당직","startsOn":"2026-12-05","endsOn":"2026-12-06","repeat":{"unit":"week","weekdays":[6]}}`)
	addSchedule(t, a, me, `{"title":"반복 수영","startsOn":"2024-03-01","repeat":{"unit":"month","until":"2024-07-15"}}`)
	addSchedule(t, a, me, `{"title":"반복 제사","startsOn":"2028-05-01","repeat":{"unit":"year"}}`)
	_, res := searchSchedules(t, a, me, "반복", 0)
	if got, want := linesOf(res), []string{"2026-12-19 반복 당직", "2026-12-21 반복 운동", "2028-05-01 반복 제사", "2024-07-01 반복 수영"}; !slices.Equal(got, want) {
		t.Fatalf("반복하는 일정은 가장 가까운 회차로 한 건이어야 한다: %v", got)
	}
	if s := res.Hits[0].Schedule; s.EndsOn != "2026-12-20" || s.Repeat == nil || s.Repeat.StartsOn != "2026-12-05" {
		t.Errorf("회차의 마지막 날과 첫 회차의 날짜를 같이 알려야 한다: %+v %+v", s, s.Repeat)
	}
}

func TestSearchSeenPlay(t *testing.T) {
	a := newSearchApp(t)
	me, _ := newTestCouple(t, a)
	if _, err := a.DB.Exec(context.Background(), `insert into schedules (couple_id, author_id, title, starts_on, ends_on, together, from_dex) values ($1, $2, '호프', '2026-11-01', '2026-11-01', true, true)`, me.CoupleID, me.ID); err != nil {
		t.Fatal(err)
	}
	if _, res := searchSchedules(t, a, me, "호프", 0); len(res.Hits) != 1 || !res.Hits[0].Schedule.FromSeen {
		t.Errorf("놀도감에서 생긴 일정도 찾아야 한다: %v", linesOf(res))
	}
}

func TestSearchAnniversaries(t *testing.T) {
	a := newSearchApp(t)
	me, partner := newTestCouple(t, a)
	ctx := context.Background()
	if _, err := a.DB.Exec(ctx, `update couples set started_on = '2023-08-01' where id = $1`, me.CoupleID); err != nil {
		t.Fatal(err)
	}
	for id, v := range map[string][2]string{me.ID: {"서연", "1999-01-05"}, partner.ID: {"도윤", "1998-11-20"}} {
		if _, err := a.DB.Exec(ctx, `update users set nickname = $2, birthday = $3::date where id = $1`, id, v[0], v[1]); err != nil {
			t.Fatal(err)
		}
	}
	addSchedule(t, a, me, `{"title":"생일 케이크 예약","startsOn":"2026-12-28"}`)
	for q, want := range map[string][]string{
		"생일":    {"2026-12-28 생일 케이크 예약", "2027-01-05 서연 생일", "2027-11-20 도윤 생일"},
		"도윤":    {"2027-11-20 도윤 생일"},
		"주년":    {"2027-08-01 4주년"},
		"3주년":   {"2026-08-01 3주년"},
		"100일":  {"2023-11-08 100일"},
		"10":    {"2033-08-01 10주년"},
		"1300일": {"2027-02-20 1300일"},
		"99일":   {},
	} {
		if _, res := searchSchedules(t, a, me, q, 0); !slices.Equal(linesOf(res), want) {
			t.Errorf("%q: %v", q, linesOf(res))
		}
	}
}

func TestSearchSchedulesPages(t *testing.T) {
	a := newSearchApp(t)
	me, _ := newTestCouple(t, a)
	for i := range searchPage + 5 {
		addSchedule(t, a, me, fmt.Sprintf(`{"title":"약속 %02d","startsOn":"2027-01-%02d"}`, i, i%28+1))
	}
	_, all := searchSchedules(t, a, me, "약속", 0)
	if len(all.Hits) != searchPage || all.NextOffset == nil || *all.NextOffset != searchPage {
		t.Fatalf("첫 쪽: %d건 %v", len(all.Hits), all.NextOffset)
	}
	_, rest := searchSchedules(t, a, me, "약속", *all.NextOffset)
	lines := append(linesOf(all), linesOf(rest)...)
	days := make([]string, len(lines))
	for i, line := range lines {
		days[i] = line[:len("2027-01-01")]
	}
	slices.Sort(lines)
	if len(slices.Compact(lines)) != searchPage+5 || rest.NextOffset != nil || !slices.IsSorted(days) {
		t.Fatalf("이어 받으면 겹치거나 빠지는 것 없이 날짜순이어야 한다: %v", days)
	}
	if _, past := searchSchedules(t, a, me, "약속", 1000); len(past.Hits) != 0 || past.NextOffset != nil {
		t.Fatalf("끝을 넘기면 비어 있어야 한다: %v", linesOf(past))
	}
}
