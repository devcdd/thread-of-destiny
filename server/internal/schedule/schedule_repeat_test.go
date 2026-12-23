package schedule

import (
	"strings"
	"testing"
	"time"

	"thread-of-destiny/server/internal/core"
)

func startsOf(t *testing.T, f scheduleFields, from, to string) string {
	t.Helper()
	var days []string
	for _, d := range f.startsBetween(mustDay(t, from), mustDay(t, to)) {
		days = append(days, core.FormatDay(d))
	}
	return strings.Join(days, " ")
}

func mustSchedule(t *testing.T, in scheduleInput) scheduleFields {
	t.Helper()
	f, err := cleanSchedule(in)
	if err != nil {
		t.Fatalf("%+v: %v", in, err)
	}
	return f
}

func TestCleanRepeat(t *testing.T) {
	// 2026-12-24는 목요일이다. 시작하는 날의 요일은 보내지 않아도 들어가고 일요일부터 순서대로 둔다.
	f := mustSchedule(t, scheduleInput{Title: "운동", StartsOn: "2026-12-24", Repeat: &repeatInput{Unit: repeatWeek, Weekdays: []int{6, 1, 1}}})
	if got := f.Repeat.Weekdays; len(got) != 3 || got[0] != time.Monday || got[1] != time.Thursday || got[2] != time.Saturday {
		t.Errorf("요일: %v", got)
	}
	if f := mustSchedule(t, scheduleInput{Title: "a", StartsOn: "2026-12-24", Repeat: &repeatInput{Unit: repeatMonth, Weekdays: []int{1}, Until: new(" ")}}); f.Repeat.Weekdays != nil || f.Repeat.Until != nil {
		t.Errorf("매주가 아니면 요일을 버리고, 빈 종료일은 끝없는 반복이다: %+v", f.Repeat)
	}
	// 월요일과 수요일에 반복하면 다음 회차가 이틀 뒤라서 이틀짜리 일정까지 된다.
	mustSchedule(t, scheduleInput{Title: "a", StartsOn: "2026-12-21", EndsOn: "2026-12-22", Repeat: &repeatInput{Unit: repeatWeek, Weekdays: []int{3}}})

	for _, in := range []scheduleInput{
		{Title: "a", StartsOn: "2026-12-24", Repeat: &repeatInput{Unit: "hour"}},
		{Title: "a", StartsOn: "2026-12-24", Repeat: &repeatInput{Unit: repeatWeek, Weekdays: []int{7}}},
		{Title: "a", StartsOn: "2026-12-24", Repeat: &repeatInput{Unit: repeatDay, Until: new("2026-12-23")}},
		{Title: "a", StartsOn: "2026-12-24", EndsOn: "2026-12-25", Repeat: &repeatInput{Unit: repeatDay}},
		{Title: "a", StartsOn: "2026-12-21", EndsOn: "2026-12-23", Repeat: &repeatInput{Unit: repeatWeek, Weekdays: []int{3}}},
		{Title: "a", StartsOn: "2026-12-01", EndsOn: "2026-12-29", Repeat: &repeatInput{Unit: repeatMonth}},
	} {
		if _, err := cleanSchedule(in); err == nil {
			t.Errorf("막아야 하는 반복: %+v %+v", in, in.Repeat)
		}
	}
}

func TestStartsBetween(t *testing.T) {
	once := mustSchedule(t, scheduleInput{Title: "여행", StartsOn: "2026-12-30", EndsOn: "2027-01-02"})
	if got := startsOf(t, once, "2027-01-01", "2027-01-31"); got != "2026-12-30" {
		t.Errorf("걸친 한 번뿐인 일정: %q", got)
	}
	if got := startsOf(t, once, "2027-01-03", "2027-01-31"); got != "" {
		t.Errorf("끝난 일정: %q", got)
	}

	daily := mustSchedule(t, scheduleInput{Title: "약", StartsOn: "2026-12-30", Repeat: &repeatInput{Unit: repeatDay, Until: new("2027-01-02")}})
	if got := startsOf(t, daily, "2026-12-01", "2027-01-31"); got != "2026-12-30 2026-12-31 2027-01-01 2027-01-02" {
		t.Errorf("매일: %q", got)
	}

	weekly := mustSchedule(t, scheduleInput{Title: "운동", StartsOn: "2026-12-24", Repeat: &repeatInput{Unit: repeatWeek, Weekdays: []int{1}}})
	if got := startsOf(t, weekly, "2026-12-01", "2027-01-05"); got != "2026-12-24 2026-12-28 2026-12-31 2027-01-04" {
		t.Errorf("매주 월, 목요일: %q", got)
	}

	// 31일이 없는 달은 그달 마지막 날이다.
	monthly := mustSchedule(t, scheduleInput{Title: "월세", StartsOn: "2027-01-31", Repeat: &repeatInput{Unit: repeatMonth}})
	if got := startsOf(t, monthly, "2027-01-01", "2027-04-30"); got != "2027-01-31 2027-02-28 2027-03-31 2027-04-30" {
		t.Errorf("매월 31일: %q", got)
	}
	if got := startsOf(t, monthly, "2028-02-01", "2028-02-29"); got != "2028-02-29" {
		t.Errorf("몇 해 뒤 윤년 2월: %q", got)
	}

	yearly := mustSchedule(t, scheduleInput{Title: "기념", StartsOn: "2024-02-29", Repeat: &repeatInput{Unit: repeatYear}})
	if got := startsOf(t, yearly, "2027-01-01", "2028-12-31"); got != "2027-02-28 2028-02-29" {
		t.Errorf("매년 2월 29일: %q", got)
	}

	// 이틀짜리 회차는 전날 시작했어도 걸친다.
	twoDays := mustSchedule(t, scheduleInput{Title: "당직", StartsOn: "2026-12-04", EndsOn: "2026-12-05", Repeat: &repeatInput{Unit: repeatWeek}})
	if got := startsOf(t, twoDays, "2026-12-12", "2026-12-12"); got != "2026-12-11" {
		t.Errorf("전날 시작한 회차: %q", got)
	}
}

func TestOccurrencesKeepFirstStart(t *testing.T) {
	f := mustSchedule(t, scheduleInput{Title: "당직", StartsOn: "2026-12-04", EndsOn: "2026-12-05", Repeat: &repeatInput{Unit: repeatWeek}})
	_, weekdays, _ := f.repeatArgs()
	stored := (&scheduleRow{s: Schedule{ID: "s1", Title: f.Title}, start: f.StartsOn, end: f.EndsOn, unit: new(repeatWeek), weekdays: weekdays}).schedule()
	list := stored.occurrencesBetween(mustDay(t, "2026-12-10"), mustDay(t, "2026-12-20"))
	if len(list) != 2 || list[1].StartsOn != "2026-12-18" || list[1].EndsOn != "2026-12-19" {
		t.Fatalf("회차: %+v", list)
	}
	if list[1].Repeat.StartsOn != "2026-12-04" || list[1].Repeat.EndsOn != "2026-12-05" || !list[1].fields().StartsOn.Equal(f.StartsOn) {
		t.Errorf("회차에서도 첫 회차의 날짜를 알 수 있어야 한다: %+v", list[1].Repeat)
	}
}

func TestNextRemindAt(t *testing.T) {
	at := func(s string) time.Time {
		v, err := time.ParseInLocation("2006-01-02 15:04", s, core.KST)
		if err != nil {
			t.Fatal(err)
		}
		return v
	}
	// 2026-12-24는 목요일이다. 매주 목요일 19시 일정을 하루 전에 알린다.
	weekly := mustSchedule(t, scheduleInput{Title: "운동", StartsOn: "2026-12-24", StartTime: "19:00", RemindMinutes: new(24 * 60),
		Repeat: &repeatInput{Unit: repeatWeek, Until: new("2027-01-07")}})
	for after, want := range map[string]string{
		"2026-12-01 00:00": "2026-12-23 19:00",
		"2026-12-23 19:00": "2026-12-30 19:00",
		"2026-12-30 19:00": "2027-01-06 19:00",
	} {
		if got := weekly.nextRemindAt(at(after)); got == nil || !got.Equal(at(want)) {
			t.Errorf("%s 뒤: got %v, want %s", after, got, want)
		}
	}
	if got := weekly.nextRemindAt(at("2027-01-06 19:00")); got != nil {
		t.Errorf("남은 회차가 없으면 알림도 없다: %v", got)
	}

	// 종일 일정을 그날 오전 9시에 알린다.
	daily := mustSchedule(t, scheduleInput{Title: "약", StartsOn: "2026-12-24", RemindMinutes: new(-9 * 60), Repeat: &repeatInput{Unit: repeatDay}})
	if got := daily.nextRemindAt(at("2026-12-25 08:59")); got == nil || !got.Equal(at("2026-12-25 09:00")) {
		t.Errorf("오늘 알림이 남았다: %v", got)
	}
	if got := daily.nextRemindAt(at("2026-12-25 09:00")); got == nil || !got.Equal(at("2026-12-26 09:00")) {
		t.Errorf("오늘 알림이 갔으면 내일이다: %v", got)
	}
	yearly := mustSchedule(t, scheduleInput{Title: "제사", StartsOn: "2026-12-24", RemindMinutes: new(15 * 60), Repeat: &repeatInput{Unit: repeatYear}})
	if got := yearly.nextRemindAt(at("2026-12-23 09:00")); got == nil || !got.Equal(at("2027-12-23 09:00")) {
		t.Errorf("하루 전에 알리는 종일 반복 일정: %v", got)
	}
	if day := remindedDay(yearly, at("2027-12-23 09:00")); core.FormatDay(day) != "2027-12-24" {
		t.Errorf("하루 전에 알린 종일 일정의 날: %s", core.FormatDay(day))
	}
	if day := remindedDay(daily, at("2026-12-25 09:00")); core.FormatDay(day) != "2026-12-25" {
		t.Errorf("알림이 간 회차의 날: %s", core.FormatDay(day))
	}
	if day := remindedDay(weekly, at("2026-12-30 19:00")); core.FormatDay(day) != "2026-12-31" {
		t.Errorf("하루 전 알림이 간 회차의 날: %s", core.FormatDay(day))
	}

	// 반복하지 않는 일정은 지났어도 그 한 번의 시각을 준다. 지난 알림은 저장할 때 보낸 것으로 친다.
	once := mustSchedule(t, scheduleInput{Title: "저녁", StartsOn: "2026-12-24", StartTime: "19:00", RemindMinutes: new(0)})
	if got := once.nextRemindAt(at("2027-01-01 00:00")); got == nil || !got.Equal(at("2026-12-24 19:00")) {
		t.Errorf("한 번뿐인 일정: %v", got)
	}
}

func TestRepeatICS(t *testing.T) {
	rule := func(in scheduleInput) string { return rruleOf(mustSchedule(t, in)) }
	for want, in := range map[string]scheduleInput{
		"FREQ=DAILY;UNTIL=20270102":                          {Title: "a", StartsOn: "2026-12-24", Repeat: &repeatInput{Unit: repeatDay, Until: new("2027-01-02")}},
		"FREQ=WEEKLY;BYDAY=MO,TH":                            {Title: "a", StartsOn: "2026-12-24", Repeat: &repeatInput{Unit: repeatWeek, Weekdays: []int{1}}},
		"FREQ=MONTHLY":                                       {Title: "a", StartsOn: "2026-12-24", Repeat: &repeatInput{Unit: repeatMonth}},
		"FREQ=MONTHLY;BYMONTHDAY=28,29,30;BYSETPOS=-1":       {Title: "a", StartsOn: "2026-12-30", Repeat: &repeatInput{Unit: repeatMonth}},
		"FREQ=YEARLY":                                        {Title: "a", StartsOn: "2026-12-24", Repeat: &repeatInput{Unit: repeatYear}},
		"FREQ=YEARLY;BYMONTH=2;BYMONTHDAY=28,29;BYSETPOS=-1": {Title: "a", StartsOn: "2024-02-29", Repeat: &repeatInput{Unit: repeatYear}},
		// 한국 시간 1월 2일의 마지막 초는 UTC 14시 59분 59초다.
		"FREQ=DAILY;UNTIL=20270102T145959Z": {Title: "a", StartsOn: "2026-12-24", StartTime: "08:00", Repeat: &repeatInput{Unit: repeatDay, Until: new("2027-01-02")}},
	} {
		if got := rule(in); got != want {
			t.Errorf("got %q, want %q", got, want)
		}
	}

	timed := mustSchedule(t, scheduleInput{Title: "운동", StartsOn: "2026-12-24", StartTime: "08:00", Repeat: &repeatInput{Unit: repeatWeek}})
	out := string(buildICS("운명의 실", []icsEvent{icsEventOf(timed, "a@x", time.Time{})}, time.Date(2026, 12, 1, 0, 0, 0, 0, time.UTC)))
	for _, want := range []string{
		"BEGIN:VTIMEZONE\r\nTZID:Asia/Seoul\r\n",
		"DTSTART;TZID=Asia/Seoul:20261224T080000\r\nDTEND;TZID=Asia/Seoul:20261224T090000\r\nRRULE:FREQ=WEEKLY;BYDAY=TH\r\n",
	} {
		if !strings.Contains(out, want) {
			t.Errorf("빠진 줄 %q\n%s", want, out)
		}
	}
	allDay := mustSchedule(t, scheduleInput{Title: "약", StartsOn: "2026-12-24", Repeat: &repeatInput{Unit: repeatDay}})
	out = string(buildICS("운명의 실", []icsEvent{icsEventOf(allDay, "a@x", time.Time{})}, time.Date(2026, 12, 1, 0, 0, 0, 0, time.UTC)))
	if !strings.Contains(out, "DTSTART;VALUE=DATE:20261224\r\nDTEND;VALUE=DATE:20261225\r\nRRULE:FREQ=DAILY\r\n") || strings.Contains(out, "VTIMEZONE") {
		t.Errorf("종일 반복은 날짜만 쓰고 시간대 정의를 넣지 않는다\n%s", out)
	}
}

func TestRepeatNoteBody(t *testing.T) {
	for want, in := range map[string]scheduleInput{
		"매일 약": {Title: "약", StartsOn: "2026-12-24", Repeat: &repeatInput{Unit: repeatDay}},
		"매주 월, 목요일 오후 7:00 운동": {Title: "운동", StartsOn: "2026-12-24", StartTime: "19:00", Repeat: &repeatInput{Unit: repeatWeek, Weekdays: []int{1}}},
		"매월 24일 월세":            {Title: "월세", StartsOn: "2026-12-24", Repeat: &repeatInput{Unit: repeatMonth}},
		"매년 12월 24일 기념":        {Title: "기념", StartsOn: "2026-12-24", Repeat: &repeatInput{Unit: repeatYear}},
	} {
		if got := scheduleNoteBody(mustSchedule(t, in)); got != want {
			t.Errorf("got %q, want %q", got, want)
		}
	}
}
