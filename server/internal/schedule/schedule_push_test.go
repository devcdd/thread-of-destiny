package schedule

import (
	"context"
	"net/http"
	"slices"
	"testing"

	"thread-of-destiny/server/internal/core"
)

func storedSchedule(t *testing.T, in scheduleInput, location string) Schedule {
	t.Helper()
	f, err := cleanSchedule(in)
	if err != nil {
		t.Fatal(err)
	}
	s := Schedule{ID: "s1", Title: f.Title, StartsOn: core.FormatDay(f.StartsOn), EndsOn: core.FormatDay(f.EndsOn), StartTime: f.StartTime, EndTime: f.EndTime,
		Location: location, Memo: f.Memo, Together: f.Together, RemindMinutes: f.RemindMinutes}
	if f.Repeat != nil {
		s.Repeat = &scheduleRepeat{Unit: f.Repeat.Unit, StartsOn: s.StartsOn, EndsOn: s.EndsOn, Until: in.Repeat.Until}
		for _, w := range f.Repeat.Weekdays {
			s.Repeat.Weekdays = append(s.Repeat.Weekdays, int(w))
		}
	}
	return s
}

func TestScheduleEditNote(t *testing.T) {
	from := core.User{Nickname: "연두"}
	today := mustDay(t, "2026-12-22")
	dinner := scheduleInput{Title: "저녁", StartsOn: "2026-12-24", StartTime: "19:00", EndTime: "21:00"}
	weekly := scheduleInput{Title: "운동", StartsOn: "2026-12-07", StartTime: "19:00", Repeat: &repeatInput{Unit: repeatWeek}}
	with := func(in scheduleInput, change func(*scheduleInput)) scheduleInput {
		change(&in)
		return in
	}
	for _, c := range []struct {
		name                        string
		before, after               scheduleInput
		beforePlace, afterPlace     string
		wantTitle, wantBody, wantOn string
	}{
		{name: "날과 시각을 옮김", before: dinner, after: with(dinner, func(in *scheduleInput) { in.StartsOn, in.StartTime, in.EndTime = "2026-12-26", "20:00", "22:00" }),
			wantTitle: "연두님이 일정을 옮겼어요", wantBody: "12월 26일 오후 8:00 저녁 (원래 12월 24일 오후 7:00)", wantOn: "2026-12-26"},
		{name: "끝 시각만 바꿈", before: dinner, after: with(dinner, func(in *scheduleInput) { in.EndTime = "22:30" }),
			wantTitle: "연두님이 일정을 수정했어요", wantBody: "12월 24일 오후 7:00~오후 10:30 저녁 (원래 12월 24일 오후 7:00~오후 9:00)", wantOn: "2026-12-24"},
		{name: "같은 날짜의 다른 해로 옮김", before: with(dinner, func(in *scheduleInput) { in.StartTime, in.EndTime = "", "" }),
			after:     with(dinner, func(in *scheduleInput) { in.StartsOn, in.StartTime, in.EndTime = "2027-12-24", "", "" }),
			wantTitle: "연두님이 일정을 옮겼어요", wantBody: "2027년 12월 24일 저녁 (원래 2026년 12월 24일)", wantOn: "2027-12-24"},
		{name: "이름만 바꿈", before: dinner, after: with(dinner, func(in *scheduleInput) { in.Title = "크리스마스 저녁" }),
			wantTitle: "연두님이 일정 이름을 바꿨어요", wantBody: "12월 24일 오후 7:00 크리스마스 저녁 (원래 저녁)", wantOn: "2026-12-24"},
		{name: "장소만 바꿈", before: dinner, after: dinner, beforePlace: "남산", afterPlace: "을지면옥",
			wantTitle: "연두님이 일정 장소를 바꿨어요", wantBody: "12월 24일 오후 7:00 저녁, 장소 을지면옥", wantOn: "2026-12-24"},
		{name: "장소를 뺌", before: dinner, after: dinner, beforePlace: "남산",
			wantTitle: "연두님이 일정 장소를 바꿨어요", wantBody: "12월 24일 오후 7:00 저녁, 장소 없음", wantOn: "2026-12-24"},
		{name: "메모만 바꿈", before: dinner, after: with(dinner, func(in *scheduleInput) { in.Memo, in.RemindMinutes = "예약 번호 12", new(30) }),
			wantTitle: "연두님이 일정 메모를 바꿨어요", wantBody: "12월 24일 오후 7:00 저녁, 메모 예약 번호 12", wantOn: "2026-12-24"},
		{name: "메모를 지움", before: with(dinner, func(in *scheduleInput) { in.Memo = "예약 번호 12" }), after: dinner,
			wantTitle: "연두님이 일정 메모를 바꿨어요", wantBody: "12월 24일 오후 7:00 저녁, 메모 없음", wantOn: "2026-12-24"},
		{name: "함께하는 일정의 알림만 바꿈", before: with(dinner, func(in *scheduleInput) { in.Together = true }), after: with(dinner, func(in *scheduleInput) { in.Together, in.RemindMinutes = true, new(30) }),
			wantTitle: "연두님이 일정 알림을 바꿨어요", wantBody: "12월 24일 오후 7:00 저녁, 알림 30분 전", wantOn: "2026-12-24"},
		{name: "함께하는 종일 일정의 알림만 바꿈", before: scheduleInput{Title: "여행", StartsOn: "2026-12-24", Together: true},
			after:     scheduleInput{Title: "여행", StartsOn: "2026-12-24", Together: true, RemindMinutes: new(-9 * 60)},
			wantTitle: "연두님이 일정 알림을 바꿨어요", wantBody: "12월 24일 여행, 알림 그날 오전 9:00", wantOn: "2026-12-24"},
		{name: "함께하는 일정으로 바꿈", before: dinner, after: with(dinner, func(in *scheduleInput) { in.Together = true }),
			wantTitle: "연두님이 함께하는 일정으로 바꿨어요", wantBody: "12월 24일 오후 7:00 저녁", wantOn: "2026-12-24"},
		{name: "여러 가지를 바꿈", before: dinner, after: with(dinner, func(in *scheduleInput) { in.Title, in.StartsOn = "송년회", "2026-12-30" }), afterPlace: "을지로",
			wantTitle: "연두님이 일정을 수정했어요", wantBody: "12월 30일 오후 7:00 송년회 (원래 12월 24일 오후 7:00 저녁), 장소 을지로", wantOn: "2026-12-30"},
		{name: "반복 요일을 바꾸면 오늘부터 가장 가까운 회차를 연다", before: weekly, after: with(weekly, func(in *scheduleInput) { in.Repeat = &repeatInput{Unit: repeatWeek, Weekdays: []int{3}} }),
			wantTitle: "연두님이 일정을 수정했어요", wantBody: "매주 월, 수요일 오후 7:00 운동 (원래 매주 월요일 오후 7:00)", wantOn: "2026-12-23"},
		{name: "반복이 끝나는 날을 정함", before: weekly, after: with(weekly, func(in *scheduleInput) { in.Repeat = &repeatInput{Unit: repeatWeek, Until: new("2027-06-30")} }),
			wantTitle: "연두님이 일정을 수정했어요", wantBody: "매주 월요일 오후 7:00, 12월 7일부터 2027년 6월 30일까지 운동 (원래 매주 월요일 오후 7:00, 12월 7일부터)", wantOn: "2026-12-28"},
		{name: "오늘부터 그만두면 마지막 회차를 연다", before: weekly, after: with(weekly, func(in *scheduleInput) { in.Repeat = &repeatInput{Unit: repeatWeek, Until: new("2026-12-21")} }),
			wantTitle: "연두님이 반복 일정을 그만뒀어요", wantBody: "매주 월요일 오후 7:00 운동", wantOn: "2026-12-21"},
	} {
		note, ok := scheduleEditNote(from, "도윤", storedSchedule(t, c.before, c.beforePlace), storedSchedule(t, c.after, c.afterPlace), today)
		if !ok || note.Kind != core.PushSchedule || note.Title != c.wantTitle || note.Body != c.wantBody || note.Path != schedulePath(c.wantOn, "s1") {
			t.Errorf("%s: %v %+v", c.name, ok, note)
		}
	}

	past := with(dinner, func(in *scheduleInput) { in.StartsOn = "2026-12-20" })
	for name, pair := range map[string][2]scheduleInput{
		"그대로":           {dinner, dinner},
		"혼자 일정의 알림만 바꿈": {dinner, with(dinner, func(in *scheduleInput) { in.RemindMinutes = new(30) })},
		"이미 끝난 일정을 고침":  {past, with(past, func(in *scheduleInput) { in.Title = "지난 저녁" })},
	} {
		if note, ok := scheduleEditNote(from, "도윤", storedSchedule(t, pair[0], ""), storedSchedule(t, pair[1], ""), today); ok {
			t.Errorf("%s: 알리지 않아야 한다: %+v", name, note)
		}
	}
	if _, ok := scheduleEditNote(from, "도윤", storedSchedule(t, past, ""), storedSchedule(t, dinner, ""), today); !ok {
		t.Error("지난 일정을 앞으로 올 날로 옮기면 알려야 한다")
	}
}

func TestScheduleDeleteNote(t *testing.T) {
	from := core.User{Nickname: "연두"}
	today := mustDay(t, "2026-12-22")
	note, ok := scheduleDeleteNote(from, storedSchedule(t, scheduleInput{Title: "저녁", StartsOn: "2026-12-24", StartTime: "19:00", Together: true}, ""), today)
	if !ok || note.Title != "연두님이 함께하는 일정을 지웠어요" || note.Body != "12월 24일 오후 7:00 저녁" || note.Path != "/calendar?day=2026-12-24" {
		t.Errorf("지운 일정이 언제 무엇이었는지 알려야 한다: %v %+v", ok, note)
	}
	ended := scheduleInput{Title: "운동", StartsOn: "2026-12-01", Repeat: &repeatInput{Unit: repeatDay, Until: new("2026-12-21")}}
	if note, ok := scheduleDeleteNote(from, storedSchedule(t, ended, ""), today); ok {
		t.Errorf("마지막 회차까지 끝난 일정은 알리지 않아야 한다: %+v", note)
	}
}

func scheduleNotes(t *testing.T, a *Service, u core.User) []string {
	t.Helper()
	a.Notifying.Wait()
	var got []string
	if err := a.DB.QueryRow(context.Background(), `select coalesce(array_agg(title || ': ' || body order by created_at), '{}') from inbox_items where user_id = $1 and kind = $2`,
		u.ID, core.PushSchedule).Scan(&got); err != nil {
		t.Fatal(err)
	}
	return got
}

func TestScheduleEditsAreNotifiedOnce(t *testing.T) {
	a := newDBApp(t)
	me, partner := newTestCouple(t, a)
	flush := func(id string) {
		t.Helper()
		if edits := a.edits.Take(id); edits != nil {
			a.sendScheduleEdit(edits)
		}
	}
	put := func(u core.User, id, body string) {
		t.Helper()
		if code, _ := scheduleRequest(t, a, u, http.MethodPut, id, body); code != http.StatusOK {
			t.Fatalf("일정 수정: %d", code)
		}
	}
	_, s := scheduleRequest(t, a, me, http.MethodPost, "", `{"title":"저녁","startsOn":"2099-12-24","startTime":"19:00"}`)
	a.Notifying.Wait()

	put(me, s.ID, `{"title":"저녁","startsOn":"2099-12-25","startTime":"19:00"}`)
	put(me, s.ID, `{"title":"저녁","startsOn":"2099-12-26","startTime":"20:00"}`)
	flush(s.ID)
	got := scheduleNotes(t, a, partner)
	if len(got) != 2 || got[1] != "테스트님이 일정을 옮겼어요: 12월 26일 오후 8:00 저녁 (원래 12월 24일 오후 7:00)" {
		t.Fatalf("연달아 고치면 처음과 마지막을 견줘 한 번만 알려야 한다: %v", got)
	}

	put(me, s.ID, `{"title":"점심","startsOn":"2099-12-26","startTime":"20:00"}`)
	put(me, s.ID, `{"title":"저녁","startsOn":"2099-12-26","startTime":"20:00"}`)
	flush(s.ID)
	if got := scheduleNotes(t, a, partner); len(got) != 2 {
		t.Fatalf("고쳤다가 되돌리면 알리지 않아야 한다: %v", got)
	}

	put(me, s.ID, `{"title":"점심","startsOn":"2099-12-26","startTime":"12:00"}`)
	put(partner, s.ID, `{"title":"점심","startsOn":"2099-12-27","startTime":"12:00"}`)
	flush(s.ID)
	if got := scheduleNotes(t, a, partner); len(got) != 2 {
		t.Fatalf("상대가 보고 이어서 고쳤으면 그 앞에 고친 것은 알리지 않아야 한다: %v", got)
	}
	if got := scheduleNotes(t, a, me); len(got) != 1 || got[0] != "테스트님이 일정을 옮겼어요: 12월 27일 오후 12:00 점심 (원래 12월 26일 오후 12:00)" {
		t.Fatalf("마지막에 고친 사람의 상대에게 알려야 한다: %v", got)
	}

	setQuiet := func(on bool) {
		t.Helper()
		if _, err := a.DB.Exec(context.Background(), `update users set quiet_mode = $2 where id = $1`, me.ID, on); err != nil {
			t.Fatal(err)
		}
	}
	setQuiet(true)
	put(me, s.ID, `{"title":"깜짝 점심","startsOn":"2099-12-27","startTime":"12:00"}`)
	setQuiet(false)
	flush(s.ID)
	if got := scheduleNotes(t, a, partner); len(got) != 2 {
		t.Fatalf("살금살금 모드로 고친 것은 모으는 사이에 모드를 꺼도 알리지 않아야 한다: %v", got)
	}
}

func TestStoppingRepeatKeepsPastOccurrences(t *testing.T) {
	a := newDBApp(t)
	ctx := context.Background()
	me, partner := newTestCouple(t, a)
	today := core.DayOf(a.Now())
	day := func(n int) string { return core.FormatDay(today.AddDate(0, 0, n)) }
	input := func(until string) string {
		return `{"title":"약","startsOn":"` + day(-3) + `","remindMinutes":-1439,"repeat":{"unit":"day","until":` + until + `}}`
	}
	_, s := scheduleRequest(t, a, me, http.MethodPost, "", input("null"))
	a.Notifying.Wait()

	// 화면의 "오늘부터 그만하기"는 반복이 끝나는 날을 어제로 고친다.
	if code, _ := scheduleRequest(t, a, me, http.MethodPut, s.ID, input(`"`+day(-1)+`"`)); code != http.StatusOK {
		t.Fatalf("그만두기: %d", code)
	}
	list, err := a.SchedulesBetween(ctx, *me.CoupleID, today.AddDate(0, 0, -10), today.AddDate(0, 0, 10))
	if err != nil {
		t.Fatal(err)
	}
	var left []string
	for _, each := range list {
		left = append(left, each.StartsOn)
	}
	if want := []string{day(-3), day(-2), day(-1)}; !slices.Equal(left, want) {
		t.Fatalf("지난 회차만 그대로 남아야 한다: %v, want %v", left, want)
	}
	var isArmed bool
	if err := a.DB.QueryRow(ctx, `select remind_at is not null from schedules where id::text = $1`, s.ID).Scan(&isArmed); err != nil || isArmed {
		t.Fatalf("남은 회차가 없으면 알림도 걸려 있지 않아야 한다: %v %v", isArmed, err)
	}
	a.sendScheduleEdit(a.edits.Take(s.ID))
	if got := scheduleNotes(t, a, partner); len(got) != 2 || got[1] != "테스트님이 반복 일정을 그만뒀어요: 매일 약" {
		t.Fatalf("그만뒀다고 알려야 한다: %v", got)
	}
}

func TestScheduleDeleteIsNotified(t *testing.T) {
	a := newDBApp(t)
	me, partner := newTestCouple(t, a)
	_, s := scheduleRequest(t, a, me, http.MethodPost, "", `{"title":"저녁","startsOn":"2099-12-24"}`)
	a.Notifying.Wait()

	if code, _ := scheduleRequest(t, a, me, http.MethodPut, s.ID, `{"title":"저녁","startsOn":"2099-12-30"}`); code != http.StatusOK {
		t.Fatalf("일정 수정: %d", code)
	}
	if code, _ := scheduleRequest(t, a, me, http.MethodDelete, s.ID, ""); code != http.StatusNoContent {
		t.Fatalf("일정 지우기: %d", code)
	}
	if got := scheduleNotes(t, a, partner); len(got) != 2 || got[1] != "테스트님이 일정을 지웠어요: 12월 24일 저녁" {
		t.Fatalf("고친 것을 알리기 전에 지우면 상대가 아는 날짜로 지운 것만 알려야 한다: %v", got)
	}
	if a.edits.Take(s.ID) != nil {
		t.Fatal("지운 일정의 수정 알림이 남아 있으면 안 된다")
	}
	if code, _ := scheduleRequest(t, a, partner, http.MethodDelete, s.ID, ""); code != http.StatusNotFound {
		t.Fatalf("이미 지운 일정은 404여야 한다: %d", code)
	}
	if code, _ := scheduleRequest(t, a, partner, http.MethodPut, s.ID, `{"title":"저녁","startsOn":"2099-12-24"}`); code != http.StatusNotFound {
		t.Fatalf("지운 일정을 고치면 404여야 한다: %d", code)
	}
}

func TestScheduleUpdateConflict(t *testing.T) {
	a := newDBApp(t)
	me, partner := newTestCouple(t, a)
	_, s := scheduleRequest(t, a, me, http.MethodPost, "", `{"title":"저녁","startsOn":"2099-12-24"}`)
	base := s.UpdatedAt.Format("2006-01-02T15:04:05.999999Z07:00")
	if code, _ := scheduleRequest(t, a, partner, http.MethodPut, s.ID, `{"title":"점심","startsOn":"2099-12-24","baseUpdatedAt":"`+base+`"}`); code != http.StatusOK {
		t.Fatalf("읽은 뒤 그대로인 일정은 고칠 수 있어야 한다: %d", code)
	}
	if code, _ := scheduleRequest(t, a, me, http.MethodPut, s.ID, `{"title":"아침","startsOn":"2099-12-24","baseUpdatedAt":"`+base+`"}`); code != http.StatusConflict {
		t.Fatalf("그 사이 상대가 고친 일정은 409여야 한다: %d", code)
	}
}
