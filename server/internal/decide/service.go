package decide

import (
	"thread-of-destiny/server/internal/chat"
	"thread-of-destiny/server/internal/core"
)

// Service는 이 패키지의 핸들러와 주기 작업이 붙는 곳이다. 여러 기능이 같이 쓰는 의존성은 core.App에서 받는다.
type Service struct {
	*core.App
	Chat *chat.Service
	// 잇달아 바꾼 답을 상대에게 알림 하나로 보내려고 질문과 사람마다 모아 둔다(push.go).
	edits core.Batcher[answerEdit]
	// 상대가 답한 질문에 더한 선택지도 같은 까닭으로 모아 둔다.
	added core.Batcher[addedOption]
	// 상대가 답하기 전에 잇달아 고친 질문도 질문마다 모아 둔다.
	questionEdits core.Batcher[questionEdit]
}
