package main

import (
	"context"
	"fmt"
	"log"
	"time"

	"github.com/jackc/pgx/v5"
)

const (
	// 게이지가 이 값 밑으로 떨어지면 돌보는 사람(상대)에게 알린다.
	petAlertBelow = 20
	petAlertTick  = time.Minute
)

// 알림 문구. %s는 캐릭터 주인의 닉네임이다. 받는 사람은 그 캐릭터를 돌보는 상대다.
var petAlertMessages = map[string]string{
	"fullness":  "%s 캐릭터가 배고파해요. 밥을 챙겨 주세요",
	"energy":    "%s 캐릭터가 잠이 부족해요. 재워 주세요",
	"happiness": "%s 캐릭터가 심심해해요. 놀아 주세요",
}

// petLowGaugesOf는 petAlertBelow 밑으로 떨어진 게이지와 그 게이지를 마지막으로 올린 때를 돌려준다.
// 최근 하루 안에 올린 적이 없는 게이지는 넣지 않는다. 막 성별을 고른 캐릭터처럼 처음부터 바닥인 게이지로는 알리지 않는다.
func petLowGaugesOf(cares []petCare, now time.Time) map[string]time.Time {
	stats := petStatsOf(cares, now)
	values := map[string]int{"fullness": stats.Fullness, "energy": stats.Energy, "happiness": stats.Happiness}
	low := map[string]time.Time{}
	for gauge, actions := range petGaugeActions {
		if values[gauge] >= petAlertBelow {
			continue
		}
		var raised time.Time
		for _, c := range cares {
			for _, action := range actions {
				if c.Action == action && c.At.After(raised) {
					raised = c.At
				}
			}
		}
		if !raised.IsZero() {
			low[gauge] = raised
		}
	}
	return low
}

// runPetAlerts는 성별을 골라 키우기 시작한 다마고치의 게이지를 보고, 떨어진 게이지를 상대에게 알린다. 서버가 꺼질 때까지 돈다.
func (a *app) runPetAlerts(ctx context.Context) {
	ticker := time.NewTicker(petAlertTick)
	defer ticker.Stop()
	for {
		if err := a.sendPetAlerts(ctx); err != nil {
			log.Printf("pet alerts: %v", err)
		}
		select {
		case <-ctx.Done():
			return
		case <-ticker.C:
		}
	}
}

func (a *app) sendPetAlerts(ctx context.Context) error {
	rows, err := a.db.Query(ctx, `select u.id::text, u.nickname, p.id::text from users u
		join users p on p.couple_id = u.couple_id and p.id <> u.id
		where u.pet_gender is not null`)
	if err != nil {
		return err
	}
	type pet struct{ ownerID, nickname, caretakerID string }
	pets, err := pgx.CollectRows(rows, func(row pgx.CollectableRow) (pet, error) {
		var p pet
		err := row.Scan(&p.ownerID, &p.nickname, &p.caretakerID)
		return p, err
	})
	if err != nil {
		return err
	}
	now := a.now()
	for _, p := range pets {
		cares, err := a.petCares(ctx, a.db, p.ownerID)
		if err != nil {
			return err
		}
		for gauge, raised := range petLowGaugesOf(cares, now) {
			// 그 게이지를 마지막으로 올린 뒤에 아직 알리지 않았을 때만 보낸 것으로 적는다. 서버가 여러 대여도 한 번만 간다.
			tag, err := a.db.Exec(ctx, `insert into pet_alerts (user_id, gauge, sent_at) values ($1, $2, $3)
				on conflict (user_id, gauge) do update set sent_at = excluded.sent_at where pet_alerts.sent_at < $4`,
				p.ownerID, gauge, now, raised)
			if err != nil {
				return err
			}
			if tag.RowsAffected() == 0 {
				continue
			}
			a.notifyUsers(ctx, []string{p.caretakerID}, pushNote{Kind: pushPet, Body: fmt.Sprintf(petAlertMessages[gauge], p.nickname), Path: "/gifts/pet", Thread: "pet"})
		}
	}
	return nil
}
