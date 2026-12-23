package play

import (
	"thread-of-destiny/server/internal/core"
	"thread-of-destiny/server/internal/media"
	"thread-of-destiny/server/internal/ratelimit"
)

// Service는 이 패키지의 핸들러가 붙는 곳이다. 여러 기능이 같이 쓰는 의존성은 core.App에서 받는다.
type Service struct {
	*core.App
	Media *media.Service
	// TMDB API와 이미지 주소. 테스트가 가짜 서버로 바꿔 끼운다.
	TMDBAPIBase   string
	TMDBImageBase string
	// 한 사람이 TMDB 할당량을 다 쓰지 않게 사람마다 센다.
	MovieSearchLimiter *ratelimit.Limiter
	// 잇달아 추가하거나 체크한 것을 사람마다 모아 알림 하나로 보낸다.
	pushes core.Batcher[core.ItemPush]
}
