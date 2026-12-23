package core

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
	EntryMaxRunes   = 5000
	CommentMaxRunes = 500
	// 글 하나에 받는 서식 범위 수. 글자마다 서식을 따로 넣어도 닿기 어려운 수로 잡는다.
	entryMaxMarks = 2000
	dayLayout     = "2006-01-02"
	clockLayout   = "15:04"
	// 오늘 말고도 지난 이틀(어제, 그제)은 이용권 없이 쓸 수 있다. 화면의 GRACE_DAYS와 맞춘다.
	graceDays = 2
)

// 하루는 한국 시간으로 나눈다. 다른 시간대는 요구가 생기면 다시 본다.
var KST = mustLoadLocation("Asia/Seoul")

func mustLoadLocation(name string) *time.Location {
	loc, err := time.LoadLocation(name)
	if err != nil {
		panic(err)
	}
	return loc
}

// Day는 한국 시간의 날짜만 담는다. 비교와 저장을 쉽게 하려고 UTC 자정으로 맞춘 time.Time을 쓴다.
type Day = time.Time

func DayOf(t time.Time) Day {
	y, m, d := t.In(KST).Date()
	return time.Date(y, m, d, 0, 0, 0, 0, time.UTC)
}

func ParseDay(s string) (Day, error) {
	t, err := time.Parse(dayLayout, s)
	if err != nil {
		return Day{}, errors.New("날짜는 YYYY-MM-DD 꼴이어야 해요")
	}
	return t, nil
}

// ParseClock은 HH:MM을 읽어 다듬은 글자와 0시부터 지난 시간을 준다. 비어 있으면 nil이다.
func ParseClock(s string) (*string, time.Duration, error) {
	s = strings.TrimSpace(s)
	if s == "" {
		return nil, 0, nil
	}
	t, err := time.Parse(clockLayout, s)
	if err != nil {
		return nil, 0, errors.New("시각은 HH:MM 꼴로 적어 주세요")
	}
	formatted := t.Format(clockLayout)
	return &formatted, time.Duration(t.Hour())*time.Hour + time.Duration(t.Minute())*time.Minute, nil
}

func FormatDay(d Day) string { return d.Format(dayLayout) }

// 사귄 날로 고를 수 있는 가장 먼 과거. 잘못 눌러 수백 달치 이용권이 쌓이는 것을 막는다.
const startedOnMaxYears = 50

// CheckStartedOn은 초대한 사람이 고른 사귄 날이 오늘이나 그 전인지 본다.
func CheckStartedOn(startedOn, today Day) error {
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

func CheckBirthday(birthday, today Day) error {
	switch {
	case birthday.After(today):
		return errors.New("생일은 오늘이나 그 전이어야 해요")
	case birthday.Before(today.AddDate(-birthdayMaxYears, 0, 0)):
		return fmt.Errorf("생일은 %d년 안으로 골라 주세요", birthdayMaxYears)
	}
	return nil
}

// PassesGranted는 사귀기 시작한 달부터 오늘이 든 달까지 받은 이용권 수다. 쓰지 않은 이용권은 쌓인다.
func PassesGranted(startedOn, today Day) int {
	months := (today.Year()-startedOn.Year())*12 + int(today.Month()) - int(startedOn.Month()) + 1
	return max(months, 0)
}

// CheckWritableDay는 그 날짜에 새 글을 쓸 수 있는지 본다. 유예 기간보다 지난 날짜면 이용권이 필요하다는 뜻으로 late를 돌려준다.
func CheckWritableDay(target, today, startedOn Day) (late bool, err error) {
	switch {
	case target.After(today):
		return false, errors.New("아직 오지 않은 날에는 쓸 수 없어요")
	case target.Before(startedOn):
		return false, errors.New("사귀기 전 날짜에는 쓸 수 없어요")
	}
	return target.Before(today.AddDate(0, 0, -graceDays)), nil
}

// DayChanged는 화면이 본 오늘(clientToday)과 서버의 오늘이 다른지 본다. 자정 전에 연 화면은 날짜가 바뀐 줄 모르고
// 지난 날짜로 남겨서, 사용자가 모르는 사이 지난 날짜 글이 되거나 이용권을 쓸 수 있다. 보내지 않았으면 따지지 않는다.
func DayChanged(clientToday string, today Day) (bool, error) {
	if clientToday == "" {
		return false, nil
	}
	seen, err := ParseDay(clientToday)
	if err != nil {
		return false, err
	}
	return !seen.Equal(today), nil
}

// CanEdit은 글을 쓴 날(한국 시간) 안에서만 고칠 수 있게 한다. 이용권으로 지난 날짜에 쓴 글도 쓴 날까지만 고친다.
func CanEdit(createdAt time.Time, now time.Time) bool {
	return DayOf(createdAt).Equal(DayOf(now))
}

// 글을 남기고 사진을 올리는 사이 자정이 지나도 이만큼은 사진을 더할 수 있다.
const photoGraceAfterCreate = 10 * time.Minute

// CanAddPhoto는 글에 사진을 더할 수 있는지 본다. 글을 고칠 수 있는 날이거나, 날짜가 바뀌었어도 글을 만든 지 얼마 안 됐으면 된다.
func CanAddPhoto(createdAt, now time.Time) bool {
	if CanEdit(createdAt, now) {
		return true
	}
	since := now.Sub(createdAt)
	return since >= 0 && since <= photoGraceAfterCreate
}

func CleanBody(s string, maxRunes int) (string, error) {
	s = strings.TrimSpace(s)
	if s == "" {
		return "", errors.New("내용을 적어 주세요")
	}
	if utf8.RuneCountInString(s) > maxRunes {
		return "", fmt.Errorf("%d자까지 쓸 수 있어요", maxRunes)
	}
	return s, nil
}

// Mark는 끄적끄적 본문의 한 구간에 건 서식이다. 본문은 평문으로 두고 서식만 따로 저장해서 위젯, 푸시, 글자 수 통계는 서식을 몰라도 된다.
// Start와 End는 앞뒤 공백을 자른 본문의 글자(rune) 위치이고 End는 구간에 들지 않는다.
type Mark struct {
	Type  string `json:"type"`
	Start int    `json:"start"`
	End   int    `json:"end"`
}

var markTypes = []string{"bold", "italic", "underline", "strike"}

// CleanMarks는 raw를 기준으로 받은 서식을 CleanBody가 돌려준 text 기준으로 옮기고, 같은 서식끼리 겹치거나 맞닿은 구간을 합친다.
// 본문 밖으로 나간 구간은 잘라 내고, 모르는 서식이 있으면 거절한다.
func CleanMarks(raw, text string, marks []Mark) ([]Mark, error) {
	if len(marks) > entryMaxMarks {
		return nil, errors.New("서식이 너무 많아요")
	}
	lead := utf8.RuneCountInString(raw[:len(raw)-len(strings.TrimLeftFunc(raw, unicode.IsSpace))])
	length := utf8.RuneCountInString(text)
	byType := map[string][]Mark{}
	for _, m := range marks {
		if !slices.Contains(markTypes, m.Type) {
			return nil, errors.New("알 수 없는 서식이에요")
		}
		m.Start, m.End = max(m.Start-lead, 0), min(m.End-lead, length)
		if m.Start < m.End {
			byType[m.Type] = append(byType[m.Type], m)
		}
	}
	out := []Mark{}
	for _, kind := range markTypes {
		spans := byType[kind]
		slices.SortFunc(spans, func(a, b Mark) int { return a.Start - b.Start })
		for _, m := range spans {
			if last := len(out) - 1; last >= 0 && out[last].Type == kind && m.Start <= out[last].End {
				out[last].End = max(out[last].End, m.End)
				continue
			}
			out = append(out, m)
		}
	}
	slices.SortStableFunc(out, func(a, b Mark) int { return a.Start - b.Start })
	return out, nil
}

// ParseMonth는 캘린더가 보여 줄 달의 첫날과 다음 달 첫날을 돌려준다.
func ParseMonth(s string) (from, to Day, err error) {
	t, err := time.Parse("2006-01", s)
	if err != nil {
		return Day{}, Day{}, errors.New("달은 YYYY-MM 꼴이어야 해요")
	}
	return t, t.AddDate(0, 1, 0), nil
}

var HexColor = regexp.MustCompile(`^#[0-9a-f]{6}$`)

// CleanColor는 #rrggbb를 소문자로 맞춘다. 빈 문자열은 기본 색으로 돌아간다는 뜻이라 nil이다.
func CleanColor(s string) (*string, error) {
	s = strings.ToLower(strings.TrimSpace(s))
	if s == "" {
		return nil, nil
	}
	if !HexColor.MatchString(s) {
		return nil, errors.New("색은 #rrggbb 꼴이어야 해요")
	}
	return &s, nil
}

// CleanCategories는 allowed에 없는 카테고리를 막고 중복을 없앤다. 순서는 allowed를 따른다.
func CleanCategories(in, allowed []string) ([]string, error) {
	for _, c := range in {
		if !slices.Contains(allowed, c) {
			return nil, errors.New("카테고리가 올바르지 않아요")
		}
	}
	out := []string{}
	for _, c := range allowed {
		if slices.Contains(in, c) {
			out = append(out, c)
		}
	}
	return out, nil
}
