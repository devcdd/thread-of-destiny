package pet

import (
	"context"
	"fmt"
	"log"
	"net/http"

	"thread-of-destiny/server/internal/core"
	"thread-of-destiny/server/internal/httpx"
)

// 상대에게 한국 날짜로 하루에 한 번까지만 보내는 소식. pet_daily_notes.kind에 적는다.
const (
	dailyAskPlay  = "ask-play"
	dailyAskRaise = "ask-raise"
	dailyDress    = "dress"
)

// askKindOf는 상대를 부를 때 보내는 소식의 종류다. 상대가 내 캐릭터를 키우기 시작하기 전이면 놀아 달라는 대신 키워 달라고 한다.
func askKindOf(isRaised bool) string {
	if isRaised {
		return dailyAskPlay
	}
	return dailyAskRaise
}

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

// isRaised는 상대가 성별을 골라서 userID의 캐릭터를 키우기 시작했는지 본다.
func isRaised(ctx context.Context, q core.Queryer, userID string) (bool, error) {
	var raised bool
	err := q.QueryRow(ctx, `select pet_gender is not null from users where id = $1`, userID).Scan(&raised)
	return raised, err
}

func isQuiet(ctx context.Context, q core.Queryer, userID string) (bool, error) {
	var quiet bool
	err := q.QueryRow(ctx, `select quiet_mode from users where id = $1`, userID).Scan(&quiet)
	return quiet, err
}

// POST /api/pet/ask — 상대에게 내 캐릭터와 놀아 달라고, 아직 키우기 전이면 키워 달라고 부른다. 하루에 한 번이고 이미 불렀으면 409다.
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
	partner, err := a.PartnerID(ctx, a.DB, u)
	if err != nil {
		return err
	}
	isMineRaised, err := isRaised(ctx, a.DB, u.ID)
	if err != nil {
		return err
	}
	isPartnerRaised, err := isRaised(ctx, a.DB, partner)
	if err != nil {
		return err
	}
	ok, err := a.claimDaily(ctx, a.DB, u.ID, askKindOf(isMineRaised))
	if err != nil {
		return err
	}
	if !ok {
		return httpx.Error(http.StatusConflict, "오늘은 이미 불렀어요. 내일 또 부를 수 있어요")
	}
	body := u.Nickname + "님이 같이 놀고 싶대요"
	switch {
	case !isMineRaised && isPartnerRaised:
		body = fmt.Sprintf("%[1]s님이 내 캐릭터를 키우고 있어요. %[1]s님 캐릭터도 키워 주세요", u.Nickname)
	case !isMineRaised:
		body = fmt.Sprintf("%[1]s님이 연인 키우기를 같이 하고 싶대요. %[1]s님 캐릭터를 키워 주세요", u.Nickname)
	}
	a.NotifyPartner(u, core.PushNote{Kind: core.PushPet, Body: body, Path: "/gifts/pet", Thread: "pet"})
	return httpx.NoContent(w)
}

// tellPetStart는 u가 상대 캐릭터를 키우기 시작한 것을 상대에게 알린다. 성별은 처음 한 번만 고를 수 있어서 하루에 한 번으로 막지 않는다.
// 상대가 아직 u의 캐릭터를 키우지 않으면 누르자마자 시작할 수 있게 키우기 화면으로 보낸다.
func (a *Service) tellPetStart(ctx context.Context, u core.User) {
	isMineRaised, err := isRaised(ctx, a.DB, u.ID)
	if err != nil {
		log.Printf("pet start: %v", err)
		return
	}
	note := core.PushNote{Kind: core.PushPet, Body: u.Nickname + "님이 내 캐릭터를 키우기 시작했어요", Path: myPetPath, Thread: "pet"}
	if !isMineRaised {
		note.Body += fmt.Sprintf(". %s님 캐릭터도 키워 주세요", u.Nickname)
		note.Path = "/gifts/pet"
	}
	a.NotifyPartner(u, note)
}
