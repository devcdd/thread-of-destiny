package main

import (
	"context"
	"log"
	"time"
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

func (a *app) jobs() []job {
	return []job{
		{"reminders", reminderTick, a.sendDueReminders},
		{"pet alerts", petAlertTick, a.sendPetAlerts},
		{"map meetings", mapMeetingTick, a.sendMapMeetings},
		{"sweep live locations", mapMeetingTick, a.sweepLiveLocations},
		{"찾아가기 지역 채우기", tripRegionFillTick, a.fillTripRegions},
		{"공휴일 받기", holidayRefreshTick, a.refreshHolidays},
		{"purge", accountPurgeTick, a.purgeLeftAccounts},
		{"prune active days", accountPurgeTick, a.pruneActiveDays},
		{"prune refresh tokens", accountPurgeTick, a.pruneRefreshTokens},
		{"draft photo expire", mediaSweepTick, a.expireDraftPhotos},
		{"photo sweep", mediaSweepTick, a.sweepPhotos},
		{"voice sweep", mediaSweepTick, a.sweepVoices},
	}
}
