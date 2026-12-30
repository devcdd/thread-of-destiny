package schedule

import (
	"thread-of-destiny/server/internal/core"
	"thread-of-destiny/server/internal/gifts"
	"thread-of-destiny/server/internal/ratelimit"
)

// Service는 이 패키지의 핸들러와 주기 작업이 붙는 곳이다. 여러 기능이 같이 쓰는 의존성은 core.App에서 받는다.
type Service struct {
	*core.App
	// 비우면 holidayAPIBase를 쓴다. 테스트가 가짜 API로 바꿔 끼운다.
	holidayAPIBase string
	Gifts          *gifts.Service
	// 비우면 openAIBase를 쓴다. 테스트가 가짜 API로 바꿔 끼운다.
	OpenAIBase string
	// 사진 한 장을 읽을 때마다 OpenAI 요금이 들어서 사람마다 센다.
	ScanLimiter *ratelimit.Limiter
	// 연달아 고친 일정을 상대에게 알림 하나로 보내려고 일정마다 모아 둔다(schedule_push.go).
	edits core.Batcher[scheduleEdit]
}
