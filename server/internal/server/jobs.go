package server

import (
	"context"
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

func (a *Service) jobs() []job {
	return []job{
		{"reminders", schedule.ReminderTick, a.Schedule.SendDueReminders},
		{"anniversary alerts", schedule.AnniversaryTick, a.Schedule.SendAnniversaryAlerts},
		{"pet alerts", pet.PetAlertTick, a.Pet.SendPetAlerts},
		{"map meetings", geo.MapMeetingTick, a.Geo.SendMapMeetings},
		{"sweep live locations", geo.MapMeetingTick, a.Geo.SweepLiveLocations},
		{"찾아가기 지역 채우기", geo.TripRegionFillTick, a.Geo.FillTripRegions},
		{"공휴일 받기", schedule.HolidayRefreshTick, a.Schedule.RefreshHolidays},
		{"탈퇴 전 알림", accountPurgeTick, a.Account.WarnLeaving},
		{"purge", accountPurgeTick, a.Account.PurgeLeftAccounts},
		{"prune active days", accountPurgeTick, a.PruneActiveDays},
		{"prune refresh tokens", accountPurgeTick, a.Account.PruneRefreshTokens},
		{"draft photo expire", mediaSweepTick, a.Diary.ExpireDraftPhotos},
		{"photo sweep", mediaSweepTick, a.Media.SweepPhotos},
		{"voice sweep", mediaSweepTick, a.Media.SweepVoices},
	}
}
