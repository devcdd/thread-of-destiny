package schedule

import (
	"context"
	"reflect"
	"testing"
	"time"

	"thread-of-destiny/server/internal/core"
)

func utcDay(y, m, d int) core.Day { return time.Date(y, time.Month(m), d, 0, 0, 0, 0, time.UTC) }

func TestSpecialDayInputClean(t *testing.T) {
	bad := []specialDayInput{
		{Name: "  ", Month: new(1), Day: new(1)},
		{Name: "이름"},
		{Name: "이름", Month: new(2), Day: new(30)},
		{Name: "이름", Month: new(13), Day: new(1)},
		{Name: "이름", SourceName: new(" ")},
		{Name: "스물한 글자가 넘는 아주 긴 기념일 이름이에요", Month: new(1), Day: new(1)},
	}
	for _, in := range bad {
		if err := in.clean(); err == nil {
			t.Errorf("%+v는 거절해야 한다", in)
		}
	}
	leap := specialDayInput{Name: " 윤일 ", Month: new(2), Day: new(29)}
	if err := leap.clean(); err != nil || leap.Name != "윤일" {
		t.Errorf("2월 29일은 받아야 한다: %v %q", err, leap.Name)
	}
	sourced := specialDayInput{Name: "칠석", Month: new(1), Day: new(1), SourceName: new("칠석")}
	if err := sourced.clean(); err != nil || sourced.Month != nil || sourced.Day != nil {
		t.Errorf("천문연 이름을 고르면 날짜는 버려야 한다: %v %+v", err, sourced)
	}
}

func TestSpecialDaysBetween(t *testing.T) {
	a := newDBApp(t)
	ctx := context.Background()
	a.Now = func() time.Time { return time.Date(2026, 12, 11, 12, 0, 0, 0, core.KST) }
	if err := a.SeedSpecialDays(ctx); err != nil {
		t.Fatal(err)
	}
	// 두 번 돌아도 다시 넣지 않는다.
	if err := a.SeedSpecialDays(ctx); err != nil {
		t.Fatal(err)
	}
	if _, err := a.DB.Exec(ctx, `insert into observance_dates (day, name) values ('2026-08-19', '칠석'), ('2027-08-08', '칠석'), ('2026-05-08', '어버이 날')`); err != nil {
		t.Fatal(err)
	}
	if _, err := a.DB.Exec(ctx, `insert into special_days (name, month, day, enabled) values ('꺼 둔 날', 8, 1, false), ('윤일', 2, 29, true)`); err != nil {
		t.Fatal(err)
	}

	got, err := a.specialDaysBetween(ctx, utcDay(2026, 7, 1), utcDay(2026, 8, 31))
	if err != nil {
		t.Fatal(err)
	}
	if want := []holiday{{Day: "2026-08-19", Name: "칠석"}}; !reflect.DeepEqual(got, want) {
		t.Fatalf("7~8월: got %+v, want %+v", got, want)
	}

	got, err = a.specialDaysBetween(ctx, utcDay(2027, 12, 20), utcDay(2028, 3, 1))
	if err != nil {
		t.Fatal(err)
	}
	want := []holiday{{Day: "2027-12-24", Name: "크리스마스 이브"}, {Day: "2028-02-14", Name: "발렌타인데이"}, {Day: "2028-02-29", Name: "윤일"}}
	if !reflect.DeepEqual(got, want) {
		t.Fatalf("해를 넘기는 기간: got %+v, want %+v", got, want)
	}

	list, err := a.loadSpecialDays(ctx)
	if err != nil {
		t.Fatal(err)
	}
	next := map[string]string{}
	for _, s := range list {
		if s.Next != nil {
			next[s.Name] = *s.Next
		}
	}
	if next["칠석"] != "2027-08-08" || next["윤일"] != "2028-02-29" || next["크리스마스 이브"] != "2026-12-24" {
		t.Fatalf("다음 날짜가 틀렸다: %v", next)
	}
}
