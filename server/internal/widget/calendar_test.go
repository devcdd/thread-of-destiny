package widget

import (
	"context"
	"slices"
	"testing"

	"thread-of-destiny/server/internal/core"
)

func TestWidgetCalendarRange(t *testing.T) {
	for _, c := range []struct{ name, today, from, to string }{
		{"다섯 주짜리 달", "2026-12-15", "2026-11-29", "2027-01-03"},
		{"1일이 일요일이면 월요일 시작의 첫 주까지", "2026-11-10", "2026-10-26", "2026-12-06"},
		{"달 끝에서는 두 번째 주까지", "2026-12-29", "2026-11-29", "2027-01-10"},
		{"내일이 다음 달이면 다음 달 끝까지", "2026-12-31", "2026-11-29", "2027-02-06"},
		{"말일이 31일이고 다음 달이 짧아도", "2027-01-30", "2026-12-27", "2027-02-13"},
		{"내일이 다음 주면 그다음 주까지", "2027-02-20", "2027-01-31", "2027-03-06"},
	} {
		today, err := core.ParseDay(c.today)
		if err != nil {
			t.Fatal(err)
		}
		from, to := widgetCalendarRange(today)
		if core.FormatDay(from) != c.from || core.FormatDay(to) != c.to {
			t.Errorf("%s: %s ~ %s", c.name, core.FormatDay(from), core.FormatDay(to))
		}
	}
}

func TestWidgetCalendar(t *testing.T) {
	a := newDBApp(t)
	ctx := context.Background()
	me, partner := newTestCouple(t, a)
	exec := func(sql string, args ...any) {
		t.Helper()
		if _, err := a.DB.Exec(ctx, sql, args...); err != nil {
			t.Fatal(err)
		}
	}
	add := `insert into schedules (couple_id, author_id, title, starts_on, ends_on, together, repeat_unit) values ($1, $2, $3, $4, $4, $5, $6)`
	exec(add, *me.CoupleID, partner.ID, "필라테스", "2026-12-15", false, "day")
	exec(add, *me.CoupleID, me.ID, "치과", "2026-12-15", false, nil)
	exec(add, *me.CoupleID, partner.ID, "저녁 약속", "2026-12-15", true, nil)
	exec(add, *me.CoupleID, partner.ID, "병원", "2026-12-15", false, "day")
	exec(`update schedules set start_time = '10:30' where couple_id = $1 and title = '치과'`, *me.CoupleID)
	exec(`update schedules set priority = true where couple_id = $1 and title = '병원'`, *me.CoupleID)
	exec(`insert into holidays (day, name) values ('2026-12-25', '크리스마스')`)
	deco := `insert into calendar_decos (id, couple_id, created_by, owner_id, kind, style, starts_on, ends_on, color, opacity) values (gen_random_uuid(), $1, $2, $3, $4, $5, '2026-12-14', '2026-12-16', $6, $7)`
	exec(deco, *me.CoupleID, me.ID, me.ID, "tape", "check", "#e57aa5", nil)
	exec(deco, *me.CoupleID, partner.ID, partner.ID, "tape", "slash", "#3f78c9", nil)
	exec(deco, *me.CoupleID, partner.ID, nil, "fill", "yellow", nil, nil)

	today, _ := core.ParseDay("2026-12-15")
	got, err := a.widgetCalendarOf(ctx, me, today)
	if err != nil {
		t.Fatal(err)
	}
	var day []string
	for _, item := range got.Items {
		if item.StartsOn == "2026-12-15" {
			day = append(day, item.Owner+":"+item.Title)
		}
	}
	if want := []string{"partner:병원", "both:저녁 약속", "me:치과", "partner:필라테스"}; !slices.Equal(day, want) {
		t.Errorf("칸에 넣을 순서: %v", day)
	}
	for _, item := range got.Items {
		if item.Title == "치과" && (item.StartTime == nil || *item.StartTime != "10:30") {
			t.Errorf("목록에 적을 시각: %v", item.StartTime)
		}
	}
	if !slices.Equal(got.Holidays, []string{"2026-12-25"}) {
		t.Errorf("쉬는 날: %v", got.Holidays)
	}
	looks := map[string]widgetDeco{}
	for _, d := range got.Decos {
		looks[d.Kind+":"+d.Pattern] = d
	}
	if len(got.Decos) != 2 || looks["tape:check"].Color != "#e57aa5" || looks["fill:solid"].Opacity != 17 {
		t.Errorf("내 것과 공용만 보여야 합니다: %+v", got.Decos)
	}
}
