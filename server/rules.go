package main

import (
	"errors"
	"fmt"
	"regexp"
	"slices"
	"strings"
	"time"
	_ "time/tzdata" // 서버 이미지에 시간대 정보가 없어도 Asia/Seoul을 읽게 한다.
	"unicode"
	"unicode/utf8"
)

const (
	// 끄적끄적 글과 직접 쓰기 답. 화면의 ENTRY_MAX_LENGTH와 맞춘다.
	entryMaxRunes   = 5000
	commentMaxRunes = 500
	// 글 하나에 받는 서식 범위 수. 글자마다 서식을 따로 넣어도 닿기 어려운 수로 잡는다.
	entryMaxMarks = 2000
	dayLayout     = "2006-01-02"
	// 오늘 말고도 지난 이틀(어제, 그제)은 이용권 없이 쓸 수 있다. 화면의 GRACE_DAYS와 맞춘다.
	graceDays = 2
)

// 하루는 한국 시간으로 나눈다. 다른 시간대는 요구가 생기면 다시 본다.
var kst = mustLoadLocation("Asia/Seoul")

func mustLoadLocation(name string) *time.Location {
	loc, err := time.LoadLocation(name)
	if err != nil {
		panic(err)
	}
	return loc
}

// day는 한국 시간의 날짜만 담는다. 비교와 저장을 쉽게 하려고 UTC 자정으로 맞춘 time.Time을 쓴다.
type day = time.Time

func dayOf(t time.Time) day {
	y, m, d := t.In(kst).Date()
	return time.Date(y, m, d, 0, 0, 0, 0, time.UTC)
}

func parseDay(s string) (day, error) {
	t, err := time.Parse(dayLayout, s)
	if err != nil {
		return day{}, errors.New("날짜는 YYYY-MM-DD 꼴이어야 합니다")
	}
	return t, nil
}

func formatDay(d day) string { return d.Format(dayLayout) }

// 사귄 날로 고를 수 있는 가장 먼 과거. 잘못 눌러 수백 달치 이용권이 쌓이는 것을 막는다.
const startedOnMaxYears = 50

// checkStartedOn은 초대한 사람이 고른 사귄 날이 오늘이나 그 전인지 본다.
func checkStartedOn(startedOn, today day) error {
	switch {
	case startedOn.After(today):
		return errors.New("사귄 날은 오늘이나 그 전이어야 해요")
	case startedOn.Before(today.AddDate(-startedOnMaxYears, 0, 0)):
		return fmt.Errorf("사귄 날은 %d년 안으로 골라 주세요", startedOnMaxYears)
	}
	return nil
}

// 생일로 받을 수 있는 가장 먼 과거
const birthdayMaxYears = 120

func checkBirthday(birthday, today day) error {
	switch {
	case birthday.After(today):
		return errors.New("생일은 오늘이나 그 전이어야 해요")
	case birthday.Before(today.AddDate(-birthdayMaxYears, 0, 0)):
		return fmt.Errorf("생일은 %d년 안으로 골라 주세요", birthdayMaxYears)
	}
	return nil
}

// passesGranted는 사귀기 시작한 달부터 오늘이 든 달까지 받은 이용권 수다. 쓰지 않은 이용권은 쌓인다.
func passesGranted(startedOn, today day) int {
	months := (today.Year()-startedOn.Year())*12 + int(today.Month()) - int(startedOn.Month()) + 1
	return max(months, 0)
}

// checkWritableDay는 그 날짜에 새 글을 쓸 수 있는지 본다. 유예 기간보다 지난 날짜면 이용권이 필요하다는 뜻으로 late를 돌려준다.
func checkWritableDay(target, today, startedOn day) (late bool, err error) {
	switch {
	case target.After(today):
		return false, errors.New("아직 오지 않은 날에는 쓸 수 없습니다")
	case target.Before(startedOn):
		return false, errors.New("사귀기 전 날짜에는 쓸 수 없습니다")
	}
	return target.Before(today.AddDate(0, 0, -graceDays)), nil
}

// dayChanged는 화면이 본 오늘(clientToday)과 서버의 오늘이 다른지 본다. 자정 전에 연 화면은 날짜가 바뀐 줄 모르고
// 지난 날짜로 남겨서, 사용자가 모르는 사이 지난 날짜 글이 되거나 이용권을 쓸 수 있다. 보내지 않았으면 따지지 않는다.
func dayChanged(clientToday string, today day) (bool, error) {
	if clientToday == "" {
		return false, nil
	}
	seen, err := parseDay(clientToday)
	if err != nil {
		return false, err
	}
	return !seen.Equal(today), nil
}

// canEdit은 글을 쓴 날(한국 시간) 안에서만 고칠 수 있게 한다. 이용권으로 지난 날짜에 쓴 글도 쓴 날까지만 고친다.
func canEdit(createdAt time.Time, now time.Time) bool {
	return dayOf(createdAt).Equal(dayOf(now))
}

// 글을 남기고 사진을 올리는 사이 자정이 지나도 이만큼은 사진을 더할 수 있다.
const photoGraceAfterCreate = 10 * time.Minute

// canAddPhoto는 글에 사진을 더할 수 있는지 본다. 글을 고칠 수 있는 날이거나, 날짜가 바뀌었어도 글을 만든 지 얼마 안 됐으면 된다.
func canAddPhoto(createdAt, now time.Time) bool {
	if canEdit(createdAt, now) {
		return true
	}
	since := now.Sub(createdAt)
	return since >= 0 && since <= photoGraceAfterCreate
}

func cleanBody(s string, maxRunes int) (string, error) {
	s = strings.TrimSpace(s)
	if s == "" {
		return "", errors.New("내용을 적어 주세요")
	}
	if utf8.RuneCountInString(s) > maxRunes {
		return "", fmt.Errorf("%d자까지 쓸 수 있습니다", maxRunes)
	}
	return s, nil
}

// mark는 끄적끄적 본문의 한 구간에 건 서식이다. 본문은 평문으로 두고 서식만 따로 저장해서 위젯, 푸시, 글자 수 통계는 서식을 몰라도 된다.
// Start와 End는 앞뒤 공백을 자른 본문의 글자(rune) 위치이고 End는 구간에 들지 않는다.
type mark struct {
	Type  string `json:"type"`
	Start int    `json:"start"`
	End   int    `json:"end"`
}

var markTypes = []string{"bold", "italic", "underline", "strike"}

// cleanMarks는 raw를 기준으로 받은 서식을 cleanBody가 돌려준 text 기준으로 옮기고, 같은 서식끼리 겹치거나 맞닿은 구간을 합친다.
// 본문 밖으로 나간 구간은 잘라 내고, 모르는 서식이 있으면 거절한다.
func cleanMarks(raw, text string, marks []mark) ([]mark, error) {
	if len(marks) > entryMaxMarks {
		return nil, errors.New("서식이 너무 많습니다")
	}
	lead := utf8.RuneCountInString(raw[:len(raw)-len(strings.TrimLeftFunc(raw, unicode.IsSpace))])
	length := utf8.RuneCountInString(text)
	byType := map[string][]mark{}
	for _, m := range marks {
		if !slices.Contains(markTypes, m.Type) {
			return nil, errors.New("알 수 없는 서식입니다")
		}
		m.Start, m.End = max(m.Start-lead, 0), min(m.End-lead, length)
		if m.Start < m.End {
			byType[m.Type] = append(byType[m.Type], m)
		}
	}
	out := []mark{}
	for _, kind := range markTypes {
		spans := byType[kind]
		slices.SortFunc(spans, func(a, b mark) int { return a.Start - b.Start })
		for _, m := range spans {
			if last := len(out) - 1; last >= 0 && out[last].Type == kind && m.Start <= out[last].End {
				out[last].End = max(out[last].End, m.End)
				continue
			}
			out = append(out, m)
		}
	}
	slices.SortStableFunc(out, func(a, b mark) int { return a.Start - b.Start })
	return out, nil
}

// parseMonth는 캘린더가 보여 줄 달의 첫날과 다음 달 첫날을 돌려준다.
func parseMonth(s string) (from, to day, err error) {
	t, err := time.Parse("2006-01", s)
	if err != nil {
		return day{}, day{}, errors.New("달은 YYYY-MM 꼴이어야 합니다")
	}
	return t, t.AddDate(0, 1, 0), nil
}

var hexColor = regexp.MustCompile(`^#[0-9a-f]{6}$`)

// cleanColor는 #rrggbb를 소문자로 맞춘다. 빈 문자열은 기본 색으로 돌아간다는 뜻이라 nil이다.
func cleanColor(s string) (*string, error) {
	s = strings.ToLower(strings.TrimSpace(s))
	if s == "" {
		return nil, nil
	}
	if !hexColor.MatchString(s) {
		return nil, errors.New("색은 #rrggbb 꼴이어야 합니다")
	}
	return &s, nil
}
