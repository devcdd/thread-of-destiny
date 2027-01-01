package server

import (
	"context"
	"fmt"
	"log"
	"net/http"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"

	"thread-of-destiny/server/internal/account"
	"thread-of-destiny/server/internal/admin"
	"thread-of-destiny/server/internal/balance"
	"thread-of-destiny/server/internal/booth"
	"thread-of-destiny/server/internal/bucket"
	"thread-of-destiny/server/internal/chat"
	"thread-of-destiny/server/internal/core"
	"thread-of-destiny/server/internal/decide"
	"thread-of-destiny/server/internal/diary"
	"thread-of-destiny/server/internal/food"
	"thread-of-destiny/server/internal/geo"
	"thread-of-destiny/server/internal/gifts"
	"thread-of-destiny/server/internal/media"
	"thread-of-destiny/server/internal/pet"
	"thread-of-destiny/server/internal/play"
	"thread-of-destiny/server/internal/ratelimit"
	"thread-of-destiny/server/internal/schedule"
	"thread-of-destiny/server/internal/seed"
	"thread-of-destiny/server/internal/widget"
)

// newApp은 운영 설정으로 공용 의존성을 만들고 기능을 조립한다.
func newApp(cfg core.Config, db *pgxpool.Pool) *Service {
	return newServices(&core.App{
		Cfg:         cfg,
		DB:          db,
		HTTPClient:  &http.Client{Timeout: 10 * time.Second},
		Now:         time.Now,
		StartedAt:   time.Now(),
		Stopping:    make(chan struct{}),
		PhotoSlots:  make(chan struct{}, 2),
		UploadSlots: make(chan struct{}, 6),
	})
}

// newServices는 기능마다 Service를 하나씩 만들어 서로 이어 준다.
func newServices(c *core.App) *Service {
	m := &media.Service{App: c}
	ch := &chat.Service{App: c, Media: m}
	dec := &decide.Service{App: c, Chat: ch}
	g := &geo.Service{
		App:            c,
		KakaoLocalBase: "https://dapi.kakao.com",
		SearchLimiter:  ratelimit.New(30, time.Minute),
		AskLimiter:     ratelimit.New(1, 24*time.Hour),
	}
	gf := &gifts.Service{App: c, Chat: ch}
	sc := &schedule.Service{App: c, Gifts: gf, ScanLimiter: ratelimit.New(20, time.Hour)}
	f := &food.Service{App: c, Media: m}
	pl := &play.Service{
		App:                c,
		Media:              m,
		TMDBAPIBase:        "https://api.themoviedb.org",
		TMDBImageBase:      "https://image.tmdb.org",
		MovieSearchLimiter: ratelimit.New(30, time.Minute),
	}
	acc := &account.Service{
		App:                c,
		KakaoAuthBase:      "https://kauth.kakao.com",
		KakaoAPIBase:       "https://kapi.kakao.com",
		KakaoNativeLimiter: ratelimit.New(60, time.Minute),
		EmailSignInLimiter: ratelimit.New(10, 10*time.Minute),
		UnlinkLimiter:      ratelimit.New(5, time.Hour),
		Chat:               ch,
		Decide:             dec,
		Geo:                g,
		Media:              m,
	}
	p := &pet.Service{App: c, Chat: ch, MeetCallLimiter: ratelimit.New(3, 10*time.Minute), MeetFindLimiter: ratelimit.New(1, pet.MeetFindGap)}
	p.Media = m
	p.MeetPhotoLimiter = ratelimit.New(60, time.Hour)
	return &Service{
		App:      c,
		Account:  acc,
		Admin:    &admin.Service{App: c, Account: acc, Media: m},
		Balance:  &balance.Service{App: c},
		Booth:    &booth.Service{App: c, Media: m, UploadLimiter: ratelimit.New(60, time.Hour)},
		Bucket:   &bucket.Service{App: c, Food: f, Media: m},
		Chat:     ch,
		Decide:   dec,
		Diary:    &diary.Service{App: c, Media: m},
		Food:     f,
		Geo:      g,
		Gifts:    gf,
		Media:    m,
		Pet:      p,
		Play:     pl,
		Schedule: sc,
		Seed:     &seed.Service{App: c, Media: m},
		Widget:   &widget.Service{App: c, Geo: g, Pet: p, Schedule: sc},
	}
}

// prepare는 요청을 받기 전에 한 번 해 둘 일을 한다. 알림과 애플 토큰 클라이언트는 설정이 비어 있으면 nil로 둔다.
func (a *Service) prepare(ctx context.Context, resetSeed bool) error {
	if err := a.Admin.SeedPatchNotes(ctx); err != nil {
		return fmt.Errorf("seed patch notes: %w", err)
	}
	if err := a.Diary.SeedDailyQuestions(ctx); err != nil {
		return fmt.Errorf("seed daily questions: %w", err)
	}
	if err := a.Schedule.SeedSpecialDays(ctx); err != nil {
		return fmt.Errorf("seed special days: %w", err)
	}
	if err := a.Account.ReencodeStoredAvatars(ctx); err != nil {
		return fmt.Errorf("reencode avatars: %w", err)
	}
	var err error
	if a.APNS, err = core.NewAPNSClient(a.Cfg.APNSKeyID, a.Cfg.APNSTeamID, a.Cfg.APNSTopic, a.Cfg.APNSKey); err != nil {
		return err
	}
	if a.FCM, err = core.NewFCMClient(a.Cfg.FCMServiceAccount); err != nil {
		return err
	}
	if a.Account.AppleTokens, err = account.NewAppleTokenClient(a.Cfg.AppleTeamID, a.Cfg.AppleSignInKeyID, a.Cfg.AppleSignInKey); err != nil {
		return err
	}
	if a.Cfg.DevLogin {
		if err := a.Seed.Seed(ctx, resetSeed); err != nil {
			return fmt.Errorf("seed: %w", err)
		}
	}
	if resetSeed {
		log.Print("더미 데이터를 다시 넣었습니다")
	}
	return nil
}
