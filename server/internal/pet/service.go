package pet

import (
	"context"

	"github.com/jackc/pgx/v5"

	"thread-of-destiny/server/internal/chat"
	"thread-of-destiny/server/internal/core"
	"thread-of-destiny/server/internal/media"
	"thread-of-destiny/server/internal/ratelimit"
)

// Service는 이 패키지의 핸들러와 주기 작업이 붙는 곳이다. 여러 기능이 같이 쓰는 의존성은 core.App에서 받는다.
type Service struct {
	*core.App
	Chat *chat.Service
	// 만나기에서 찍은 사진의 파일을 맡는다.
	Media *media.Service
	// 만나기로 부르는 푸시를 사람마다 막는다.
	MeetCallLimiter *ratelimit.Limiter
	// 만나기에서 잇달아 찾는 것을 사람마다 막는다.
	MeetFindLimiter *ratelimit.Limiter
	// 사진을 줄이는 일이 몰리지 않게 사람마다 막는다.
	MeetPhotoLimiter *ratelimit.Limiter
	// 찾은 것을 뽑는 난수. 테스트에서 나올 것을 정할 때 바꾸고, 비어 있으면 rand.IntN이다.
	findIntN func(n int) int
	// 그날의 할 일을 고르는 함수. 테스트에서 나올 것을 정할 때 바꾸고, 비어 있으면 petTasksOf다.
	pickTasks func(userID string, day core.Day) []petTask
	// 배지의 진행도를 적는 함수. DB 없이 도는 테스트에서 바꾸고, 비어 있으면 insertDeeds다.
	saveDeeds func(ctx context.Context, userID string, kinds []string) error
	meet      meetRoom
	minigames minigameRoom
}

// lockCouple은 두 사람의 행을 늘 같은 차례로 잠근다. 내 실타래를 쓰면서 상대 캐릭터도 고치는 요청은 내 행만 먼저 잠그면,
// 상대가 같은 때 같은 일을 할 때 서로 기다리다 한쪽이 실패한다.
func lockCouple(ctx context.Context, tx pgx.Tx, coupleID string) error {
	_, err := tx.Exec(ctx, `select 1 from users where couple_id = $1 order by id for no key update`, coupleID)
	return err
}
