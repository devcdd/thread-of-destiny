package bucket

import (
	"context"
	"fmt"

	"thread-of-destiny/server/internal/core"
)

// queuePush는 담았거나 이뤘다고 체크한 것을 모았다가 상대에게 알린다.
func (a *Service) queuePush(ctx context.Context, u core.User, push core.ItemPush) {
	a.QueueItemPush(ctx, &a.pushes, u, push, a.sendPush)
}

func (a *Service) sendPush(pushes []core.ItemPush) {
	a.SendItemPush(pushes, `select id::text, title, '', (done_at is not null)::int from bucket_items where id::text = any($1) and couple_id = $2`, bucketPushNote)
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
