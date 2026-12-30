package pet

import (
	"context"
	"fmt"
	"slices"
	"time"

	"github.com/jackc/pgx/v5"

	"thread-of-destiny/server/internal/core"
)

const (
	// 게이지가 이 값 밑으로 떨어지면 돌보는 사람(상대)에게 알린다.
	petAlertBelow = 20
	PetAlertTick  = time.Minute
)

// 알림 문구. %s는 캐릭터 주인의 닉네임이다. 받는 사람은 그 캐릭터를 돌보는 상대다.
var petAlertMessages = map[string]string{
	"fullness":  "%s 캐릭터가 배고파해요. 밥을 챙겨 주세요",
	"energy":    "%s 캐릭터가 잠이 부족해요. 재워 주세요",
	"happiness": "%s 캐릭터가 심심해해요. 놀아 주세요",
}

// petLowGaugesOf는 petAlertBelow 밑으로 떨어진 게이지와, 돌봐서 그 게이지가 petAlertBelow 위로 마지막으로 올라온 때를 돌려준다.
// 낮은 채로 조금 올린 돌보기는 세지 않는다. 세면 바닥난 캐릭터를 쓰다듬을 때마다 같은 알림이 다시 간다.
// petCareWindow 안에 그만큼 올린 적이 없는 게이지는 넣지 않는다. 키우기 시작하고 한 번도 올려 준 적이 없는 게이지로는 알리지 않는다.
func petLowGaugesOf(cares []petCare, now time.Time) map[string]time.Time {
	low := map[string]time.Time{}
	if len(cares) == 0 {
		return low
	}
	since := func(t time.Time) time.Duration { return petAwakeBetween(cares[0].At, t) }
	raised := map[string]time.Time{}
	var meter petMeter
	for _, c := range cares {
		at := since(c.At)
		meter.add(c, at)
		if gauge := petGaugeOf(c.Action); gauge != "" && meter.statsAt(at).gaugeOf(c.Action) >= petAlertBelow {
			raised[gauge] = c.At
		}
	}
	stats := meter.statsAt(since(now))
	values := map[string]int{"fullness": stats.Fullness, "energy": stats.Energy, "happiness": stats.Happiness}
	for gauge, at := range raised {
		if values[gauge] < petAlertBelow {
			low[gauge] = at
		}
	}
	return low
}

// petGaugeOf는 action이 올리는 게이지의 이름이다. 돌보기가 아니면 빈 문자열이다.
func petGaugeOf(action string) string {
	for gauge, actions := range petGaugeActions {
		if slices.Contains(actions, action) {
			return gauge
		}
	}
	return ""
}

// SendPetAlerts는 성별을 골라 키우기 시작한 캐릭터의 게이지를 보고, 떨어진 게이지를 상대에게 알린다.
func (a *Service) SendPetAlerts(ctx context.Context) error {
	rows, err := a.DB.Query(ctx, `select u.id::text, u.nickname, p.id::text from users u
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
	now := a.Now()
	for _, p := range pets {
		cares, err := a.PetCares(ctx, a.DB, p.ownerID)
		if err != nil {
			return err
		}
		for gauge, raised := range petLowGaugesOf(cares, now) {
			// 그 게이지가 petAlertBelow 위로 마지막으로 올라온 뒤에 아직 알리지 않았을 때만 보낸 것으로 적는다. 서버가 여러 대여도 한 번만 간다.
			tag, err := a.DB.Exec(ctx, `insert into pet_alerts (user_id, gauge, sent_at) values ($1, $2, $3)
				on conflict (user_id, gauge) do update set sent_at = excluded.sent_at where pet_alerts.sent_at < $4`,
				p.ownerID, gauge, now, raised)
			if err != nil {
				return err
			}
			if tag.RowsAffected() == 0 {
				continue
			}
			a.NotifyUsers(ctx, []string{p.caretakerID}, core.PushNote{Kind: core.PushPet, Body: fmt.Sprintf(petAlertMessages[gauge], p.nickname), Path: "/gifts/pet", Thread: "pet"})
		}
	}
	return nil
}
