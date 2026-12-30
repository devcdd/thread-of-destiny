package chat

import (
	"thread-of-destiny/server/internal/core"
	"thread-of-destiny/server/internal/media"
)

// Service는 소곤소곤 채팅의 핸들러가 붙는 곳이다. 여러 기능이 같이 쓰는 의존성은 core.App에서 받는다.
type Service struct {
	*core.App
	Media *media.Service
	// 앱 밖에서 채팅을 보고 있는 사람들. 이 기능만 쓰는 상태라 core.App에 두지 않는다.
	watching watchers
}
