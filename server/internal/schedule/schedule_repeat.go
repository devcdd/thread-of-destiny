package schedule

import (
	"errors"
	"fmt"
	"slices"
	"strings"
	"time"

	"thread-of-destiny/server/internal/core"
)

// 반복 일정. 일정 한 건에 반복 규칙을 두고 회차는 저장하지 않는다. 볼 때마다 첫 회차(StartsOn)에서 계산한다.
// 회차마다 따로 고치거나 지우지 않아서, 고치고 지우면 모든 회차가 함께 바뀐다.

const (
	repeatDay   = "day"
	repeatWeek  = "week"
	repeatMonth = "month"
	repeatYear  = "year"
)

type repeatInput struct {
	Unit string `json:"unit"`
	// 매주일 때 반복할 요일. 0이 일요일이다. 시작하는 날의 요일은 빼고 보내도 넣는다.
	Weekdays []int `json:"weekdays"`
	// 이날까지 시작하는 회차만 둔다. 비우면 끝없이 반복한다.
	Until *string `json:"until"`
}

type repeatRule struct {
	Unit string
	// 매주일 때만 쓴다. 일요일부터 순서대로이고 첫 회차의 요일이 늘 들어 있다.
	Weekdays []time.Weekday
	Until    *core.Day
}

// scheduleRepeat는 화면에 보내는 반복 규칙이다.
type scheduleRepeat struct {
	Unit     string  `json:"unit"`
	Weekdays []int   `json:"weekdays"`
	Until    *string `json:"until"`
	// 첫 회차의 날짜. 목록에서는 일정의 startsOn, endsOn이 회차마다 달라서, 고칠 때는 이 값을 쓴다.
	StartsOn string `json:"startsOn"`
	EndsOn   string `json:"endsOn"`
}

// 다음 회차까지 가장 짧은 간격(일). 일정 길이가 이보다 짧아야 회차끼리 겹치지 않는다.
const (
	repeatMonthMinDays = 28
	repeatYearMinDays  = 365
)

func (r repeatRule) minGapDays() int {
	switch r.Unit {
	case repeatDay:
		return 1
	case repeatWeek:
		gap := 7
		for i, w := range r.Weekdays {
			next := r.Weekdays[(i+1)%len(r.Weekdays)]
			if d := (int(next-w) + 7) % 7; d > 0 {
				gap = min(gap, d)
			}
		}
		return gap
	case repeatMonth:
		return repeatMonthMinDays
	}
	return repeatYearMinDays
}

func cleanRepeat(in repeatInput, startsOn, endsOn core.Day) (*repeatRule, error) {
	r := repeatRule{Unit: in.Unit}
	switch in.Unit {
	case repeatDay, repeatMonth, repeatYear:
	case repeatWeek:
		r.Weekdays = []time.Weekday{startsOn.Weekday()}
		for _, w := range in.Weekdays {
			if w < 0 || w > 6 {
				return nil, errors.New("반복할 요일을 다시 골라 주세요")
			}
			if !slices.Contains(r.Weekdays, time.Weekday(w)) {
				r.Weekdays = append(r.Weekdays, time.Weekday(w))
			}
		}
		slices.Sort(r.Weekdays)
	default:
		return nil, errors.New("반복 주기를 다시 골라 주세요")
	}
	if in.Until != nil && strings.TrimSpace(*in.Until) != "" {
		until, err := core.ParseDay(strings.TrimSpace(*in.Until))
		if err != nil {
			return nil, err
		}
		if until.Before(startsOn) {
			return nil, errors.New("반복이 끝나는 날은 시작하는 날과 같거나 뒤여야 합니다")
		}
		r.Until = &until
	}
	if int(endsOn.Sub(startsOn)/(24*time.Hour)) >= r.minGapDays() {
		return nil, errors.New("반복하는 일정은 다음 회차가 시작하기 전에 끝나야 합니다")
	}
	return &r, nil
}

// monthsAfter는 n달 뒤 같은 날이다. 31일처럼 그달에 없는 날이면 그달 마지막 날로 맞춘다.
func monthsAfter(d core.Day, n int) core.Day {
	first := time.Date(d.Year(), d.Month()+time.Month(n), 1, 0, 0, 0, 0, time.UTC)
	return first.AddDate(0, 0, min(d.Day(), first.AddDate(0, 1, -1).Day())-1)
}

// startsBetween은 from과 to 사이(둘 다 포함)에 걸친 회차들의 시작일이다. 반복하지 않는 일정은 걸칠 때 시작일 하나를 준다.
func (f scheduleFields) startsBetween(from, to core.Day) []core.Day {
	// 며칠짜리 일정은 from보다 먼저 시작한 회차도 걸친다.
	first, last := from.Add(-f.EndsOn.Sub(f.StartsOn)), to
	if first.Before(f.StartsOn) {
		first = f.StartsOn
	}
	if f.Repeat == nil {
		if f.StartsOn.After(last) || f.StartsOn.Before(first) {
			return nil
		}
		return []core.Day{f.StartsOn}
	}
	if f.Repeat.Until != nil && f.Repeat.Until.Before(last) {
		last = *f.Repeat.Until
	}
	var list []core.Day
	switch f.Repeat.Unit {
	case repeatDay, repeatWeek:
		for d := first; !d.After(last); d = d.AddDate(0, 0, 1) {
			if f.Repeat.Unit == repeatDay || slices.Contains(f.Repeat.Weekdays, d.Weekday()) {
				list = append(list, d)
			}
		}
	case repeatMonth:
		for n := (first.Year()-f.StartsOn.Year())*12 + int(first.Month()-f.StartsOn.Month()); ; n++ {
			d := monthsAfter(f.StartsOn, n)
			if d.After(last) {
				break
			}
			if !d.Before(first) {
				list = append(list, d)
			}
		}
	case repeatYear:
		for n := first.Year() - f.StartsOn.Year(); ; n++ {
			d := core.YearsAfter(f.StartsOn, n)
			if d.After(last) {
				break
			}
			if !d.Before(first) {
				list = append(list, d)
			}
		}
	}
	return list
}

// 다음 알림을 찾을 때 내다보는 날수. 매년 반복도 다음 회차가 이 안에 든다.
const repeatLookaheadDays = 400

// nextRemindAt은 다음에 알림을 보낼 시각이다. 알리지 않는 일정이면 nil이다.
// 반복하지 않는 일정은 지났더라도 그 한 번의 시각을 주고, 반복하는 일정은 after보다 뒤인 첫 회차의 시각을 준다(남은 회차가 없으면 nil).
func (f scheduleFields) nextRemindAt(after time.Time) *time.Time {
	if f.RemindMinutes == nil {
		return nil
	}
	if f.Repeat == nil {
		return f.remindAt()
	}
	// "하루 전" 알림은 회차 전날에, 종일 일정의 알림은 회차 당일 늦게 가서 앞뒤로 넉넉히 본다.
	from := core.DayOf(after).AddDate(0, 0, -2)
	for _, start := range f.startsBetween(from, from.AddDate(0, 0, repeatLookaheadDays)) {
		if at := f.remindAtOn(start); at.After(after) {
			return &at
		}
	}
	return nil
}

var weekdayNames = [...]string{"일", "월", "화", "수", "목", "금", "토"}

// repeatLabel은 "매주 월, 수요일", "매월 24일"처럼 언제 반복하는지 쓴다.
func repeatLabel(f scheduleFields) string {
	switch f.Repeat.Unit {
	case repeatDay:
		return "매일"
	case repeatWeek:
		names := make([]string, len(f.Repeat.Weekdays))
		for i, w := range f.Repeat.Weekdays {
			names[i] = weekdayNames[w]
		}
		return "매주 " + strings.Join(names, ", ") + "요일"
	case repeatMonth:
		return fmt.Sprintf("매월 %d일", f.StartsOn.Day())
	}
	return fmt.Sprintf("매년 %d월 %d일", int(f.StartsOn.Month()), f.StartsOn.Day())
}

var icsWeekdays = [...]string{"SU", "MO", "TU", "WE", "TH", "FR", "SA"}

// rruleOf는 반복 규칙을 RFC 5545 RRULE 값으로 쓴다.
// 그달에 없는 날을 마지막 날로 맞추는 것은 "28일부터 그날까지 중 마지막"(BYSETPOS=-1)으로 나타낸다.
func rruleOf(f scheduleFields) string {
	var rule string
	switch f.Repeat.Unit {
	case repeatDay:
		rule = "FREQ=DAILY"
	case repeatWeek:
		codes := make([]string, len(f.Repeat.Weekdays))
		for i, w := range f.Repeat.Weekdays {
			codes[i] = icsWeekdays[w]
		}
		rule = "FREQ=WEEKLY;BYDAY=" + strings.Join(codes, ",")
	case repeatMonth:
		rule = "FREQ=MONTHLY"
		if last := f.StartsOn.Day(); last > repeatMonthMinDays {
			rule += ";BYMONTHDAY=" + monthDaysUpTo(last) + ";BYSETPOS=-1"
		}
	case repeatYear:
		rule = "FREQ=YEARLY"
		if f.StartsOn.Month() == time.February && f.StartsOn.Day() == 29 {
			rule += ";BYMONTH=2;BYMONTHDAY=28,29;BYSETPOS=-1"
		}
	}
	switch until := f.Repeat.Until; {
	case until == nil:
	case f.StartTime == nil:
		rule += ";UNTIL=" + until.Format("20060102")
	default:
		// 시각이 있는 일정의 UNTIL은 UTC 시각이어야 해서, 한국 시간으로 그날의 마지막 초를 쓴다.
		rule += ";UNTIL=" + clockOn(until.AddDate(0, 0, 1), "00:00").Add(-time.Second).UTC().Format(icsUTCLayout)
	}
	return rule
}

func monthDaysUpTo(last int) string {
	var days []string
	for d := repeatMonthMinDays; d <= last; d++ {
		days = append(days, fmt.Sprint(d))
	}
	return strings.Join(days, ",")
}
