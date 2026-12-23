package pet

import (
	"context"
	"log"
	"net/http"

	"thread-of-destiny/server/internal/core"
	"thread-of-destiny/server/internal/httpx"
)

// 상대에게 한국 날짜로 하루에 한 번까지만 보내는 소식. pet_daily_notes.kind에 적는다.
const (
	dailyAskPlay = "ask-play"
	dailyDress   = "dress"
)

// claimDaily는 userID가 오늘 kind 소식을 보낼 차례면 보낸 날을 적고 true를 돌려준다. 두 기기에서 동시에 불러도 하나만 true다.
func (a *Service) claimDaily(ctx context.Context, q core.Execer, userID, kind string) (bool, error) {
	tag, err := q.Exec(ctx, `insert into pet_daily_notes (user_id, kind, day) values ($1, $2, $3)
		on conflict (user_id, kind) do update set day = excluded.day where pet_daily_notes.day < excluded.day`,
		userID, kind, core.DayOf(a.Now()))
	return tag.RowsAffected() > 0, err
}

func (a *Service) sentToday(ctx context.Context, q core.Queryer, userID, kind string) (bool, error) {
	var sent bool
	err := q.QueryRow(ctx, `select exists (select 1 from pet_daily_notes where user_id = $1 and kind = $2 and day >= $3)`,
		userID, kind, core.DayOf(a.Now())).Scan(&sent)
	return sent, err
}

// tellDaily는 note를 상대에게 하루에 한 번까지만 보낸다. 살금살금 모드면 소식이 가지 않아서 오늘 차례를 쓰지 않는다.
// 알릴 일은 이미 저장된 뒤라, 알리지 못해도 로그만 남긴다.
func (a *Service) tellDaily(ctx context.Context, u core.User, kind string, note core.PushNote) {
	quiet, err := isQuiet(ctx, a.DB, u.ID)
	isTurn := false
	if err == nil && !quiet {
		isTurn, err = a.claimDaily(ctx, a.DB, u.ID, kind)
	}
	if err != nil {
		log.Printf("pet %s: %v", kind, err)
	}
	if isTurn {
		a.NotifyPartner(u, note)
	}
}

func isQuiet(ctx context.Context, q core.Queryer, userID string) (bool, error) {
	var quiet bool
	err := q.QueryRow(ctx, `select quiet_mode from users where id = $1`, userID).Scan(&quiet)
	return quiet, err
}

// POST /api/pet/ask — 상대에게 내 캐릭터와 놀아 달라고 부른다. 하루에 한 번이고 이미 불렀으면 409다.
// 살금살금 모드면 소식이 가지 않아서, 오늘 차례를 쓰지 않게 여기서 막는다.
func (a *Service) HandleAskPet(w http.ResponseWriter, r *http.Request) error {
	ctx := r.Context()
	u := core.CurrentUser(r)
	quiet, err := isQuiet(ctx, a.DB, u.ID)
	if err != nil {
		return err
	}
	if quiet {
		return httpx.Error(http.StatusConflict, "살금살금 모드를 끄면 부를 수 있어요")
	}
	ok, err := a.claimDaily(ctx, a.DB, u.ID, dailyAskPlay)
	if err != nil {
		return err
	}
	if !ok {
		return httpx.Error(http.StatusConflict, "오늘은 이미 불렀어요. 내일 또 부를 수 있어요")
	}
	a.NotifyPartner(u, core.PushNote{Kind: core.PushPet, Body: u.Nickname + "님이 같이 놀고 싶대요", Path: "/gifts/pet", Thread: "pet"})
	return httpx.NoContent(w)
}
