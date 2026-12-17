package schedule

import (
	"thread-of-destiny/server/internal/core"
	"thread-of-destiny/server/internal/gifts"
)

// Service는 이 패키지의 핸들러와 주기 작업이 붙는 곳이다. 여러 기능이 같이 쓰는 의존성은 core.App에서 받는다.
type Service struct {
	*core.App
	// 비우면 holidayAPIBase를 쓴다. 테스트가 가짜 API로 바꿔 끼운다.
	holidayAPIBase string
	Gifts          *gifts.Service
}
