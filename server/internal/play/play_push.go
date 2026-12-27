package play

import (
	"context"
	"fmt"

	"thread-of-destiny/server/internal/core"
)

// playFields는 고쳤을 때 상대에게 알릴 항목들이다.
const playFields = `json_build_array(json_build_array('제목', p.title), json_build_array('카테고리', p.category), json_build_array('본 날', json_build_array(p.seen_on, p.seen_time)),
	json_build_array('장소', json_build_array(p.place_label, p.place_address, p.place_lat, p.place_lng)), json_build_array('메모', p.memo), json_build_array('포스터', p.photo_id))::text`

// queuePush는 추가했거나 봤다고 체크했거나 고친 것을 모았다가 상대에게 알린다.
func (a *Service) queuePush(ctx context.Context, u core.User, push core.ItemPush) {
	a.QueueItemPush(ctx, &a.pushes, u, push, a.sendPush)
}

func (a *Service) sendPush(pushes []core.ItemPush) {
	a.SendItemPush(pushes, `select p.id::text, p.title, p.category, (p.seen_on is not null)::int, false, `+playFields+` from play_items p where p.id::text = any($1) and p.couple_id = $2`, core.ItemNotes{Added: playPushNote, Edited: playEditNote, Undone: playUndoneNote, Removed: playRemovedNote})
}

func playUndoneNote(from core.User, items []core.PushedItem) core.PushNote {
	title := "님이 놀도감에서 본 것의 체크를 풀었어요"
	if len(items) > 1 {
		title = fmt.Sprintf("님이 놀도감에서 본 것 %d개의 체크를 풀었어요", len(items))
	}
	return core.PushNote{Kind: core.PushPlay, Title: from.Nickname + title, Body: core.ItemNames(items), Path: playPath(items[len(items)-1].ID), Thread: "play"}
}

func playRemovedNote(from core.User, items []core.PushedItem) core.PushNote {
	what := categoryObjects[items[0].Category]
	if len(items) > 1 {
		what = fmt.Sprintf("%d개를", len(items))
	}
	return core.PushNote{Kind: core.PushPlay, Title: from.Nickname + "님이 놀도감에서 " + what + " 지웠어요", Body: core.ItemNames(items), Path: "/gifts/plays", Thread: "play"}
}

func playEditNote(from core.User, items []core.PushedItem) core.PushNote {
	last := items[len(items)-1]
	title := fmt.Sprintf("%s님이 놀도감 %s 수정했어요", from.Nickname, categoryObjects[last.Category])
	if len(items) > 1 {
		title = fmt.Sprintf("%s님이 놀도감에서 %d개를 수정했어요", from.Nickname, len(items))
	}
	return core.PushNote{Kind: core.PushPlay, Title: title, Body: core.EditedItemNames(items), Path: playPath(last.ID), Thread: "play"}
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
