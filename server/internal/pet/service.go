package pet

import (
	"context"

	"github.com/jackc/pgx/v5"

	"thread-of-destiny/server/internal/chat"
	"thread-of-destiny/server/internal/core"
	"thread-of-destiny/server/internal/ratelimit"
)

// Service는 이 패키지의 핸들러와 주기 작업이 붙는 곳이다. 여러 기능이 같이 쓰는 의존성은 core.App에서 받는다.
type Service struct {
	*core.App
	Chat *chat.Service
	// 만나기로 부르는 푸시를 사람마다 막는다.
	MeetCallLimiter *ratelimit.Limiter
	meet            meetRoom
	minigames       minigameRoom
}

// lockCouple은 두 사람의 행을 늘 같은 차례로 잠근다. 내 실타래를 쓰면서 상대 캐릭터도 고치는 요청은 내 행만 먼저 잠그면,
// 상대가 같은 때 같은 일을 할 때 서로 기다리다 한쪽이 실패한다.
func lockCouple(ctx context.Context, tx pgx.Tx, coupleID string) error {
	_, err := tx.Exec(ctx, `select 1 from users where couple_id = $1 order by id for no key update`, coupleID)
	return err
}
