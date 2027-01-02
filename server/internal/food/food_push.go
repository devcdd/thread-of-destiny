package food

import (
	"context"
	"fmt"

	"thread-of-destiny/server/internal/core"
)

// foodFields는 고쳤을 때 상대에게 알릴 항목들이다.
const foodFields = `json_build_array(json_build_array('이름', f.name), json_build_array('카테고리', f.categories || f.custom_categories::text[]),
	json_build_array('먹은 날', (select json_agg(json_build_array(d.day, d.eaten_time) order by d.day) from food_eaten_days d where d.food_id = f.id)),
	json_build_array('장소', json_build_array(f.place_label, f.place_address, f.place_lat, f.place_lng)), json_build_array('메모', f.memo), json_build_array('` + core.PhotoField + `', (select json_agg(p.id order by p.position, p.id) from food_photos p where p.food_id = f.id)))::text`

// queuePush는 추가했거나 먹은 날을 적었거나 고친 음식을 모았다가 상대에게 알린다.
func (a *Service) queuePush(ctx context.Context, u core.User, push core.ItemPush) {
	a.QueueItemPush(ctx, &a.pushes, u, push, a.sendPush)
}

func (a *Service) sendPush(pushes []core.ItemPush) {
	// 처음 먹은 날로 이은 버킷리스트도 같은 사람이 이뤘으면 한 번 먹은 일이라, 버킷리스트 알림만 가게 한다.
	a.SendItemPush(pushes, `with eaten as (select food_id, count(*) as days, min(checked_by::text) as by from food_eaten_days where food_id::text = any($1) group by food_id)
		select f.id::text, f.name, '', coalesce(e.days, 0), exists (select 1 from bucket_items b
				where b.food_id = f.id and e.days = 1 and b.done_by::text = e.by and (b.done_at at time zone 'Asia/Seoul')::date = f.eaten_on), `+foodFields+`
			from food_items f left join eaten e on e.food_id = f.id where f.id::text = any($1) and f.couple_id = $2`, core.ItemNotes{Added: foodPushNote, Edited: foodEditNote, Photographed: foodPhotoNote, Undone: foodUndoneNote, Removed: foodRemovedNote})
}

func foodPhotoNote(from core.User, items []core.PushedItem) core.PushNote {
	title := "님이 먹도감에 사진을 남겼어요"
	if len(items) > 1 {
		title = fmt.Sprintf("님이 먹도감 음식 %d개에 사진을 남겼어요", len(items))
	}
	return core.PushNote{Kind: core.PushFood, Title: from.Nickname + title, Body: core.ItemNames(items), Path: foodPath(items[len(items)-1].ID), Thread: "food"}
}

func foodUndoneNote(from core.User, items []core.PushedItem) core.PushNote {
	title := "님이 먹도감에서 먹은 음식의 체크를 풀었어요"
	if len(items) > 1 {
		title = fmt.Sprintf("님이 먹도감에서 먹은 음식 %d개의 체크를 풀었어요", len(items))
	}
	return core.PushNote{Kind: core.PushFood, Title: from.Nickname + title, Body: core.ItemNames(items), Path: foodPath(items[len(items)-1].ID), Thread: "food"}
}

func foodRemovedNote(from core.User, items []core.PushedItem) core.PushNote {
	title := "님이 먹도감에서 음식을 지웠어요"
	if len(items) > 1 {
		title = fmt.Sprintf("님이 먹도감에서 음식 %d개를 지웠어요", len(items))
	}
	return core.PushNote{Kind: core.PushFood, Title: from.Nickname + title, Body: core.ItemNames(items), Path: "/gifts/foods", Thread: "food"}
}

func foodEditNote(from core.User, items []core.PushedItem) core.PushNote {
	title := "님이 먹도감 음식을 수정했어요"
	if len(items) > 1 {
		title = fmt.Sprintf("님이 먹도감 음식 %d개를 수정했어요", len(items))
	}
	return core.PushNote{Kind: core.PushFood, Title: from.Nickname + title, Body: core.EditedItemNames(items), Path: foodPath(items[len(items)-1].ID), Thread: "food"}
}

// foodPushNote는 누르면 마지막 음식으로 간다.
func foodPushNote(from core.User, items []core.PushedItem) core.PushNote {
	return core.PushNote{Kind: core.PushFood, Title: from.Nickname + "님이 먹도감" + foodPushDid(items), Body: core.ItemNames(items), Path: foodPath(items[len(items)-1].ID), Thread: "food"}
}

// foodPushDid는 "먹도감" 뒤에 붙는 말이다. 또 먹은 날은 칸을 새로 채운 것이 아니라서 칸 수에 넣지 않는다.
func foodPushDid(items []core.PushedItem) string {
	var added, filled, again int
	for _, item := range items {
		switch {
		case item.Done:
			filled++
		case item.Again:
			again++
		default:
			added++
		}
	}
	wishes, slots := "먹을 음식을", "한 칸을"
	if added > 1 {
		wishes = fmt.Sprintf("먹을 음식 %d개를", added)
	}
	if filled > 1 {
		slots = fmt.Sprintf("%d칸을", filled)
	}
	switch {
	case added > 0 && filled > 0 && again > 0:
		return "에 " + wishes + " 추가하고 " + slots + " 채우고 또 먹은 날을 남겼어요"
	case added > 0 && filled > 0:
		return "에 " + wishes + " 추가하고 " + slots + " 채웠어요"
	case added > 0 && again > 0:
		return "에 " + wishes + " 추가하고 또 먹은 날을 남겼어요"
	case filled > 0 && again > 0:
		return " " + slots + " 채우고 또 먹은 날을 남겼어요"
	case added > 0:
		return "에 " + wishes + " 추가했어요"
	case filled > 0:
		return " " + slots + " 채웠어요"
	}
	return "에 또 먹은 날을 남겼어요"
}
