package schedule

import (
	"context"
	"fmt"
	"log"
	"time"

	"thread-of-destiny/server/internal/core"
)

const (
	AnniversaryTick = time.Minute
	// 기념일 알림을 보내는 시각(한국 시간). reminderGrace 넘게 늦으면 그날 것은 보내지 않아서, 처음 배포한 날이나 오래 꺼져 있던 날에 뜬금없이 가지 않는다.
	anniversaryClock = "09:00"
)

// 기념일 며칠 전에 알릴지. 선물이나 편지를 준비할 시간이 있게 일주일 전에도 알린다.
var anniversaryLeadDays = []int{7, 1, 0}

type anniversaryAlert struct {
	core.Anniversary
	on       core.Day
	leadDays int
	// 생일인 사람. 사귄 날 기념일이면 비어 있다.
	birthdayUserID string
}

// anniversaryAlertsOn은 today에 알릴 기념일과 생일이다. 사귄 날 자체(1일)는 준비할 것이 없어서 뺀다.
func anniversaryAlertsOn(startedOn core.Day, people []core.BirthdayOf, today core.Day) []anniversaryAlert {
	var list []anniversaryAlert
	for _, leadDays := range anniversaryLeadDays {
		on := today.AddDate(0, 0, leadDays)
		if !on.Equal(startedOn) {
			for _, item := range core.AnniversariesBetween(startedOn, on, on) {
				list = append(list, anniversaryAlert{Anniversary: item, on: on, leadDays: leadDays})
			}
		}
		for _, person := range people {
			for _, item := range core.BirthdaysBetween([]core.BirthdayOf{person}, on, on) {
				list = append(list, anniversaryAlert{Anniversary: item, on: on, leadDays: leadDays, birthdayUserID: person.UserID})
			}
		}
	}
	return list
}

// note의 문구는 끄적끄적 머리의 "오늘은 바다 생일이에요"와 맞춘다. 기념일 이름은 모두 받침으로 끝나서 "이에요"만 쓴다.
func (t anniversaryAlert) note() core.PushNote {
	title := t.Title + "까지 일주일 남았어요"
	body := fmt.Sprintf("%s %s요일", dayLabel(t.on), weekdayNames[t.on.Weekday()])
	switch t.leadDays {
	case 1:
		title = "내일은 " + t.Title + "이에요"
	case 0:
		title = "오늘은 " + t.Title + "이에요"
		body = fmt.Sprintf("피버타임이라 끄적끄적을 남기면 실타래 %d개를 받아요", core.PointsPerFeverEntry)
	}
	return core.PushNote{Kind: core.PushAnniversary, Title: title, Body: body, Path: "/calendar?day=" + t.Day, Thread: "calendar"}
}

type anniversaryCouple struct {
	id        string
	startedOn core.Day
	userIDs   []string
	birthdays []core.BirthdayOf
}

// anniversaryCouples는 기념일을 알릴 커플들이다. 한 사람이라도 탈퇴를 신청했으면 뺀다.
func (a *Service) anniversaryCouples(ctx context.Context) ([]anniversaryCouple, error) {
	rows, err := a.DB.Query(ctx, `select c.id::text, c.started_on, u.id::text, u.nickname, u.birthday
		from couples c join users u on u.couple_id = c.id
		where not exists (select 1 from users x where x.couple_id = c.id and x.deletion_requested_at is not null)
		order by c.id, u.id`)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	var list []anniversaryCouple
	for rows.Next() {
		var (
			c        anniversaryCouple
			person   core.BirthdayOf
			birthday *core.Day
		)
		if err := rows.Scan(&c.id, &c.startedOn, &person.UserID, &person.Nickname, &birthday); err != nil {
			return nil, err
		}
		if len(list) == 0 || list[len(list)-1].id != c.id {
			list = append(list, c)
		}
		last := &list[len(list)-1]
		last.userIDs = append(last.userIDs, person.UserID)
		if birthday != nil {
			person.Birthday = *birthday
			last.birthdays = append(last.birthdays, person)
		}
	}
	return list, rows.Err()
}

// SendAnniversaryAlerts는 아침마다 다가오는 기념일과 생일을 두 사람에게 알린다. 생일인 사람에게는 그 생일을 알리지 않는다.
func (a *Service) SendAnniversaryAlerts(ctx context.Context) error {
	now := a.Now()
	today := core.DayOf(now)
	if late := now.Sub(clockOn(today, anniversaryClock)); late < 0 || late > reminderGrace {
		return nil
	}
	couples, err := a.anniversaryCouples(ctx)
	if err != nil {
		return err
	}
	for _, c := range couples {
		for _, alert := range anniversaryAlertsOn(c.startedOn, c.birthdays, today) {
			// 보낸 것으로 먼저 적고 새로 적힌 것만 보낸다. 서버가 다시 뜨거나 여러 대여도 같은 알림이 두 번 가지 않는다.
			tag, err := a.DB.Exec(ctx, `insert into anniversary_alerts (couple_id, day, key, lead_days) values ($1, $2, $3, $4) on conflict do nothing`,
				c.id, alert.on, alert.Key, alert.leadDays)
			if err != nil {
				log.Printf("anniversary alerts: %v", err)
				continue
			}
			if tag.RowsAffected() == 0 {
				continue
			}
			recipients := make([]string, 0, len(c.userIDs))
			for _, id := range c.userIDs {
				if id != alert.birthdayUserID {
					recipients = append(recipients, id)
				}
			}
			a.NotifyUsersWithInbox(ctx, recipients, alert.note())
		}
	}
	return nil
}
