package bucket

import (
	"thread-of-destiny/server/internal/core"
	"thread-of-destiny/server/internal/food"
	"thread-of-destiny/server/internal/media"
)

// Service는 이 패키지의 핸들러와 주기 작업이 붙는 곳이다. 여러 기능이 같이 쓰는 의존성은 core.App에서 받는다.
type Service struct {
	*core.App
	Food  *food.Service
	Media *media.Service
	// 잇달아 담거나 이룬 것을 사람마다 모아 알림 하나로 보낸다.
	pushes core.Batcher[core.ItemPush]
}
