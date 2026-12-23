package schedule

import (
	"bytes"
	"strings"
	"testing"
	"time"

	"thread-of-destiny/server/internal/core"
)

func TestCleanSchedule(t *testing.T) {
	f, err := cleanSchedule(scheduleInput{Title: "  여행 ", StartsOn: "2026-12-24"})
	if err != nil || f.Title != "여행" || !f.EndsOn.Equal(f.StartsOn) || f.StartTime != nil {
		t.Fatalf("종일 하루 일정: %+v, %v", f, err)
	}
	f, err = cleanSchedule(scheduleInput{Title: "저녁", StartsOn: "2026-12-24", StartTime: "19:00", EndTime: "21:30"})
	if err != nil || *f.StartTime != "19:00" || *f.EndTime != "21:30" {
		t.Fatalf("시각 일정: %+v, %v", f, err)
	}
	// 밤을 넘기는 일정은 끝나는 날이 뒤라서 시각이 앞이어도 된다.
	if _, err := cleanSchedule(scheduleInput{Title: "야간", StartsOn: "2026-12-24", EndsOn: "2026-12-25", StartTime: "22:00", EndTime: "02:00"}); err != nil {
		t.Fatalf("밤을 넘기는 일정: %v", err)
	}

	bad := []scheduleInput{
		{Title: " ", StartsOn: "2026-12-24"},
		{Title: strings.Repeat("가", scheduleTitleMaxRunes+1), StartsOn: "2026-12-24"},
		{Title: "a", StartsOn: "2026/12/24"},
		{Title: "a", StartsOn: "2026-12-24", EndsOn: "2026-12-23"},
		{Title: "a", StartsOn: "2026-01-01", EndsOn: "2027-01-02"},
		{Title: "a", StartsOn: "2026-12-24", EndTime: "10:00"},
		{Title: "a", StartsOn: "2026-12-24", StartTime: "25:00"},
		{Title: "a", StartsOn: "2026-12-24", StartTime: "10:00", EndTime: "10:00"},
		{Title: "a", StartsOn: "2026-12-24", Memo: strings.Repeat("가", scheduleMemoMaxRunes+1)},
	}
	for _, in := range bad {
		if _, err := cleanSchedule(in); err == nil {
			t.Errorf("막아야 하는 입력: %+v", in)
		}
	}
}

func TestAnniversariesBetween(t *testing.T) {
	started := mustDay(t, "2026-01-01")
	got := core.AnniversariesBetween(started, started, mustDay(t, "2027-01-01"))
	want := []string{"2026-01-01 1일", "2026-04-10 100일", "2026-07-19 200일", "2026-10-27 300일", "2027-01-01 1주년"}
	if len(got) != len(want) {
		t.Fatalf("got %v", got)
	}
	for i, a := range got {
		if a.Day+" "+a.Title != want[i] {
			t.Errorf("%d: got %s %s, want %s", i, a.Day, a.Title, want[i])
		}
	}

	// 범위 밖은 빼고, 같은 날이면 주년을 앞에 둔다.
	if got := core.AnniversariesBetween(started, mustDay(t, "2026-04-11"), mustDay(t, "2026-07-18")); len(got) != 0 {
		t.Errorf("범위 밖: %v", got)
	}
	leap := mustDay(t, "2024-02-29")
	if got := core.YearsAfter(leap, 1); core.FormatDay(got) != "2025-02-28" {
		t.Errorf("윤일 1주년: %s", core.FormatDay(got))
	}
	if got := core.YearsAfter(leap, 4); core.FormatDay(got) != "2028-02-29" {
		t.Errorf("윤일 4주년: %s", core.FormatDay(got))
	}
}

func TestBirthdaysBetween(t *testing.T) {
	people := []core.BirthdayOf{
		{UserID: "u1", Nickname: "하나", Birthday: mustDay(t, "1996-03-05")},
		{UserID: "u2", Nickname: "두리", Birthday: mustDay(t, "2000-02-29")},
	}
	got := core.BirthdaysBetween(people, mustDay(t, "2026-12-02"), mustDay(t, "2028-03-04"))
	want := []string{"2027-03-05 하나 생일 birthday-u1-2027", "2027-02-28 두리 생일 birthday-u2-2027", "2028-02-29 두리 생일 birthday-u2-2028"}
	if len(got) != len(want) {
		t.Fatalf("got %v", got)
	}
	for i, a := range got {
		if a.Day+" "+a.Title+" "+a.Key != want[i] {
			t.Errorf("%d: got %s %s %s, want %s", i, a.Day, a.Title, a.Key, want[i])
		}
	}
	// 태어난 해는 넣지 않는다.
	if got := core.BirthdaysBetween(people[:1], mustDay(t, "1996-01-01"), mustDay(t, "1996-12-31")); len(got) != 0 {
		t.Errorf("태어난 해: %v", got)
	}

	merged := core.MergeAnniversaries(
		[]core.Anniversary{{Day: "2027-03-05", Title: "1주년", Key: "years-1"}},
		[]core.Anniversary{{Day: "2027-02-28", Title: "두리 생일"}, {Day: "2027-03-05", Title: "하나 생일"}},
	)
	if merged[0].Title != "두리 생일" || merged[1].Title != "1주년" || merged[2].Title != "하나 생일" {
		t.Errorf("합친 순서: %v", merged)
	}
	if got := core.MergeAnniversaries(nil, nil); got == nil {
		t.Error("비어 있으면 null이 아니라 빈 배열로 보낸다")
	}
}

func TestBuildICS(t *testing.T) {
	timed, _ := cleanSchedule(scheduleInput{Title: "저녁, 그리고; 영화", StartsOn: "2026-12-24", StartTime: "19:00", Memo: "줄\n바꿈"})
	allDay, _ := cleanSchedule(scheduleInput{Title: "여행", StartsOn: "2026-12-30", EndsOn: "2027-01-01"})
	out := string(buildICS("운명의 실", []icsEvent{
		icsEventOf(timed, "a@x", time.Time{}),
		icsEventOf(allDay, "b@x", time.Time{}),
		icsAnniversary(core.Anniversary{Day: "2027-01-01", Title: "1주년", Key: "years-1"}, "c1"),
	}, time.Date(2026, 12, 1, 0, 0, 0, 0, time.UTC)))

	for _, want := range []string{
		"BEGIN:VCALENDAR\r\n",
		// 한국 19시는 UTC 10시이고, 끝나는 시각이 없으면 한 시간짜리다.
		"DTSTART:20261224T100000Z\r\nDTEND:20261224T110000Z\r\n",
		`SUMMARY:저녁\, 그리고\; 영화`,
		`DESCRIPTION:줄\n바꿈`,
		// 종일 일정의 DTEND는 마지막 날의 다음 날이다.
		"DTSTART;VALUE=DATE:20261230\r\nDTEND;VALUE=DATE:20270102\r\n",
		"UID:anniversary-years-1-c1@thread-of-destiny",
		"SUMMARY:1주년\r\n",
		"END:VCALENDAR\r\n",
	} {
		if !strings.Contains(out, want) {
			t.Errorf("빠진 줄 %q\n%s", want, out)
		}
	}
	for line := range strings.SplitSeq(out, "\r\n") {
		if len(line) > 75 {
			t.Errorf("75바이트를 넘는 줄: %q", line)
		}
	}
}

func TestFoldLineKeepsRunes(t *testing.T) {
	var buf bytes.Buffer
	long := "SUMMARY:" + strings.Repeat("한", 60)
	foldLine(&buf, long)
	unfolded := strings.ReplaceAll(buf.String(), "\r\n ", "")
	if strings.TrimSuffix(unfolded, "\r\n") != long {
		t.Errorf("접었다 펴면 같아야 한다: %q", unfolded)
	}
}

func TestScheduleReminder(t *testing.T) {
	timed, err := cleanSchedule(scheduleInput{Title: "저녁", StartsOn: "2026-12-24", StartTime: "19:00", RemindMinutes: new(30)})
	if err != nil {
		t.Fatal(err)
	}
	// 한국 19시의 30분 전(18시 반)은 UTC 9시 반이다.
	if at := timed.remindAt(); at == nil || !at.Equal(time.Date(2026, 12, 24, 9, 30, 0, 0, time.UTC)) {
		t.Errorf("시간 일정 알림 시각: %v", at)
	}
	allDay, err := cleanSchedule(scheduleInput{Title: "여행", StartsOn: "2026-12-24", RemindMinutes: new(0)})
	if err != nil {
		t.Fatal(err)
	}
	if at := allDay.remindAt(); at == nil || !at.Equal(time.Date(2026, 12, 23, 15, 0, 0, 0, time.UTC)) {
		t.Errorf("종일 일정은 그날 한국 0시: %v", at)
	}
	if none, _ := cleanSchedule(scheduleInput{Title: "a", StartsOn: "2026-12-24"}); none.remindAt() != nil {
		t.Error("알림을 고르지 않으면 보내지 않는다")
	}
	nine, err := cleanSchedule(scheduleInput{Title: "여행", StartsOn: "2026-12-24", RemindMinutes: new(-9 * 60)})
	if err != nil {
		t.Fatal(err)
	}
	if at := nine.remindAt(); at == nil || !at.Equal(time.Date(2026, 12, 24, 0, 0, 0, 0, time.UTC)) {
		t.Errorf("종일 일정 오전 9시 알림은 UTC 0시: %v", at)
	}
	dayBefore, err := cleanSchedule(scheduleInput{Title: "여행", StartsOn: "2026-12-24", RemindMinutes: new(15 * 60)})
	if err != nil {
		t.Fatal(err)
	}
	if at := dayBefore.remindAt(); at == nil || !at.Equal(time.Date(2026, 12, 23, 0, 0, 0, 0, time.UTC)) {
		t.Errorf("종일 일정 하루 전 오전 9시 알림은 전날 UTC 0시: %v", at)
	}
	for _, in := range []scheduleInput{
		{Title: "a", StartsOn: "2026-12-24", RemindMinutes: new(24*60 + 1)},
		{Title: "a", StartsOn: "2026-12-24", RemindMinutes: new(-24 * 60)},
		{Title: "a", StartsOn: "2026-12-24", StartTime: "10:00", RemindMinutes: new(15)},
		{Title: "a", StartsOn: "2026-12-24", StartTime: "10:00", RemindMinutes: new(-10)},
	} {
		if _, err := cleanSchedule(in); err == nil {
			t.Errorf("막아야 하는 알림: %+v", in)
		}
	}

	for minutes, want := range map[int]string{0: "지금 · 저녁", 10: "10분 뒤 · 저녁", 60: "1시간 뒤 · 저녁", 1440: "내일 오후 7:00 · 저녁"} {
		f := timed
		f.RemindMinutes = new(minutes)
		if got := reminderBody(f); got != want {
			t.Errorf("%d분 전: got %q, want %q", minutes, got, want)
		}
	}
	if got := reminderBody(allDay); got != "오늘 · 여행" {
		t.Errorf("종일 일정: %q", got)
	}
	if got := reminderBody(dayBefore); got != "내일 · 여행" {
		t.Errorf("하루 전에 알리는 종일 일정: %q", got)
	}
}

// 단독 \r은 캘린더 앱에서 줄바꿈으로 읽혀 속성을 끼워 넣을 수 있어서 입력에서도, ics에서도 지운다.
func TestScheduleStripsControlChars(t *testing.T) {
	f, err := cleanSchedule(scheduleInput{Title: "저녁\rDTSTART:19700101", StartsOn: "2026-12-24", Memo: "첫 줄\r\n둘째\t줄\x00\x1b"})
	if err != nil {
		t.Fatal(err)
	}
	if f.Title != "저녁DTSTART:19700101" || f.Memo != "첫 줄\n둘째\t줄" {
		t.Fatalf("제어 문자가 남았다: %q %q", f.Title, f.Memo)
	}
	if got := icsEscaper.Replace("a\rb\r\nc"); got != `ab\nc` {
		t.Fatalf("ics에 단독 \\r이 남았다: %q", got)
	}
}
