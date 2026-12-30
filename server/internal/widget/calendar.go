package widget

import (
	"context"
	"sort"
	"time"

	"thread-of-destiny/server/internal/core"
	"thread-of-destiny/server/internal/schedule"
)

// 캘린더 위젯(1주, 2주, 한 달)이 그릴 것. 폰 일정은 서버에 없어서 들어가지 않는다.
type widgetCalendar struct {
	// 칸이 모자랄 때 남길 순서대로다. 앞에 있을수록 +n에 숨지 않는다. 칸 안에서 시각순으로 놓는 것은 위젯이 한다.
	Items []widgetCalendarItem `json:"items"`
	// 쉬는 날(YYYY-MM-DD)
	Holidays []string `json:"holidays"`
	// 붙인 순서대로다. 뒤에 붙인 것이 위에 보인다.
	Decos []widgetDeco `json:"decos"`
}

type widgetCalendarItem struct {
	Title    string `json:"title"`
	StartsOn string `json:"startsOn"`
	EndsOn   string `json:"endsOn"`
	// both, me, partner, anniversary
	Owner string `json:"owner"`
	// 종일 일정과 기념일은 null이다.
	StartTime *string `json:"startTime"`
}

type widgetDeco struct {
	Kind string `json:"kind"`
	// 무늬 모양. 웹이 앱에 넘긴 그림(deco-<kind>-<pattern>-…)을 찾는 이름이다.
	Pattern  string `json:"pattern"`
	Color    string `json:"color"`
	Opacity  int    `json:"opacity"`
	StartsOn string `json:"startsOn"`
	EndsOn   string `json:"endsOn"`
}

type decoLook struct {
	pattern, color string
	opacity        int
}

// 색 없이 이름만 저장된 꾸미기의 생김새. 웹 decos.ts의 OLD_TAPES, FILL_STYLES와 맞춘다.
var namedDecos = map[string]map[string]decoLook{
	"tape": {
		"pink-check":    {"check", "#c4697c", 100},
		"yellow-check":  {"check", "#e6b93e", 100},
		"blue-stripe":   {"slash", "#5b7fa6", 100},
		"green-dot":     {"dot", "#6f9a74", 100},
		"violet-stripe": {"stripe", "#8a6fb0", 100},
		"teal-grid":     {"grid", "#4f9c9c", 100},
		"apricot":       {"solid", "#e0944f", 100},
		"thread":        {"thread", "#c4463c", 100},
	},
	"fill": {
		"pink":   {"solid", "#f0899d", 14},
		"yellow": {"solid", "#f5cf4f", 17},
		"sky":    {"solid", "#7fb2e5", 14},
		"green":  {"solid", "#8fce8a", 16},
		"violet": {"solid", "#b394e0", 14},
		"grid":   {"grid", "#8a8378", 12},
		"dot":    {"dot", "#f0899d", 18},
		"hatch":  {"hatch", "#5fb3b3", 12},
	},
}

func lookOf(d schedule.Deco) (decoLook, bool) {
	if d.Color == nil {
		look, ok := namedDecos[d.Kind][d.Style]
		return look, ok
	}
	look := decoLook{d.Style, *d.Color, 100}
	if d.Opacity != nil {
		look.opacity = *d.Opacity
	}
	return look, true
}

// widgetCalendarRange는 위젯에 보일 수 있는 첫날과 끝날이다.
// 한 주의 시작은 기기마다 골라서 서버가 모른다. 일요일과 월요일 어느 쪽에서 시작해도 빈칸이 없게 넓은 쪽을 쓴다.
// 위젯은 자정에 새로 받기 전에 날짜만 바꿔 그려서, 내일이 다음 달이나 다음 주여도 빈칸이 없게 내일 볼 범위까지 넣는다.
func widgetCalendarRange(today core.Day) (from, to core.Day) {
	tomorrow := today.AddDate(0, 0, 1)
	monthStart := today.AddDate(0, 0, 1-today.Day())
	monthEnd := tomorrow.AddDate(0, 0, 1-tomorrow.Day()).AddDate(0, 1, -1)
	from, to = monthStart, monthEnd
	for _, start := range []time.Weekday{time.Sunday, time.Monday} {
		weekOf := func(d core.Day) core.Day { return d.AddDate(0, 0, -((int(d.Weekday()-start) + 7) % 7)) }
		if first := weekOf(monthStart); first.Before(from) {
			from = first
		}
		for _, last := range []core.Day{weekOf(monthEnd).AddDate(0, 0, 6), weekOf(tomorrow).AddDate(0, 0, 13)} {
			if last.After(to) {
				to = last
			}
		}
	}
	return from, to
}

func (a *Service) widgetCalendarOf(ctx context.Context, u core.User, today core.Day) (*widgetCalendar, error) {
	from, to := widgetCalendarRange(today)
	schedules, err := a.Schedule.SchedulesBetween(ctx, *u.CoupleID, from, to)
	if err != nil {
		return nil, err
	}
	anniversaries, err := a.Schedule.CoupleAnniversaries(ctx, *u.CoupleID, from, to)
	if err != nil {
		return nil, err
	}
	holidays, err := a.Schedule.HolidaysBetween(ctx, from, to)
	if err != nil {
		return nil, err
	}
	decos, err := a.Schedule.DecosBetween(ctx, u, from, to)
	if err != nil {
		return nil, err
	}
	res := &widgetCalendar{Items: calendarItems(schedules, anniversaries, u.ID), Holidays: []string{}, Decos: []widgetDeco{}}
	for _, h := range holidays {
		res.Holidays = append(res.Holidays, h.Day)
	}
	for _, d := range decos {
		if look, ok := lookOf(d); ok {
			res.Decos = append(res.Decos, widgetDeco{Kind: d.Kind, Pattern: look.pattern, Color: look.color, Opacity: look.opacity, StartsOn: d.StartsOn, EndsOn: d.EndsOn})
		}
	}
	return res, nil
}

// calendarItems는 웹 달력의 칸(spanLayout.ts의 cellRank)이 일정을 남기는 순서로 놓는다.
// 기념일, 우선순위로 올린 일정, 한 번뿐인 일정, 반복 일정 순이고 그 안에서 함께하는 일정이 앞이다.
func calendarItems(schedules []schedule.Schedule, anniversaries []core.Anniversary, me string) []widgetCalendarItem {
	items := []widgetCalendarItem{}
	for _, an := range anniversaries {
		items = append(items, widgetCalendarItem{Title: an.Title, StartsOn: an.Day, EndsOn: an.Day, Owner: "anniversary"})
	}
	rank := func(s schedule.Schedule) int {
		n := 0
		if !s.Priority {
			n += 4
		}
		if s.Repeat != nil {
			n += 2
		}
		if !s.Together {
			n++
		}
		return n
	}
	sorted := append([]schedule.Schedule(nil), schedules...)
	sort.SliceStable(sorted, func(i, j int) bool { return rank(sorted[i]) < rank(sorted[j]) })
	for _, s := range sorted {
		owner := "partner"
		if s.Together {
			owner = "both"
		} else if s.AuthorID == me {
			owner = "me"
		}
		items = append(items, widgetCalendarItem{Title: s.Title, StartsOn: s.StartsOn, EndsOn: s.EndsOn, Owner: owner, StartTime: s.StartTime})
	}
	return items
}
