package schedule

import (
	"context"
	"errors"
	"fmt"
	"log"
	"strings"
	"time"

	"github.com/jackc/pgx/v5"

	"thread-of-destiny/server/internal/core"
)

// scheduleEdit은 일정을 한 번 고친 것이다. 일정마다 모았다가 조용해지면 고치기 전과 지금을 견줘 알림 하나로 보낸다.
type scheduleEdit struct {
	from   core.User
	before Schedule
	// 살금살금 모드로 고쳤는지
	quiet bool
}

// lastEditOf는 마지막에 고친 사람이 이어서 고친 것 중 첫 번째다. 그 앞에 상대가 고친 것은 마지막 사람이 이미 보고 고친 것이라 알리지 않는다.
func lastEditOf(edits []scheduleEdit) scheduleEdit {
	first := len(edits) - 1
	for first > 0 && edits[first-1].from.ID == edits[first].from.ID {
		first--
	}
	return edits[first]
}

func (a *Service) sendScheduleEdit(edits []scheduleEdit) {
	if edits[len(edits)-1].quiet {
		return
	}
	ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()
	edit := lastEditOf(edits)
	after, err := findSchedule(ctx, a.DB, edit.before.ID, *edit.from.CoupleID)
	var partner core.User
	if err == nil {
		partner, err = a.PartnerOf(ctx, edit.from)
	}
	if errors.Is(err, pgx.ErrNoRows) {
		return
	}
	if err != nil {
		log.Printf("schedule push: %v", err)
		return
	}
	if note, ok := scheduleEditNote(edit.from, partner.Nickname, edit.before, after, core.DayOf(a.Now())); ok {
		a.NotifyPartner(edit.from, note)
	}
}

// scheduleEditNote는 상대가 알아야 할 것이 바뀌었을 때만 알림을 만든다. 고쳤다가 되돌렸거나 이미 끝난 일정이면 false다.
// 일정 알림은 함께하는 일정일 때만 상대에게도 울려서, 혼자 일정의 알림만 바꾼 것도 false다.
func scheduleEditNote(from core.User, partnerName string, before, after Schedule, today core.Day) (core.PushNote, bool) {
	old, now := before.fields(), after.fields()
	if old.endsBefore(today) && now.endsBefore(today) {
		return core.PushNote{}, false
	}
	oldWhen, nowWhen, isWhenChanged := whenChange(old, now)
	isRenamed := old.Title != now.Title
	isPlaceChanged := old.Location != now.Location
	isMemoChanged := old.Memo != now.Memo
	isTogetherChanged := old.Together != now.Together
	// 함께하는 일정은 주인을 보지 않아서, 주인만 바뀐 것은 바뀐 것으로 치지 않는다.
	isOwnerChanged := !now.Together && (isTogetherChanged || before.AuthorID != after.AuthorID)

	// 반복이 끝나는 날만 어제로 당긴 것이라, 전과 지금의 기간을 나란히 쓰면 그만뒀다는 것을 알아보기 어렵다.
	isStopped := now.isStopped(today) && !old.isStopped(today) && old.whenLabel() == now.whenLabel()

	did := []string{}
	if isStopped {
		did = append(did, "반복 일정을 그만뒀어요")
		nowWhen, isWhenChanged = now.whenLabel(), false
	} else if isWhenChanged && old.startsAt() != now.startsAt() {
		did = append(did, "일정을 옮겼어요")
	} else if isWhenChanged {
		did = append(did, "일정을 수정했어요")
	}
	if isRenamed {
		did = append(did, "일정 이름을 바꿨어요")
	}
	if isPlaceChanged {
		did = append(did, "일정 장소를 바꿨어요")
	}
	if isTogetherChanged && now.Together {
		did = append(did, "함께하는 일정으로 바꿨어요")
	} else if isOwnerChanged && after.AuthorID != from.ID {
		did = append(did, partnerName+"님의 일정으로 바꿨어요")
	} else if isTogetherChanged {
		did = append(did, "함께하는 일정에서 뺐어요")
	} else if isOwnerChanged {
		did = append(did, "자기 일정으로 바꿨어요")
	}
	if isMemoChanged {
		did = append(did, "일정 메모를 바꿨어요")
	}
	// 종일 여부를 바꾸면 화면이 알림도 같이 바꿔서, 다른 것이 바뀌었으면 알림은 따로 말하지 않는다.
	isRemindChanged := len(did) == 0 && now.Together && old.remindLabel() != now.remindLabel()
	if isRemindChanged {
		did = append(did, "일정 알림을 바꿨어요")
	}
	if len(did) == 0 {
		return core.PushNote{}, false
	}
	title := did[0]
	if len(did) > 1 {
		title = "일정을 수정했어요"
	}

	body := nowWhen + " " + now.Title
	var was []string
	if isWhenChanged {
		was = append(was, oldWhen)
	}
	if isRenamed {
		was = append(was, old.Title)
	}
	if len(was) > 0 {
		body += " (원래 " + strings.Join(was, " ") + ")"
	}
	if isPlaceChanged && now.Location == "" {
		body += ", 장소 없음"
	} else if isPlaceChanged {
		body += ", 장소 " + now.Location
	}
	if isMemoChanged && now.Memo == "" {
		body += ", 메모 없음"
	} else if isMemoChanged {
		body += ", 메모 " + now.Memo
	}
	if isRemindChanged {
		body += ", 알림 " + now.remindLabel()
	}
	return core.PushNote{
		Kind:   core.PushSchedule,
		Title:  from.Nickname + "님이 " + title,
		Body:   core.Clip(body),
		Path:   schedulePath(core.FormatDay(now.nearestStart(today)), after.ID),
		Thread: "calendar",
	}, true
}

// scheduleDeleteNote는 지운 일정이 언제 무엇이었는지 알린다. 이미 끝난 일정이면 false다.
func scheduleDeleteNote(from core.User, deleted Schedule, today core.Day) (core.PushNote, bool) {
	f := deleted.fields()
	if f.endsBefore(today) {
		return core.PushNote{}, false
	}
	title := from.Nickname + "님이 일정을 지웠어요"
	if f.Together {
		title = from.Nickname + "님이 함께하는 일정을 지웠어요"
	}
	return core.PushNote{
		Kind:   core.PushSchedule,
		Title:  title,
		Body:   core.Clip(scheduleNoteBody(f)),
		Path:   "/calendar?day=" + core.FormatDay(f.nearestStart(today)),
		Thread: "calendar",
	}, true
}

// endsBefore는 마지막 회차까지 day 전에 끝나는지다.
func (f scheduleFields) endsBefore(day core.Day) bool {
	if f.Repeat == nil {
		return f.EndsOn.Before(day)
	}
	return f.Repeat.Until != nil && f.Repeat.Until.Add(f.EndsOn.Sub(f.StartsOn)).Before(day)
}

// isStopped는 앞으로 시작할 회차가 없게 반복이 이미 끝났는지다.
func (f scheduleFields) isStopped(today core.Day) bool {
	return f.Repeat != nil && f.Repeat.Until != nil && f.Repeat.Until.Before(today)
}

// nearestStart는 today에 걸쳤거나 그 뒤에 처음 오는 회차의 시작일이다. 남은 회차가 없으면 마지막 회차의, 그것도 없거나 반복하지 않으면 첫 회차의 시작일이다.
func (f scheduleFields) nearestStart(today core.Day) core.Day {
	if f.Repeat == nil {
		return f.StartsOn
	}
	if starts := f.startsBetween(today, today.AddDate(0, 0, repeatLookaheadDays)); len(starts) > 0 {
		return starts[0]
	}
	if past := f.startsBetween(f.StartsOn, today); len(past) > 0 {
		return past[len(past)-1]
	}
	return f.StartsOn
}

func (f scheduleFields) startsAt() string {
	if f.StartTime == nil {
		return core.FormatDay(f.StartsOn)
	}
	return core.FormatDay(f.StartsOn) + " " + *f.StartTime
}

func dayLabel(d core.Day) string {
	return fmt.Sprintf("%d월 %d일", int(d.Month()), d.Day())
}

func (f scheduleFields) daysLabel() string {
	if f.EndsOn.Equal(f.StartsOn) {
		return dayLabel(f.StartsOn)
	}
	return dayLabel(f.StartsOn) + "~" + dayLabel(f.EndsOn)
}

// remindLabel은 "1시간 전"처럼 언제 알리는지 쓴다. 종일 일정은 "그날 오전 9:00"처럼 알릴 시각을 쓴다.
func (f scheduleFields) remindLabel() string {
	if f.RemindMinutes == nil {
		return "없음"
	}
	minutes := *f.RemindMinutes
	if f.StartTime == nil {
		day := "그날"
		if minutes > 0 {
			day = "하루 전"
		}
		return day + " " + clockLabel(f.remindAtOn(f.StartsOn).Format(timeLayout))
	}
	switch minutes {
	case 0:
		return "정각"
	case 60:
		return "1시간 전"
	case 24 * 60:
		return "하루 전"
	}
	return fmt.Sprintf("%d분 전", minutes)
}

// whenLabel은 "12월 24일 오후 7:00", "매주 월, 수요일 오후 7:00"처럼 언제인지 짧게 쓴다.
func (f scheduleFields) whenLabel() string {
	when := f.daysLabel()
	if f.Repeat != nil {
		when = repeatLabel(f)
	}
	if f.StartTime != nil {
		when += " " + clockLabel(*f.StartTime)
	}
	return when
}

// whenDetail은 whenLabel이 줄여 쓴 끝 시각과 반복하는 기간까지 쓴다.
func (f scheduleFields) whenDetail() string {
	when := f.whenLabel()
	if f.EndTime != nil {
		when += "~" + clockLabel(*f.EndTime)
	}
	if f.Repeat == nil {
		return when
	}
	when += ", " + f.daysLabel() + "부터"
	if until := f.Repeat.Until; until != nil {
		when += fmt.Sprintf(" %d년 %s까지", until.Year(), dayLabel(*until))
	}
	return when
}

func (f scheduleFields) whenWithYear() string {
	return fmt.Sprintf("%d년 %s", f.StartsOn.Year(), f.whenDetail())
}

// whenChange는 언제가 바뀌었는지 보고, 바뀐 것이 드러나는 가장 짧은 표기로 전과 지금을 준다.
func whenChange(before, after scheduleFields) (old, now string, isChanged bool) {
	for _, label := range []func(scheduleFields) string{scheduleFields.whenLabel, scheduleFields.whenDetail, scheduleFields.whenWithYear} {
		if old, now = label(before), label(after); old != now {
			return old, now, true
		}
	}
	return before.whenLabel(), after.whenLabel(), false
}
