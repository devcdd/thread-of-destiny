package geo

import (
	"context"
	"fmt"
	"log"
	"strings"
	"time"

	"thread-of-destiny/server/internal/core"
)

// flagPush는 한 사람이 꽂거나 고치거나 뽑은 깃발이다. 사람마다 모았다가 알린다.
// 서버가 다시 켜져 모아 둔 것이 사라져도 깃발은 그대로 있어서 그 알림만 빠진다.
type flagPush struct {
	from core.User
	id   string
	// 고치거나 뽑기 전의 깃발. 새로 꽂은 것이면 nil이다.
	before *flagText
}

// flagText는 고쳤을 때 상대에게 알릴 것이다. 색과 표시는 가벼워서 알리지 않는다.
type flagText struct{ name, memo string }

func flagNames(names []string) string {
	last := names[len(names)-1]
	if len(names) > 1 {
		last = fmt.Sprintf("%s 외 %d곳", last, len(names)-1)
	}
	return core.Clip(last)
}

// queueFlagChange는 u가 깃발을 고치거나 뽑은 것을 모은다.
func (a *Service) queueFlagChange(ctx context.Context, u core.User, id string, before flagText) {
	if !a.IsQuiet(ctx, u) {
		a.flagPushes.Add(u.ID, flagPush{from: u, id: id, before: &before}, a.Now(), a.sendFlagPush)
	}
}

// flagPushNote는 아직 뽑지 않은 깃발 이름들로 알림을 만든다. 다 뽑았으면 false다.
// 누르면 지도가 마지막으로 꽂은 깃발로 간다.
func flagPushNote(from core.User, names []string, lastID string) (core.PushNote, bool) {
	if len(names) == 0 {
		return core.PushNote{}, false
	}
	return core.PushNote{Kind: core.PushFlag, Title: from.Nickname + "님이 지도에 깃발을 꽂았어요", Body: flagNames(names), Path: "/settings/map?flag=" + lastID, Thread: "flag"}, true
}

func flagEditNote(from core.User, names, fields []string, lastID string) core.PushNote {
	body := flagNames(names)
	if len(names) == 1 {
		body += " (" + strings.Join(fields, ", ") + ")"
	}
	return core.PushNote{Kind: core.PushFlag, Title: from.Nickname + "님이 지도의 깃발을 수정했어요", Body: body, Path: "/settings/map?flag=" + lastID, Thread: "flag"}
}

func flagPullNote(from core.User, names []string) core.PushNote {
	return core.PushNote{Kind: core.PushFlag, Title: from.Nickname + "님이 지도에서 깃발을 뽑았어요", Body: flagNames(names), Path: "/settings/map", Thread: "flag"}
}

// sendFlagPush는 모아 둔 깃발마다 처음 한 일을 하기 전과 지금을 견줘, 꽂은 것과 고친 것과 뽑은 것을 따로 알린다.
// 꽂은 것을 알리기 전에 뽑았거나 뽑은 것을 다시 꽂았으면 상대가 알던 그대로라 뺀다.
func (a *Service) sendFlagPush(flags []flagPush) {
	from := flags[len(flags)-1].from
	var ids []string
	first := map[string]flagPush{}
	for _, flag := range flags {
		if _, isKnown := first[flag.id]; !isKnown {
			first[flag.id] = flag
			ids = append(ids, flag.id)
		}
	}
	ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()
	rows, err := a.DB.Query(ctx, `select id::text, name, memo from map_flags where id::text = any($1) and couple_id = $2 and not hidden`, ids, from.CoupleID)
	if err != nil {
		log.Printf("flag push: %v", err)
		return
	}
	shown := map[string]flagText{}
	for rows.Next() {
		var (
			id   string
			flag flagText
		)
		if err := rows.Scan(&id, &flag.name, &flag.memo); err != nil {
			log.Printf("flag push: %v", err)
			continue
		}
		shown[id] = flag
	}
	rows.Close()
	// 읽다가 끊기면 못 읽은 깃발을 뽑은 것으로 잘못 알리게 된다.
	if err := rows.Err(); err != nil {
		log.Printf("flag push: %v", err)
		return
	}
	var planted, edited, fields, pulled []string
	var plantedID, editedID string
	for _, id := range ids {
		before := first[id].before
		now, isShown := shown[id]
		switch {
		case before == nil && isShown:
			planted, plantedID = append(planted, now.name), id
		case before != nil && !isShown:
			pulled = append(pulled, before.name)
		case before != nil && now != *before:
			edited, editedID, fields = append(edited, now.name), id, nil
			if now.name != before.name {
				fields = append(fields, "이름")
			}
			if now.memo != before.memo {
				fields = append(fields, "메모")
			}
		}
	}
	if note, ok := flagPushNote(from, planted, plantedID); ok {
		a.NotifyPartner(from, note)
	}
	if len(edited) > 0 {
		a.NotifyPartner(from, flagEditNote(from, edited, fields, editedID))
	}
	if len(pulled) > 0 {
		a.NotifyPartner(from, flagPullNote(from, pulled))
	}
}
