package server

import (
	"context"
	"errors"
	"log"
	"time"

	"thread-of-destiny/server/internal/geo"
	"thread-of-destiny/server/internal/pet"
	"thread-of-destiny/server/internal/schedule"
)

const (
	accountPurgeTick = time.Hour
	mediaSweepTick   = 24 * time.Hour
)

// job은 서버가 켜져 있는 동안 interval마다 도는 작업이다. 실패는 name을 붙여 로그에만 남기고 다음 차례에 다시 한다.
type job struct {
	name     string
	interval time.Duration
	do       func(context.Context) error
}

// run은 켜자마자 한 번 돌리고 그 뒤로 interval마다 돌린다. ctx가 끝나면 돌아온다.
func (j job) run(ctx context.Context) {
	ticker := time.NewTicker(j.interval)
	defer ticker.Stop()
	for {
		// 서버를 끄느라 끊긴 것은 실패로 적지 않는다.
		if err := j.do(ctx); err != nil && ctx.Err() == nil {
			log.Printf("%s: %v", j.name, err)
		}
		select {
		case <-ctx.Done():
			return
		case <-ticker.C:
		}
	}
}

// purgeDue는 끊을 때가 된 연결을 끊고 지울 때가 된 계정을 지운다. 한 커플이 둘 다 걸려 있으면 서로의 행을 기다리다 막혀서 차례로 한다.
func (a *Service) purgeDue(ctx context.Context) error {
	return errors.Join(a.Account.CutDueLinks(ctx), a.Account.PurgeLeftAccounts(ctx))
}

func (a *Service) jobs() []job {
	return []job{
		{"reminders", schedule.ReminderTick, a.Schedule.SendDueReminders},
		{"anniversary alerts", schedule.AnniversaryTick, a.Schedule.SendAnniversaryAlerts},
		{"pet alerts", pet.PetAlertTick, a.Pet.SendPetAlerts},
		{"sweep meets", pet.MeetSweepTick, a.Pet.SweepMeets},
		{"map meetings", geo.MapMeetingTick, a.Geo.SendMapMeetings},
		{"map arrivals", geo.MapMeetingTick, a.Geo.SendMapArrivals},
		{"sweep live locations", geo.MapMeetingTick, a.Geo.SweepLiveLocations},
		{"찾아가기 지역 채우기", geo.TripRegionFillTick, a.Geo.FillTripRegions},
		{"공휴일 받기", schedule.HolidayRefreshTick, a.Schedule.RefreshHolidays},
		{"탈퇴 전 알림", accountPurgeTick, a.Account.WarnLeaving},
		{"연결 끊기 전 알림", accountPurgeTick, a.Account.WarnUnlinking},
		{"purge", accountPurgeTick, a.purgeDue},
		{"prune active days", accountPurgeTick, a.PruneActiveDays},
		{"prune refresh tokens", accountPurgeTick, a.Account.PruneRefreshTokens},
		{"draft photo expire", mediaSweepTick, a.Diary.ExpireDraftPhotos},
		{"booth jam expire", mediaSweepTick, a.Booth.ExpireJams},
		{"photo sweep", mediaSweepTick, a.Media.SweepPhotos},
		{"voice sweep", mediaSweepTick, a.Media.SweepVoices},
	}
}
