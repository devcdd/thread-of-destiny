package bucket

import (
	"context"
	"fmt"

	"thread-of-destiny/server/internal/core"
)

// bucketFields는 고쳤을 때 상대에게 알릴 항목들이다. 깃발 이름은 지도에서 고치는 것이라 이은 깃발만 본다.
const bucketFields = `json_build_array(json_build_array('제목', b.title), json_build_array('카테고리', b.categories), json_build_array('위치', b.flag_id),
	json_build_array('먹도감 음식', b.food_id), json_build_array('이룬 날', (b.done_at at time zone 'Asia/Seoul')::date), json_build_array('메모', b.memo), json_build_array('` + core.PhotoField + `', b.photo_id))::text`

// queuePush는 담았거나 이뤘다고 체크했거나 고친 것을 모았다가 상대에게 알린다.
func (a *Service) queuePush(ctx context.Context, u core.User, push core.ItemPush) {
	a.QueueItemPush(ctx, &a.pushes, u, push, a.sendPush)
}

func (a *Service) sendPush(pushes []core.ItemPush) {
	a.SendItemPush(pushes, `select b.id::text, b.title, '', (b.done_at is not null)::int, false, `+bucketFields+` from bucket_items b where b.id::text = any($1) and b.couple_id = $2`, core.ItemNotes{Added: bucketPushNote, Edited: bucketEditNote, Photographed: bucketPhotoNote, Undone: bucketUndoneNote, Removed: bucketRemovedNote})
}

func bucketPhotoNote(from core.User, items []core.PushedItem) core.PushNote {
	title := "님이 버킷리스트에 사진을 남겼어요"
	if len(items) > 1 {
		title = fmt.Sprintf("님이 버킷리스트 %d개에 사진을 남겼어요", len(items))
	}
	return core.PushNote{Kind: core.PushBucket, Title: from.Nickname + title, Body: core.ItemNames(items), Path: bucketPath(items[len(items)-1].ID), Thread: "bucket"}
}

func bucketUndoneNote(from core.User, items []core.PushedItem) core.PushNote {
	title := "님이 이룬 버킷리스트의 체크를 풀었어요"
	if len(items) > 1 {
		title = fmt.Sprintf("님이 이룬 버킷리스트 %d개의 체크를 풀었어요", len(items))
	}
	return core.PushNote{Kind: core.PushBucket, Title: from.Nickname + title, Body: core.ItemNames(items), Path: bucketPath(items[len(items)-1].ID), Thread: "bucket"}
}

func bucketRemovedNote(from core.User, items []core.PushedItem) core.PushNote {
	return core.PushNote{Kind: core.PushBucket, Title: fmt.Sprintf("%s님이 버킷리스트에서 %d개를 지웠어요", from.Nickname, len(items)), Body: core.ItemNames(items), Path: "/gifts/bucket", Thread: "bucket"}
}

func bucketEditNote(from core.User, items []core.PushedItem) core.PushNote {
	title := "님이 버킷리스트를 수정했어요"
	if len(items) > 1 {
		title = fmt.Sprintf("님이 버킷리스트 %d개를 수정했어요", len(items))
	}
	return core.PushNote{Kind: core.PushBucket, Title: from.Nickname + title, Body: core.EditedItemNames(items), Path: bucketPath(items[len(items)-1].ID), Thread: "bucket"}
}

// bucketPushNote는 누르면 마지막에 담거나 이룬 것으로 간다.
func bucketPushNote(from core.User, items []core.PushedItem) core.PushNote {
	done := 0
	for _, item := range items {
		if item.Done {
			done++
		}
	}
	added := len(items) - done
	var title string
	switch {
	case added == 1 && done == 0:
		title = "님의 새 버킷리스트"
	case done == 0:
		title = fmt.Sprintf("님이 버킷리스트에 %d개를 담았어요", added)
	case done == 1 && added == 0:
		title = "님이 버킷리스트를 이뤘어요"
	case added == 0:
		title = fmt.Sprintf("님이 버킷리스트 %d개를 이뤘어요", done)
	default:
		title = fmt.Sprintf("님이 버킷리스트에 %d개를 담고 %d개를 이뤘어요", added, done)
	}
	return core.PushNote{Kind: core.PushBucket, Title: from.Nickname + title, Body: core.ItemNames(items), Path: bucketPath(items[len(items)-1].ID), Thread: "bucket"}
}
