package account

import (
	"thread-of-destiny/server/internal/chat"
	"thread-of-destiny/server/internal/core"
	"thread-of-destiny/server/internal/decide"
	"thread-of-destiny/server/internal/geo"
	"thread-of-destiny/server/internal/media"
	"thread-of-destiny/server/internal/ratelimit"
)

// Service는 이 패키지의 핸들러와 주기 작업이 붙는 곳이다. 여러 기능이 같이 쓰는 의존성은 core.App에서 받는다.
type Service struct {
	*core.App
	appleKeys appleKeySet
	// 테스트가 가짜 카카오 API로 바꿔 끼운다.
	KakaoAuthBase string
	KakaoAPIBase  string
	usedAuthCodes usedCodes
	// nil이면 애플 토큰을 받아 두지도, 철회하지도 않는다.
	AppleTokens *appleTokenClient
	// 로그인하지 않은 요청이라 사용자로 나눌 수 없어서 전체를 함께 센다. 요청마다 카카오 API를 두 번 부른다.
	KakaoNativeLimiter *ratelimit.Limiter
	// 이메일마다 로그인 시도 수를 센다.
	EmailSignInLimiter *ratelimit.Limiter
	// 신청하고 취소하기를 되풀이하면 그때마다 상대에게 알림이 가서 사람마다 센다.
	UnlinkLimiter *ratelimit.Limiter
	// 사귄 날과 생일을 바꾼 것
	dateEdits core.Batcher[dateEdit]
	Chat      *chat.Service
	Decide    *decide.Service
	Geo       *geo.Service
	Media     *media.Service
}
