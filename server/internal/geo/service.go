package geo

import (
	"thread-of-destiny/server/internal/core"
	"thread-of-destiny/server/internal/ratelimit"
)

// Service는 이 패키지의 핸들러와 주기 작업이 붙는 곳이다. 여러 기능이 같이 쓰는 의존성은 core.App에서 받는다.
type Service struct {
	*core.App
	// 카카오 로컬 API 주소. 테스트가 가짜 API로 바꿔 끼운다.
	KakaoLocalBase string
	// 비우면 weatherAPIBase를 쓴다. 테스트가 가짜 API로 바꿔 끼운다.
	weatherAPIBase string
	weather        weatherCache
	// 연달아 꽂거나 고치거나 뽑은 깃발을 상대에게 알림 하나로 보내려고 모아 둔다(flag_push.go).
	flagPushes core.Batcher[flagPush]
	// 카카오 로컬 API 할당량을 한 사람이 다 쓰지 않게 사람마다 센다.
	SearchLimiter *ratelimit.Limiter
	// 위치를 등록해 달라는 알림이 상대에게 거듭 가지 않게 보내는 사람마다 센다.
	AskLimiter *ratelimit.Limiter
}
