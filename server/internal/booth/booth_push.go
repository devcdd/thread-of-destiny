package booth

import (
	"context"
	"fmt"
	"log"
	"time"

	"github.com/jackc/pgx/v5"

	"thread-of-destiny/server/internal/core"
)

// sheetPush는 한 사람이 보관함에 넣은 네컷 하나다. 고쳐서 다시 완성할 때마다 바꿔 넣어서, 사람마다 모았다가 그때 남은 것만 알린다.
// 서버가 다시 켜져 모아 둔 것이 사라져도 네컷은 보관함에 있어서 그 알림만 빠진다.
type sheetPush struct {
	from core.User
	id   string
}

func (a *Service) queueSheetPush(ctx context.Context, u core.User, id string) {
	if !a.IsQuiet(ctx, u) {
		a.sheetPushes.Add(u.ID, sheetPush{from: u, id: id}, a.Now(), a.sendSheetPush)
	}
}

// sheetPushNote는 아직 보관함에 남은 네컷으로 알림을 만든다. 다 지웠거나 바꿨으면 false다. 누르면 마지막 네컷을 크게 연다.
func sheetPushNote(from core.User, ids []string) (core.PushNote, bool) {
	if len(ids) == 0 {
		return core.PushNote{}, false
	}
	title := from.Nickname + "님이 네컷을 만들었어요"
	if len(ids) > 1 {
		title = fmt.Sprintf("%s님이 네컷 %d장을 만들었어요", from.Nickname, len(ids))
	}
	return core.PushNote{Kind: core.PushBooth, Title: title, Body: "보관함에서 같이 봐요", Path: "/gifts/booth?sheet=" + ids[len(ids)-1], Thread: "booth"}, true
}

func (a *Service) sendSheetPush(pushes []sheetPush) {
	from := pushes[len(pushes)-1].from
	ids := make([]string, 0, len(pushes))
	for _, p := range pushes {
		ids = append(ids, p.id)
	}
	ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()
	rows, err := a.DB.Query(ctx, `select id::text from booth_sheets where id::text = any($1) and couple_id = $2 order by created_at, id`, ids, from.CoupleID)
	if err != nil {
		log.Printf("booth push: %v", err)
		return
	}
	left, err := pgx.CollectRows(rows, pgx.RowTo[string])
	if err != nil {
		log.Printf("booth push: %v", err)
		return
	}
	if note, ok := sheetPushNote(from, left); ok {
		a.NotifyPartner(from, note)
	}
}
