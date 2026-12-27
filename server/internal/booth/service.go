package booth

import (
	"thread-of-destiny/server/internal/core"
	"thread-of-destiny/server/internal/media"
	"thread-of-destiny/server/internal/ratelimit"
)

// Service는 네컷 핸들러가 붙는 곳이다.
type Service struct {
	*core.App
	Media *media.Service
	// 보관함에 넣은 네컷은 지우기 전까지 남고 주소만 알면 누구나 받을 수 있어서, 사진을 맡겨 두는 곳으로 쓰지 못하게 사람마다 센다.
	UploadLimiter *ratelimit.Limiter
	sheetPushes   core.Batcher[sheetPush]
}
