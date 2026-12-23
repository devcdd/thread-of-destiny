package schedule

import (
	"context"
	"fmt"
	"log"
	"time"

	"github.com/jackc/pgx/v5"

	"thread-of-destiny/server/internal/core"
)

const (
	ReminderTick = 30 * time.Second
	// 서버가 꺼져 있던 사이에 지난 알림은 이만큼 늦은 것까지만 보낸다. 더 늦으면 뜬금없어서 보내지 않는다.
	reminderGrace = 30 * time.Minute
)

// SendDueReminders는 알릴 때가 된 일정을 찾아 일정 주인에게 알린다. 함께하는 일정은 두 사람 모두에게 알린다.
// 앱을 보고 있어도 놓치지 않게 푸시는 배너로 띄우고, 종 목록에도 남겨서 배너가 뜨지 않는 화면은 토스트로 알린다.
func (a *Service) SendDueReminders(ctx context.Context) error {
	// 보낸 것으로 먼저 표시하고 그 행만 보낸다. 서버가 여러 대여도 같은 알림이 두 번 가지 않는다.
	rows, err := a.DB.Query(ctx, `
		update schedules set reminded_at = now()
		where reminded_at is null and remind_at <= now()
		returning couple_id::text, remind_at, remind_at > now() - $1::interval, `+scheduleCols, fmt.Sprintf("%d seconds", int(reminderGrace.Seconds())))
	if err != nil {
		return err
	}
	type claimed struct {
		Schedule
		coupleID string
		remindAt time.Time
		isFresh  bool
	}
	list, err := pgx.CollectRows(rows, func(row pgx.CollectableRow) (claimed, error) {
		var (
			c claimed
			r scheduleRow
		)
		err := row.Scan(append([]any{&c.coupleID, &c.remindAt, &c.isFresh}, r.dest()...)...)
		c.Schedule = r.schedule()
		return c, err
	})
	if err != nil {
		return err
	}
	for _, c := range list {
		f := c.fields()
		if f.Repeat != nil {
			if err := a.armNextReminder(ctx, c.ID, f, c.remindAt); err != nil {
				log.Printf("reminders: %v", err)
			}
		}
		if !c.isFresh {
			continue
		}
		recipients := []string{c.AuthorID}
		if c.Together {
			if err := a.DB.QueryRow(ctx, `select array_agg(id::text) from users where couple_id::text = $1`, c.coupleID).Scan(&recipients); err != nil {
				log.Printf("reminders: %v", err)
				continue
			}
		}
		a.NotifyUsersWithInbox(ctx, recipients, core.PushNote{
			Kind:    core.PushReminder,
			Title:   "일정 알림",
			Body:    core.Clip(reminderBody(f)),
			Path:    schedulePath(core.FormatDay(remindedDay(f, c.remindAt)), c.ID),
			Thread:  "calendar",
			Present: core.PresentBanner,
		})
	}
	return nil
}

// armNextReminder는 반복하는 일정의 다음 회차 알림을 걸어 둔다. sent는 방금 보낸 것으로 표시한 알림 시각이다.
// 서버가 꺼져 있던 사이 지난 회차는 건너뛰되, 아직 reminderGrace 안인 회차는 다음 차례에 보내게 남긴다.
func (a *Service) armNextReminder(ctx context.Context, id string, f scheduleFields, sent time.Time) error {
	after := sent
	if earliest := a.Now().Add(-reminderGrace); earliest.After(after) {
		after = earliest
	}
	next := f.nextRemindAt(after)
	if next == nil {
		return nil
	}
	// 그 사이 일정을 고쳤으면 고칠 때 다시 계산한 알림 시각을 덮어쓰지 않는다.
	_, err := a.DB.Exec(ctx, `update schedules set remind_at = $2, reminded_at = null where id::text = $1 and remind_at = $3`, id, *next, sent)
	return err
}

// remindedDay는 at에 알림이 간 회차가 시작하는 날이다.
func remindedDay(f scheduleFields, at time.Time) core.Day {
	return core.DayOf(at.Add(time.Duration(*f.RemindMinutes) * time.Minute))
}

// reminderBody는 "10분 뒤 · 크리스마스 저녁"처럼 언제인지를 앞에 쓴다.
func reminderBody(f scheduleFields) string {
	if f.StartTime == nil || f.RemindMinutes == nil {
		if f.RemindMinutes != nil && *f.RemindMinutes > 0 {
			return "내일 · " + f.Title
		}
		return "오늘 · " + f.Title
	}
	when := "지금"
	switch m := *f.RemindMinutes; {
	case m >= 24*60:
		when = "내일 " + clockLabel(*f.StartTime)
	case m >= 60:
		when = fmt.Sprintf("%d시간 뒤", m/60)
	case m > 0:
		when = fmt.Sprintf("%d분 뒤", m)
	}
	return when + " · " + f.Title
}

// clockLabel은 "19:00"을 "오후 7:00"으로 쓴다.
func clockLabel(clock string) string {
	t, _ := time.Parse(timeLayout, clock)
	half := "오전"
	if t.Hour() >= 12 {
		half = "오후"
	}
	hour := t.Hour() % 12
	if hour == 0 {
		hour = 12
	}
	return fmt.Sprintf("%s %d:%02d", half, hour, t.Minute())
}
