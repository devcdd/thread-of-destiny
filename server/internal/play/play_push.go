package play

import (
	"context"
	"fmt"

	"thread-of-destiny/server/internal/core"
)

// queuePush는 추가했거나 봤다고 체크한 것을 모았다가 상대에게 알린다.
func (a *Service) queuePush(ctx context.Context, u core.User, push core.ItemPush) {
	a.QueueItemPush(ctx, &a.pushes, u, push, a.sendPush)
}

func (a *Service) sendPush(pushes []core.ItemPush) {
	a.SendItemPush(pushes, `select id::text, title, category, (seen_on is not null)::int from play_items where id::text = any($1) and couple_id = $2`, playPushNote)
}

// playPushNote는 누르면 마지막에 추가하거나 체크한 것으로 간다.
func playPushNote(from core.User, items []core.PushedItem) core.PushNote {
	last := items[len(items)-1]
	var title string
	switch {
	case len(items) > 1:
		title = playPushTitle(from.Nickname, items)
	case last.New:
		title = playCreatedTitle(from.Nickname, last.Category, last.Done)
	default:
		title = playSeenTitle(from.Nickname, last.Category)
	}
	return core.PushNote{Kind: core.PushPlay, Title: title, Body: core.ItemNames(items), Path: playPath(last.ID), Thread: "play"}
}

// playPushTitle은 추가한 것과 있던 것을 봤다고 체크한 것을 나눠 센다.
func playPushTitle(nickname string, items []core.PushedItem) string {
	var unseen, seen, checked int
	for _, item := range items {
		switch {
		case !item.New:
			checked++
		case item.Done:
			seen++
		default:
			unseen++
		}
	}
	added := fmt.Sprintf("%d개를", unseen+seen)
	switch {
	case seen == 0:
		added = "볼 것 " + added
	case unseen == 0:
		added = "본 것 " + added
	}
	switch {
	case checked == 0:
		return fmt.Sprintf("%s님이 놀도감에 %s 추가했어요", nickname, added)
	case checked == len(items):
		return fmt.Sprintf("%s님이 놀도감에 본 것 %d개를 체크했어요", nickname, checked)
	}
	return fmt.Sprintf("%s님이 놀도감에 %s 추가하고 본 것 %d개를 체크했어요", nickname, added, checked)
}
