package server

import (
	"thread-of-destiny/server/internal/account"
	"thread-of-destiny/server/internal/admin"
	"thread-of-destiny/server/internal/balance"
	"thread-of-destiny/server/internal/booth"
	"thread-of-destiny/server/internal/bucket"
	"thread-of-destiny/server/internal/chat"
	"thread-of-destiny/server/internal/core"
	"thread-of-destiny/server/internal/decide"
	"thread-of-destiny/server/internal/diary"
	"thread-of-destiny/server/internal/food"
	"thread-of-destiny/server/internal/geo"
	"thread-of-destiny/server/internal/gifts"
	"thread-of-destiny/server/internal/media"
	"thread-of-destiny/server/internal/pet"
	"thread-of-destiny/server/internal/play"
	"thread-of-destiny/server/internal/schedule"
	"thread-of-destiny/server/internal/seed"
	"thread-of-destiny/server/internal/widget"
)

// Service는 이 패키지의 핸들러와 주기 작업이 붙는 곳이다. 여러 기능이 같이 쓰는 의존성은 core.App에서 받는다.
type Service struct {
	*core.App
	Account  *account.Service
	Admin    *admin.Service
	Balance  *balance.Service
	Booth    *booth.Service
	Bucket   *bucket.Service
	Chat     *chat.Service
	Decide   *decide.Service
	Diary    *diary.Service
	Food     *food.Service
	Play     *play.Service
	Geo      *geo.Service
	Gifts    *gifts.Service
	Media    *media.Service
	Pet      *pet.Service
	Schedule *schedule.Service
	Seed     *seed.Service
	Widget   *widget.Service
}
