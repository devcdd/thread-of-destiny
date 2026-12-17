package main

import (
	"context"
	"fmt"
	"log"
	"net/http"
	"sync"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"
)

type app struct {
	cfg        config
	db         *pgxpool.Pool
	httpClient *http.Client
	appleKeys  appleKeySet
	now        func() time.Time
	// 테스트가 가짜 카카오 API로 바꿔 끼운다.
	kakaoAuthBase  string
	kakaoAPIBase   string
	kakaoLocalBase string
	// 비우면 holidayAPIBase를 쓴다. 테스트가 가짜 API로 바꿔 끼운다.
	holidayAPIBase string
	// 비우면 weatherAPIBase를 쓴다. 테스트가 가짜 API로 바꿔 끼운다.
	weatherAPIBase string
	weather        weatherCache
	usedAuthCodes  usedCodes
	// 사진 변환을 동시에 몇 개까지 돌릴지. 서버 메모리가 1.8GB라 작게 둔다.
	photoSlots chan struct{}
	// 사진 원본(최대 20MB)을 동시에 몇 개까지 받아 둘지. 변환을 기다리는 요청마다 원본이 메모리에 쌓여서 따로 묶는다.
	uploadSlots chan struct{}
	// nil이면 알림을 보내지 않는다.
	apns *apnsClient
	// 서버를 켠 뒤 보낸 알림 수. 어드민의 서버 상태에 보인다.
	pushStats pushStats
	// 오늘 접속을 이미 적은 사용자. 요청마다 DB에 쓰지 않게 기억해 둔다.
	activeMarks activeMarks
	// 커플마다 영역별로 바뀐 횟수. 화면이 다시 받을 영역을 고르는 데 쓴다(changes.go).
	changes changeLog
	// 연달아 꽂은 깃발을 상대에게 알림 하나로 보내려고 모아 둔다(flag_push.go).
	flagPushes flagPushes
	// 위젯에서 연달아 누른 콕 찌르기를 모아 둔다(widget.go).
	pokeBursts pokeBursts
	// 요청이 끝난 뒤에 뒤에서 도는 알림. 테스트가 스키마를 지우기 전에 기다려서, 종 목록에 쓰는 것과 부딪혀 데드락이 나지 않게 한다.
	notifying sync.WaitGroup
	startedAt time.Time
	// nil이면 애플 토큰을 받아 두지도, 철회하지도 않는다.
	appleTokens *appleTokenClient
	// 카카오 로컬 API 할당량을 한 사람이 다 쓰지 않게 사람마다 센다.
	searchLimiter *rateLimiter
	// 로그인하지 않은 요청이라 사용자로 나눌 수 없어서 전체를 함께 센다. 요청마다 카카오 API를 두 번 부른다.
	kakaoNativeLimiter *rateLimiter
	// 이메일마다 로그인 시도 수를 센다.
	emailSignInLimiter *rateLimiter
}

func newApp(cfg config, db *pgxpool.Pool) *app {
	return &app{
		cfg:                cfg,
		db:                 db,
		httpClient:         &http.Client{Timeout: 10 * time.Second},
		now:                time.Now,
		startedAt:          time.Now(),
		photoSlots:         make(chan struct{}, 2),
		uploadSlots:        make(chan struct{}, 6),
		searchLimiter:      newRateLimiter(30, time.Minute),
		kakaoNativeLimiter: newRateLimiter(60, time.Minute),
		emailSignInLimiter: newRateLimiter(10, 10*time.Minute),
		kakaoAuthBase:      "https://kauth.kakao.com",
		kakaoAPIBase:       "https://kapi.kakao.com",
		kakaoLocalBase:     "https://dapi.kakao.com",
	}
}

// prepare는 요청을 받기 전에 한 번 해 둘 일을 한다. 알림과 애플 토큰 클라이언트는 설정이 비어 있으면 nil로 둔다.
func (a *app) prepare(ctx context.Context, resetSeed bool) error {
	if err := a.seedPatchNotes(ctx); err != nil {
		return fmt.Errorf("seed patch notes: %w", err)
	}
	if err := a.seedSpecialDays(ctx); err != nil {
		return fmt.Errorf("seed special days: %w", err)
	}
	if err := a.reencodeStoredAvatars(ctx); err != nil {
		return fmt.Errorf("reencode avatars: %w", err)
	}
	var err error
	if a.apns, err = newAPNSClient(a.cfg.APNSKeyID, a.cfg.APNSTeamID, a.cfg.APNSTopic, a.cfg.APNSKey); err != nil {
		return err
	}
	if a.appleTokens, err = newAppleTokenClient(a.cfg.AppleTeamID, a.cfg.AppleSignInKeyID, a.cfg.AppleSignInKey); err != nil {
		return err
	}
	if a.cfg.DevLogin {
		if err := a.seed(ctx, resetSeed); err != nil {
			return fmt.Errorf("seed: %w", err)
		}
	}
	if resetSeed {
		log.Print("더미 데이터를 다시 넣었습니다")
	}
	return nil
}

// jobs는 서버가 켜져 있는 동안 뒤에서 도는 주기 작업이다.
func (a *app) jobs() []func(context.Context) {
	return []func(context.Context){
		a.runScheduleReminders,
		a.runPetAlerts,
		a.runMapMeetings,
		a.runTripRegionFill,
		a.runHolidayRefresh,
		a.runAccountPurge,
		a.runPhotoSweep,
	}
}
