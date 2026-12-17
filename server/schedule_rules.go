package main

import (
	"encoding/json"
	"errors"
	"fmt"
	"slices"
	"sort"
	"strings"
	"time"
	"unicode"
	"unicode/utf8"
)

const (
	scheduleTitleMaxRunes    = 50
	scheduleLocationMaxRunes = 100
	scheduleMemoMaxRunes     = 1000
	// 여행처럼 며칠 이어지는 일정도 한 해를 넘기지는 않는다고 본다.
	scheduleMaxDays = 366
	timeLayout      = "15:04"
	// 구독 캘린더에 미리 넣어 둘 기념일 범위
	anniversaryFeedYears = 30
)

type scheduleInput struct {
	Title    string `json:"title"`
	StartsOn string `json:"startsOn"`
	// 비우면 시작일과 같은 날로 본다.
	EndsOn string `json:"endsOn"`
	// 둘 다 비우면 종일 일정이다. 시각은 한국 시간 HH:MM이다.
	StartTime string `json:"startTime"`
	EndTime   string `json:"endTime"`
	Location  string `json:"location"`
	// 장소 검색에서 고른 곳. null이면 장소를 빼고, 아예 안 보내면 고칠 때 원래 장소를 그대로 둔다.
	Place json.RawMessage `json:"place"`
	Memo  string          `json:"memo"`
	// 두 사람이 함께하는 일정이면 true. 빼면 등록한 사람의 일정이다.
	Together bool `json:"together"`
	// 시작보다 몇 분 먼저 알릴지. null이면 알리지 않는다.
	// 종일 일정은 그날 0시를 기준으로 0에서 -1439까지 받아서, 음수면 그만큼 늦은 그날의 시각에 알린다(-540은 오전 9시).
	RemindMinutes *int `json:"remindMinutes"`
	// 반복 규칙. null이면 한 번뿐인 일정이다.
	Repeat *repeatInput `json:"repeat"`
	// 고칠 때 읽어 둔 updatedAt. 그 사이 상대가 고쳤으면 모르고 덮어쓰지 않게 막는다. 없으면 따지지 않는다.
	BaseUpdatedAt *time.Time `json:"baseUpdatedAt"`
}

type scheduleFields struct {
	Title     string
	StartsOn  day
	EndsOn    day
	StartTime *string
	EndTime   *string
	Location  string
	// PlaceSent가 false면 고칠 때 원래 장소를 그대로 두고, true인데 Place가 nil이면 장소를 뺀다.
	PlaceSent bool
	Place     *pickedPlace
	Memo      string
	Together  bool
	// 시작(종일 일정은 그날 0시)보다 몇 분 먼저 알릴지. nil이면 알리지 않고, 종일 일정은 0 이하로 그날 안의 시각을 뜻한다.
	RemindMinutes *int
	// nil이면 한 번뿐인 일정이다. 반복하면 StartsOn과 EndsOn은 첫 회차의 날짜다.
	Repeat *repeatRule
}

// 시간 일정의 알림 선택지(분). 정각, 10분 전, 30분 전, 1시간 전, 하루 전이다. 화면의 REMIND_OPTIONS와 맞춘다.
var timedRemindMinutes = []int{0, 10, 30, 60, 24 * 60}

// remindAt은 첫 회차의 알림을 보낼 시각이다. 알리지 않는 일정이면 nil이다.
func (f scheduleFields) remindAt() *time.Time {
	if f.RemindMinutes == nil {
		return nil
	}
	at := f.remindAtOn(f.StartsOn)
	return &at
}

// remindAtOn은 start에 시작하는 회차의 알림 시각이다. RemindMinutes가 있을 때만 부른다.
func (f scheduleFields) remindAtOn(start day) time.Time {
	anchor := clockOn(start, "00:00")
	if f.StartTime != nil {
		anchor = clockOn(start, *f.StartTime)
	}
	return anchor.Add(-time.Duration(*f.RemindMinutes) * time.Minute)
}

// placeArgs는 장소 네 열에 넣을 값이다. 장소가 없으면 모두 NULL이다.
func (f scheduleFields) placeArgs() []any {
	if f.Place == nil {
		return []any{nil, nil, nil, nil}
	}
	return []any{f.Place.Label, f.Place.Address, f.Place.Lat, f.Place.Lng}
}

// stripControl은 줄바꿈과 탭을 뺀 제어 문자를 지운다. 일정은 ics로도 나가서 \r 같은 문자가 줄을 끊을 수 있다.
func stripControl(s string) string {
	return strings.Map(func(r rune) rune {
		if r != '\n' && r != '\t' && unicode.IsControl(r) {
			return -1
		}
		return r
	}, s)
}

// limitRunes는 제어 문자와 앞뒤 공백을 지우고 길이를 본다. subject에는 조사까지 붙여 넘긴다(예: "장소는").
func limitRunes(s string, maxRunes int, subject string) (string, error) {
	s = strings.TrimSpace(stripControl(s))
	if utf8.RuneCountInString(s) > maxRunes {
		return "", fmt.Errorf("%s %d자까지 쓸 수 있습니다", subject, maxRunes)
	}
	return s, nil
}

func parseClock(s string) (*string, time.Duration, error) {
	s = strings.TrimSpace(s)
	if s == "" {
		return nil, 0, nil
	}
	t, err := time.Parse(timeLayout, s)
	if err != nil {
		return nil, 0, errors.New("시각은 HH:MM 꼴이어야 합니다")
	}
	formatted := t.Format(timeLayout)
	return &formatted, time.Duration(t.Hour())*time.Hour + time.Duration(t.Minute())*time.Minute, nil
}

// cleanSchedule은 일정 입력을 다듬고 날짜와 시각이 앞뒤가 맞는지 본다.
func cleanSchedule(in scheduleInput) (scheduleFields, error) {
	var f scheduleFields
	title, err := limitRunes(in.Title, scheduleTitleMaxRunes, "일정 이름은")
	if err != nil {
		return f, err
	}
	if title == "" {
		return f, errors.New("일정 이름을 적어 주세요")
	}
	f.Title = title
	f.Together = in.Together
	if f.Location, err = limitRunes(in.Location, scheduleLocationMaxRunes, "장소는"); err != nil {
		return f, err
	}
	if f.Memo, err = limitRunes(in.Memo, scheduleMemoMaxRunes, "메모는"); err != nil {
		return f, err
	}
	f.PlaceSent = len(in.Place) > 0
	if f.Place, err = cleanPickedPlace(in.Place); err != nil {
		return f, err
	}

	if f.StartsOn, err = parseDay(in.StartsOn); err != nil {
		return f, err
	}
	f.EndsOn = f.StartsOn
	if strings.TrimSpace(in.EndsOn) != "" {
		if f.EndsOn, err = parseDay(in.EndsOn); err != nil {
			return f, err
		}
	}
	switch {
	case f.EndsOn.Before(f.StartsOn):
		return f, errors.New("끝나는 날은 시작하는 날과 같거나 뒤여야 합니다")
	case f.EndsOn.Sub(f.StartsOn) >= scheduleMaxDays*24*time.Hour:
		return f, fmt.Errorf("일정은 %d일까지 이어질 수 있습니다", scheduleMaxDays)
	}

	start, startAt, err := parseClock(in.StartTime)
	if err != nil {
		return f, err
	}
	end, endAt, err := parseClock(in.EndTime)
	if err != nil {
		return f, err
	}
	switch {
	case start == nil && end != nil:
		return f, errors.New("끝나는 시각만 정할 수는 없습니다")
	case end != nil && f.EndsOn.Equal(f.StartsOn) && endAt <= startAt:
		return f, errors.New("끝나는 시각은 시작하는 시각보다 뒤여야 합니다")
	}
	f.StartTime, f.EndTime = start, end

	if in.RemindMinutes != nil {
		switch {
		case start == nil && (*in.RemindMinutes > 0 || *in.RemindMinutes <= -24*60):
			return f, errors.New("종일 일정은 그날 안의 시각에만 알릴 수 있습니다")
		case start != nil && !slices.Contains(timedRemindMinutes, *in.RemindMinutes):
			return f, errors.New("알림 시각을 다시 골라 주세요")
		}
		minutes := *in.RemindMinutes
		f.RemindMinutes = &minutes
	}
	if in.Repeat != nil {
		if f.Repeat, err = cleanRepeat(*in.Repeat, f.StartsOn, f.EndsOn); err != nil {
			return f, err
		}
	}
	return f, nil
}

type anniversary struct {
	Day   string `json:"day"`
	Title string `json:"title"`
	// ics UID에 쓴다. 날짜를 바꿔도 같은 기념일이면 같은 값이다.
	Key string `json:"key"`
}

// yearsAfter는 n년 뒤 같은 날이다. 2월 29일에 시작했으면 평년에는 2월 28일로 맞춘다.
func yearsAfter(d day, n int) day {
	t := time.Date(d.Year()+n, d.Month(), d.Day(), 0, 0, 0, 0, time.UTC)
	if t.Month() != d.Month() {
		t = time.Date(d.Year()+n, d.Month()+1, 0, 0, 0, 0, 0, time.UTC)
	}
	return t
}

type birthdayOf struct {
	UserID   string
	Nickname string
	Birthday day
}

// birthdaysBetween은 from과 to 사이(둘 다 포함)에 돌아오는 생일이다. 태어난 날 자체는 넣지 않는다.
// 2월 29일생은 평년에 2월 28일로 둔다. Key에 해를 넣어 해마다 다른 ics 일정이 되게 한다.
func birthdaysBetween(people []birthdayOf, from, to day) []anniversary {
	var list []anniversary
	for _, p := range people {
		for year := max(from.Year(), p.Birthday.Year()+1); year <= to.Year(); year++ {
			d := yearsAfter(p.Birthday, year-p.Birthday.Year())
			if d.Before(from) || d.After(to) {
				continue
			}
			list = append(list, anniversary{Day: formatDay(d), Title: p.Nickname + " 생일", Key: fmt.Sprintf("birthday-%s-%d", p.UserID, year)})
		}
	}
	return list
}

// mergeAnniversaries는 사귄 날 기념일 뒤에 생일을 붙여 날짜순으로 둔다. 같은 날이면 사귄 날 기념일이 앞이다.
func mergeAnniversaries(anniversaries, birthdays []anniversary) []anniversary {
	list := append(anniversaries, birthdays...)
	sort.SliceStable(list, func(i, j int) bool { return list[i].Day < list[j].Day })
	if list == nil {
		return []anniversary{}
	}
	return list
}

// anniversariesBetween은 from과 to 사이(둘 다 포함)의 기념일이다. 사귄 날(1일), 100일 단위, n주년을 넣는다.
// 사귄 날을 1일째로 센다.
func anniversariesBetween(startedOn, from, to day) []anniversary {
	var list []anniversary
	if !startedOn.Before(from) && !startedOn.After(to) {
		list = append(list, anniversary{Day: formatDay(startedOn), Title: "1일", Key: "days-1"})
	}
	for n := 1; ; n++ {
		d := startedOn.AddDate(0, 0, n*100-1)
		if d.After(to) {
			break
		}
		if !d.Before(from) {
			list = append(list, anniversary{Day: formatDay(d), Title: fmt.Sprintf("%d일", n*100), Key: fmt.Sprintf("days-%d", n*100)})
		}
	}
	for n := 1; ; n++ {
		d := yearsAfter(startedOn, n)
		if d.After(to) {
			break
		}
		if !d.Before(from) {
			list = append(list, anniversary{Day: formatDay(d), Title: fmt.Sprintf("%d주년", n), Key: fmt.Sprintf("years-%d", n)})
		}
	}
	// 같은 날에 겹치면 주년을 앞에 둔다.
	sort.SliceStable(list, func(i, j int) bool {
		if list[i].Day != list[j].Day {
			return list[i].Day < list[j].Day
		}
		return strings.HasPrefix(list[i].Key, "years-") && !strings.HasPrefix(list[j].Key, "years-")
	})
	return list
}
