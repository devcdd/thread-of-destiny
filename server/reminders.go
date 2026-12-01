package main

import (
	"context"
	"fmt"
	"log"
	"time"

	"github.com/jackc/pgx/v5"
)

const (
	reminderTick = 30 * time.Second
	// 서버가 꺼져 있던 사이에 지난 알림은 이만큼 늦은 것까지만 보낸다. 더 늦으면 뜬금없어서 보내지 않는다.
	reminderGrace = 30 * time.Minute
)

// runScheduleReminders는 알릴 때가 된 일정을 찾아 일정 주인에게 알린다. 서버가 꺼질 때까지 돈다.
func (a *app) runScheduleReminders(ctx context.Context) {
	ticker := time.NewTicker(reminderTick)
	defer ticker.Stop()
	for {
		if err := a.sendDueReminders(ctx); err != nil {
			log.Printf("reminders: %v", err)
		}
		select {
		case <-ctx.Done():
			return
		case <-ticker.C:
		}
	}
}

type dueReminder struct {
	schedule
	coupleID string
}

func (a *app) sendDueReminders(ctx context.Context) error {
	// 보낸 것으로 먼저 표시하고 그 행만 보낸다. 서버가 여러 대여도 같은 알림이 두 번 가지 않는다.
	rows, err := a.db.Query(ctx, `
		update schedules set reminded_at = now()
		where reminded_at is null and remind_at <= now()
		returning couple_id::text, remind_at > now() - $1::interval, `+scheduleCols, fmt.Sprintf("%d seconds", int(reminderGrace.Seconds())))
	if err != nil {
		return err
	}
	type claimed struct {
		dueReminder
		isFresh bool
	}
	list, err := pgx.CollectRows(rows, func(row pgx.CollectableRow) (claimed, error) {
		var (
			c          claimed
			start, end time.Time
		)
		err := row.Scan(&c.coupleID, &c.isFresh, &c.ID, &c.AuthorID, &c.Title, &start, &end, &c.StartTime, &c.EndTime,
			&c.Location, &c.Memo, &c.Together, &c.RemindMinutes, &c.CreatedAt, &c.UpdatedAt)
		c.StartsOn, c.EndsOn = formatDay(start), formatDay(end)
		return c, err
	})
	if err != nil {
		return err
	}
	for _, c := range list {
		if !c.isFresh {
			continue
		}
		recipients := []string{c.AuthorID}
		if c.Together {
			if err := a.db.QueryRow(ctx, `select array_agg(id::text) from users where couple_id::text = $1`, c.coupleID).Scan(&recipients); err != nil {
				log.Printf("reminders: %v", err)
				continue
			}
		}
		a.notifyUsers(ctx, recipients, pushNote{
			Kind:   pushReminder,
			Title:  "일정 알림",
			Body:   clip(reminderBody(c.fields())),
			Path:   "/calendar?day=" + c.StartsOn,
			Thread: "calendar",
		})
	}
	return nil
}

// reminderBody는 "10분 뒤 · 크리스마스 저녁"처럼 언제인지를 앞에 쓴다.
func reminderBody(f scheduleFields) string {
	if f.StartTime == nil || f.RemindMinutes == nil {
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
