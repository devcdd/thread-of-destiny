package core

import (
	"context"
	"encoding/json"
	"fmt"
	"log"
	"slices"
	"strings"
	"time"

	"github.com/jackc/pgx/v5"
)

// ItemPush는 도감이나 버킷리스트에 한 사람이 넣거나 체크하거나 고치거나 지운 것 하나다. 사람마다 모았다가 알림 하나로 보낸다.
// 서버가 다시 켜져 모아 둔 것이 사라져도 넣은 것은 화면에 남아서 그 알림만 빠진다.
type ItemPush struct {
	from User
	ID   string
	// 새로 넣었는지. 아니면 있던 것을 체크했거나 고친 것이다.
	IsNew bool
	// 이 사람이 먹었거나 봤거나 이뤘다고 적었는지. 모으는 사이에 상대가 체크한 것과 가른다.
	IsDone bool
	// 체크하기 전에 이미 적혀 있던 먹은 날 수. 0보다 크면 도감 칸을 새로 채운 것이 아니라 또 먹은 날을 더한 것이다.
	DaysBefore int
	// 고치기 전의 항목들. SendItemPush의 query가 읽는 것과 같은 식으로 읽은 값이고, 고친 것이 아니면 비어 있다.
	EditedFrom string
	// 적혀 있던 날을 뺐는지. DaysBefore에 빼기 전의 날 수를 같이 적는다.
	IsUndone bool
	// 지운 것의 이름과 종류. 지우지 않았으면 nil이다.
	Removed *PushedItem
}

// ItemNotes는 한 일마다 알림을 만드는 함수다. items는 비어 있지 않다.
type ItemNotes struct {
	// 새로 넣거나 체크한 것
	Added func(from User, items []PushedItem) PushNote
	// 고치기만 한 것
	Edited func(from User, items []PushedItem) PushNote
	// 다른 것은 그대로 두고 없던 사진만 넣은 것. 사진 항목이 없는 곳은 비워 둔다.
	Photographed func(from User, items []PushedItem) PushNote
	// 체크를 푼 것
	Undone func(from User, items []PushedItem) PushNote
	// 지운 것
	Removed func(from User, items []PushedItem) PushNote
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
	// 있던 것을 고쳤을 때 바뀐 항목의 이름. 새로 넣었거나 체크한 것이면 비어 있다.
	Edited []string
	// 바뀐 것이 없던 사진을 넣은 것뿐인지
	PhotoOnly bool
	// 체크를 풀어서 적힌 날이 하나도 남지 않은 것
	Undone bool
}

// QueueItemPush는 u가 넣거나 체크하거나 고치거나 지운 것을 모으고, 조용해지면 send로 넘긴다.
func (a *App) QueueItemPush(ctx context.Context, pending *Batcher[ItemPush], u User, push ItemPush, send func(pushes []ItemPush)) {
	if a.IsQuiet(ctx, u) {
		return
	}
	push.from = u
	pending.Add(u.ID, push, a.Now(), send)
}

// SendItemPush는 모아 둔 것 중 아직 남아 있는 것을 먼저 한 것부터 찾아 상대에게 알린다. 모으는 사이에 되돌려서 상대가 알던 그대로인 것은 뺀다.
// 한 일이 여럿이면 notes의 갈래마다 알림 하나씩이다.
// query는 $1(id 목록)과 $2(커플)로 id, 이름, 종류, 체크한 날 수, 넣거나 체크한 것을 다른 알림이 전하는지, [이름, 값]을 늘어놓은 항목들을 읽는다.
// 날을 하나만 적는 곳은 체크했으면 날 수가 1이다.
func (a *App) SendItemPush(pushes []ItemPush, query string, notes ItemNotes) {
	from := pushes[len(pushes)-1].from
	var ids []string
	isNew, daysBefore, editedFrom := map[string]bool{}, map[string]int{}, map[string]string{}
	// 이번에 모은 것 가운데 처음으로 체크를 바꾸기 전의 날 수. 모으는 사이에 체크했다가 푼 것은 0이라 알리지 않는다.
	undoneFrom := map[string]int{}
	gone := map[string]*PushedItem{}
	for _, p := range pushes {
		if !slices.Contains(ids, p.ID) {
			ids = append(ids, p.ID)
		}
		isNew[p.ID] = isNew[p.ID] || p.IsNew
		if before, isDone := daysBefore[p.ID]; p.IsDone && (!isDone || p.DaysBefore < before) {
			daysBefore[p.ID] = p.DaysBefore
		}
		if _, isKnown := undoneFrom[p.ID]; !isKnown && (p.IsDone || p.IsUndone) {
			undoneFrom[p.ID] = p.DaysBefore
		}
		if p.Removed != nil {
			gone[p.ID] = p.Removed
		}
		if editedFrom[p.ID] == "" {
			editedFrom[p.ID] = p.EditedFrom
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
			item      PushedItem
			days      int
			toldApart bool
			fields    string
		)
		if err := row.Scan(&item.ID, &item.Name, &item.Category, &days, &toldApart, &fields); err != nil {
			return item, err
		}
		before, isDone := daysBefore[item.ID]
		if toldApart && (isNew[item.ID] || isDone) {
			return item, nil
		}
		item.New = isNew[item.ID]
		item.Done = isDone && before == 0 && days > 0
		item.Again = isDone && before > 0 && days > before
		item.Undone = undoneFrom[item.ID] > 0 && days == 0
		if from := editedFrom[item.ID]; from != "" && !item.New && !item.Done && !item.Again && !item.Undone {
			var err error
			item.Edited, item.PhotoOnly, err = changedFields(from, fields)
			return item, err
		}
		return item, nil
	})
	if err != nil {
		log.Printf("item push: %v", err)
		return
	}
	slices.SortFunc(items, func(x, y PushedItem) int { return slices.Index(ids, x.ID) - slices.Index(ids, y.ID) })
	var added, edited, photographed, undone, removed []PushedItem
	for _, item := range items {
		switch {
		case item.New || item.Done || item.Again:
			added = append(added, item)
		case item.Undone:
			undone = append(undone, item)
		case item.PhotoOnly:
			photographed = append(photographed, item)
		case len(item.Edited) > 0:
			edited = append(edited, item)
		}
	}
	for _, id := range ids {
		// 넣은 것을 알리기 전에 지웠으면 상대는 있었는지도 모른다.
		if gone[id] == nil || isNew[id] {
			continue
		}
		item := *gone[id]
		item.ID = id
		if name := nameBefore(editedFrom[id]); name != "" {
			item.Name = name
		}
		removed = append(removed, item)
	}
	for _, each := range []struct {
		items []PushedItem
		note  func(from User, items []PushedItem) PushNote
	}{{added, notes.Added}, {edited, notes.Edited}, {photographed, notes.Photographed}, {undone, notes.Undone}, {removed, notes.Removed}} {
		if len(each.items) > 0 {
			a.NotifyPartner(from, each.note(from, each.items))
		}
	}
}

// nameBefore는 고치기 전 항목들의 첫 값인 이름이다. 고치고 바로 지우면 상대는 고치기 전의 이름만 안다.
func nameBefore(fields string) string {
	var list [][2]json.RawMessage
	if json.Unmarshal([]byte(fields), &list) != nil || len(list) == 0 {
		return ""
	}
	var name string
	_ = json.Unmarshal(list[0][1], &name)
	return name
}

// PhotoField는 사진 항목의 이름이다. 없던 사진을 넣은 것은 고친 것과 다른 문구로 알려서 이 이름으로 가린다.
const PhotoField = "사진"

// changedFields는 [이름, 값]을 늘어놓은 JSON 둘을 견줘 값이 달라진 항목의 이름을 준다. photoOnly는 비어 있던 PhotoField만 채웠는지다.
func changedFields(before, after string) (names []string, photoOnly bool, err error) {
	var old, now [][2]json.RawMessage
	if err := json.Unmarshal([]byte(before), &old); err != nil {
		return nil, false, err
	}
	if err := json.Unmarshal([]byte(after), &now); err != nil {
		return nil, false, err
	}
	for i, field := range now {
		if i < len(old) && string(old[i][1]) == string(field[1]) {
			continue
		}
		var name string
		if err := json.Unmarshal(field[0], &name); err != nil {
			return nil, false, err
		}
		names = append(names, name)
		photoOnly = len(names) == 1 && name == PhotoField && i < len(old) && string(old[i][1]) == "null"
	}
	return names, photoOnly, nil
}

// ItemNames는 마지막 것의 이름과 나머지 수를 "초밥 외 4개"처럼 쓴다.
func ItemNames(items []PushedItem) string {
	name := Clip(items[len(items)-1].Name)
	if len(items) == 1 {
		return name
	}
	return fmt.Sprintf("%s 외 %d개", name, len(items)-1)
}

// EditedItemNames는 고친 것이 하나면 "초밥 (메모, 장소)"처럼 바뀐 항목까지 쓰고, 여럿이면 ItemNames처럼 쓴다.
func EditedItemNames(items []PushedItem) string {
	if len(items) > 1 {
		return ItemNames(items)
	}
	return ItemNames(items) + " (" + strings.Join(items[0].Edited, ", ") + ")"
}
