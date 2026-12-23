package schedule

import (
	"errors"
	"fmt"
	"slices"
	"strings"
	"time"
	"unicode"
	"unicode/utf8"

	"thread-of-destiny/server/internal/core"
)

const (
	scheduleTitleMaxRunes = 50
	scheduleMemoMaxRunes  = 1000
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
	// 장소 칸에 적은 순서대로다. 빈 목록이면 장소를 모두 빼고, 아예 안 보내면 고칠 때 원래 장소를 그대로 둔다.
	Places *[]schedulePlaceInput `json:"places"`
	Memo   string                `json:"memo"`
	// 두 사람이 함께하는 일정이면 true. 빼면 OwnerID의 일정이다.
	Together bool `json:"together"`
	// 누구의 일정인지. 빼면 등록할 때는 등록하는 사람, 고칠 때는 원래 주인이다. 함께하는 일정이면 보지 않는다.
	OwnerID *string `json:"ownerId"`
	// 시작보다 몇 분 먼저 알릴지. null이면 알리지 않는다.
	// 종일 일정은 그날 0시를 기준으로 1440에서 -1439까지 받는다. 음수면 그만큼 늦은 그날의 시각이고(-540은 오전 9시), 양수면 하루 전의 시각이다(900은 하루 전 오전 9시).
	RemindMinutes *int `json:"remindMinutes"`
	// 반복 규칙. null이면 한 번뿐인 일정이다.
	Repeat *repeatInput `json:"repeat"`
	// 이을 놀도감 작품. 빈 글자면 이은 것을 풀고, 예전 화면처럼 안 보내면 고칠 때 이은 것을 그대로 둔다.
	PlayID *string `json:"playId"`
	// 고칠 때 읽어 둔 updatedAt. 그 사이 상대가 고쳤으면 모르고 덮어쓰지 않게 막는다. 없으면 따지지 않는다.
	BaseUpdatedAt *time.Time `json:"baseUpdatedAt"`
}

type scheduleFields struct {
	Title     string
	StartsOn  core.Day
	EndsOn    core.Day
	StartTime *string
	EndTime   *string
	// ics로 내보낼 때만 쓴다. 저장할 때는 Places에서 만든다.
	Location string
	// PlacesSent가 false면 고칠 때 원래 장소를 그대로 둔다.
	PlacesSent bool
	Places     []SchedulePlace
	Memo       string
	Together   bool
	// 새로 고른 주인. nil이면 고르지 않은 것이다.
	OwnerID *string
	// 시작(종일 일정은 그날 0시)보다 몇 분 먼저 알릴지. nil이면 알리지 않고, 종일 일정은 0 이하면 그날 안의 시각을 뜻한다.
	RemindMinutes *int
	// nil이면 한 번뿐인 일정이다. 반복하면 StartsOn과 EndsOn은 첫 회차의 날짜다.
	Repeat *repeatRule
	// nil이면 고칠 때 이어 둔 놀도감 작품을 그대로 두고, 빈 글자면 푼다.
	PlayID *string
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
func (f scheduleFields) remindAtOn(start core.Day) time.Time {
	anchor := clockOn(start, "00:00")
	if f.StartTime != nil {
		anchor = clockOn(start, *f.StartTime)
	}
	return anchor.Add(-time.Duration(*f.RemindMinutes) * time.Minute)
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
		return "", fmt.Errorf("%s %d자까지 쓸 수 있어요", subject, maxRunes)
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
		return nil, 0, errors.New("시각은 HH:MM 꼴로 적어 주세요")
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
	f.PlayID = in.PlayID
	if !in.Together {
		f.OwnerID = in.OwnerID
	}
	if f.Memo, err = limitRunes(in.Memo, scheduleMemoMaxRunes, "메모는"); err != nil {
		return f, err
	}
	if in.Places != nil {
		f.PlacesSent = true
		if f.Places, err = cleanSchedulePlaces(*in.Places); err != nil {
			return f, err
		}
	}

	if f.StartsOn, err = core.ParseDay(in.StartsOn); err != nil {
		return f, err
	}
	f.EndsOn = f.StartsOn
	if strings.TrimSpace(in.EndsOn) != "" {
		if f.EndsOn, err = core.ParseDay(in.EndsOn); err != nil {
			return f, err
		}
	}
	switch {
	case f.EndsOn.Before(f.StartsOn):
		return f, errors.New("끝나는 날은 시작하는 날과 같거나 뒤여야 해요")
	case f.EndsOn.Sub(f.StartsOn) >= scheduleMaxDays*24*time.Hour:
		return f, fmt.Errorf("일정은 %d일까지 이어질 수 있어요", scheduleMaxDays)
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
		return f, errors.New("끝나는 시각만 정할 수는 없어요")
	case end != nil && f.EndsOn.Equal(f.StartsOn) && endAt <= startAt:
		return f, errors.New("끝나는 시각은 시작하는 시각보다 뒤여야 해요")
	}
	f.StartTime, f.EndTime = start, end

	if in.RemindMinutes != nil {
		switch {
		case start == nil && (*in.RemindMinutes > 24*60 || *in.RemindMinutes <= -24*60):
			return f, errors.New("종일 일정은 그날이나 하루 전에만 알릴 수 있어요")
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
