package geo

import (
	"context"
	"fmt"
	"log"
	"time"

	"thread-of-destiny/server/internal/core"
)

// flagPush는 꽂은 사람과 그 깃발이다. 사람마다 모았다가 알림 하나로 보낸다.
// 서버가 다시 켜져 모아 둔 것이 사라져도 깃발은 지도에 남아서 그 알림만 빠진다.
type flagPush struct {
	from core.User
	id   string
}

// flagPushNote는 아직 뽑지 않은 깃발 이름들로 알림을 만든다. 다 뽑았으면 false다.
// 누르면 지도가 마지막으로 꽂은 깃발로 간다.
func flagPushNote(from core.User, names []string, lastID string) (core.PushNote, bool) {
	if len(names) == 0 {
		return core.PushNote{}, false
	}
	body := names[len(names)-1]
	if len(names) > 1 {
		body = fmt.Sprintf("%s 외 %d곳", body, len(names)-1)
	}
	return core.PushNote{Kind: core.PushFlag, Title: from.Nickname + "님이 지도에 깃발을 꽂았어요", Body: core.Clip(body), Path: "/settings/map?flag=" + lastID, Thread: "flag"}, true
}

// sendFlagPush는 모아 둔 깃발 중 아직 지도에 있는 것을 꽂은 순서대로 찾아 상대에게 알린다.
func (a *Service) sendFlagPush(flags []flagPush) {
	from := flags[len(flags)-1].from
	ids := make([]string, len(flags))
	for i, flag := range flags {
		ids[i] = flag.id
	}
	ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()
	rows, err := a.DB.Query(ctx, `select id::text, name from map_flags where id::text = any($1) and couple_id = $2 and not hidden order by created_at, id`, ids, from.CoupleID)
	if err != nil {
		log.Printf("flag push: %v", err)
		return
	}
	var names []string
	var lastID string
	for rows.Next() {
		var id, name string
		if rows.Scan(&id, &name) == nil {
			names = append(names, name)
			lastID = id
		}
	}
	rows.Close()
	if note, ok := flagPushNote(from, names, lastID); ok {
		a.NotifyPartner(from, note)
	}
}
