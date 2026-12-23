package core

import (
	"context"
	"fmt"
	"log"
	"slices"
	"time"

	"github.com/jackc/pgx/v5"
)

// ItemPush는 도감이나 버킷리스트에 한 사람이 넣거나 체크한 것 하나다. 사람마다 모았다가 알림 하나로 보낸다.
// 서버가 다시 켜져 모아 둔 것이 사라져도 넣은 것은 화면에 남아서 그 알림만 빠진다.
type ItemPush struct {
	from User
	ID   string
	// 새로 넣었는지. 아니면 있던 것을 체크한 것이다.
	IsNew bool
	// 이 사람이 먹었거나 봤거나 이뤘다고 적었는지. 모으는 사이에 상대가 체크한 것과 가른다.
	IsDone bool
	// 체크하기 전에 이미 적혀 있던 먹은 날 수. 0보다 크면 도감 칸을 새로 채운 것이 아니라 또 먹은 날을 더한 것이다.
	DaysBefore int
}

// PushedItem은 모아 둔 것 가운데 보낼 때까지 남아 있는 것이다.
type PushedItem struct {
	ID, Name string
	// 놀도감의 종류. 다른 곳은 비어 있다.
	Category string
	// 새로 넣은 것
	New bool
	// 처음 먹었거나 봤거나 이룬 것
	Done bool
	// 이미 먹은 음식에 또 먹은 날을 더한 것
	Again bool
}

// QueueItemPush는 u가 넣거나 체크한 것을 모으고, 조용해지면 send로 넘긴다.
func (a *App) QueueItemPush(ctx context.Context, pending *Batcher[ItemPush], u User, push ItemPush, send func(pushes []ItemPush)) {
	// 모으는 사이에 살금살금 모드를 끌 수 있어서, 모드를 켜고 한 일인지 여기서 먼저 본다.
	var quiet bool
	if err := a.DB.QueryRow(ctx, `select quiet_mode from users where id = $1`, u.ID).Scan(&quiet); err != nil {
		log.Printf("item push: %v", err)
		return
	}
	if quiet {
		return
	}
	push.from = u
	pending.Add(u.ID, push, a.Now(), send)
}

// SendItemPush는 모아 둔 것 중 아직 남아 있는 것을 먼저 한 것부터 찾아 상대에게 알림 하나로 알린다. 그사이 지웠거나 체크를 푼 것은 뺀다.
// query는 $1(id 목록)과 $2(커플)로 id, 이름, 종류, 체크한 날 수를 읽는다. 날을 하나만 적는 곳은 체크했으면 1이다.
func (a *App) SendItemPush(pushes []ItemPush, query string, note func(from User, items []PushedItem) PushNote) {
	from := pushes[len(pushes)-1].from
	var ids []string
	isNew, daysBefore := map[string]bool{}, map[string]int{}
	for _, p := range pushes {
		if !slices.Contains(ids, p.ID) {
			ids = append(ids, p.ID)
		}
		isNew[p.ID] = isNew[p.ID] || p.IsNew
		if before, isDone := daysBefore[p.ID]; p.IsDone && (!isDone || p.DaysBefore < before) {
			daysBefore[p.ID] = p.DaysBefore
		}
	}
	ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()
	rows, err := a.DB.Query(ctx, query, ids, from.CoupleID)
	if err != nil {
		log.Printf("item push: %v", err)
		return
	}
	items, err := pgx.CollectRows(rows, func(row pgx.CollectableRow) (PushedItem, error) {
		var (
			item PushedItem
			days int
		)
		err := row.Scan(&item.ID, &item.Name, &item.Category, &days)
		before, isDone := daysBefore[item.ID]
		item.New = isNew[item.ID]
		item.Done = isDone && before == 0 && days > 0
		item.Again = isDone && before > 0 && days > before
		return item, err
	})
	if err != nil {
		log.Printf("item push: %v", err)
		return
	}
	items = slices.DeleteFunc(items, func(item PushedItem) bool { return !item.New && !item.Done && !item.Again })
	if len(items) == 0 {
		return
	}
	slices.SortFunc(items, func(x, y PushedItem) int { return slices.Index(ids, x.ID) - slices.Index(ids, y.ID) })
	a.NotifyPartner(from, note(from, items))
}

// ItemNames는 마지막 것의 이름과 나머지 수를 "초밥 외 4개"처럼 쓴다.
func ItemNames(items []PushedItem) string {
	name := Clip(items[len(items)-1].Name)
	if len(items) == 1 {
		return name
	}
	return fmt.Sprintf("%s 외 %d개", name, len(items)-1)
}
