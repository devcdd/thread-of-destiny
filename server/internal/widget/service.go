package widget

import (
	"thread-of-destiny/server/internal/core"
	"thread-of-destiny/server/internal/geo"
	"thread-of-destiny/server/internal/pet"
	"thread-of-destiny/server/internal/schedule"
)

// Service는 이 패키지의 핸들러와 주기 작업이 붙는 곳이다. 여러 기능이 같이 쓰는 의존성은 core.App에서 받는다.
type Service struct {
	*core.App
	// 위젯에서 연달아 누른 콕 찌르기를 모아 둔다(widget.go).
	pokeBursts pokeBursts
	Geo        *geo.Service
	Pet        *pet.Service
	Schedule   *schedule.Service
}
