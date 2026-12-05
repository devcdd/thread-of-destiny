package main

import (
	"context"
	"encoding/json"
	"fmt"
	"net/http"
)

// 다마고치 의상 상점. 내가 산 옷은 상대 캐릭터의 옷장에 들어가고, 값은 내 실타래에서 빠진다.
// 옷 id는 "칸:파츠"(예: top:hoodie)이고 파츠 이름은 웹 parts.js의 표 키와 같다.
// held 칸은 한 손(right)과 두 손(both)에 드는 물건을 같이 담는다. home 칸은 옷이 아니라 방에 놓는 가구이고, wall, pattern, floor, curtain은 방의 벽지 색, 벽지 무늬, 바닥, 커튼이다.

type shopItem struct {
	ID    string `json:"id"`
	Price int    `json:"price"`
}

var shopCatalog = []shopItem{
	{"hat:flower", 100}, {"hat:sprout", 100}, {"hat:ribbon", 150}, {"hat:cap", 150}, {"hat:beanie", 150}, {"hat:bucket", 150},
	{"hat:beret", 200}, {"hat:straw", 200}, {"hat:party", 200}, {"hat:catears", 300}, {"hat:bunny", 300}, {"hat:headphones", 300},
	{"hat:crown", 400}, {"hat:bearhood", 500},
	{"top:stripe", 150}, {"top:long", 150}, {"top:hoodie", 250}, {"top:shirt", 250}, {"top:sweater", 250},
	{"top:raincoat", 300}, {"top:sailor", 350}, {"top:dress", 350},
	{"bottom:overall", 200},
	{"held:icecream", 100}, {"held:lollipop", 100}, {"held:donut", 100}, {"held:fishbread", 100}, {"held:onigiri", 100},
	{"held:cup", 150}, {"held:balloon", 150}, {"held:flower", 150}, {"held:book", 150}, {"held:phone", 200},
	{"held:heart", 200}, {"held:gift", 200}, {"held:wand", 300}, {"held:camera", 300},
	{"home:frame", 100}, {"home:plant", 150}, {"home:rug", 200}, {"home:lamp", 200}, {"home:shelf", 300},
	{"wall:pink", 150}, {"wall:mint", 150}, {"wall:sky", 150}, {"wall:lavender", 150}, {"wall:butter", 150},
	{"pattern:dots", 200}, {"pattern:stripes", 200}, {"pattern:hearts", 250}, {"pattern:check", 250},
	{"floor:pink", 200}, {"floor:mint", 200}, {"floor:gray", 200}, {"floor:lavender", 200},
	{"curtain:sky", 100}, {"curtain:mint", 100}, {"curtain:butter", 100}, {"curtain:lavender", 100}, {"curtain:coral", 100}, {"curtain:white", 100},
}

// 처음부터 입을 수 있는 옷. 상점에 없다.
var freeItems = map[string]bool{
	"hat:none": true, "top:tee": true, "bottom:shorts": true, "bottom:pants": true, "bottom:skirt": true, "bottom:none": true, "held:none": true,
	"wall:cream": true, "pattern:none": true, "floor:wood": true, "curtain:pink": true,
}

func findShopItem(id string) (shopItem, bool) {
	for _, item := range shopCatalog {
		if item.ID == id {
			return item, true
		}
	}
	return shopItem{}, false
}

// wornItemsOf는 캐릭터 값에서 상점 칸에 해당하는 옷 id를 뽑는다. 머리, 얼굴, 신발 색은 상점 물건이 아니라서 보지 않는다.
func wornItemsOf(raw json.RawMessage) ([]string, error) {
	var spec map[string]json.RawMessage
	if err := json.Unmarshal(raw, &spec); err != nil {
		return nil, err
	}
	slots := []struct{ key, slot string }{{"hat", "hat"}, {"top", "top"}, {"bottom", "bottom"}, {"left", "held"}, {"right", "held"}, {"both", "held"}}
	var items []string
	for _, s := range slots {
		part, ok := spec[s.key]
		if !ok || string(part) == "null" {
			continue
		}
		var values []any
		if err := json.Unmarshal(part, &values); err != nil || len(values) == 0 {
			return nil, fmt.Errorf("%s 값을 읽지 못했습니다", s.key)
		}
		name, ok := values[0].(string)
		if !ok {
			return nil, fmt.Errorf("%s 이름이 문자열이 아닙니다", s.key)
		}
		items = append(items, s.slot+":"+name)
	}
	return items, nil
}

// missingItemsOf는 입으려는 옷 가운데 기본 옷도 아니고 옷장에도 없는 것이다.
func missingItemsOf(worn []string, owned map[string]bool) []string {
	var missing []string
	for _, id := range worn {
		if !freeItems[id] && !owned[id] {
			missing = append(missing, id)
		}
	}
	return missing
}

func ownedItemsOf(ctx context.Context, q rowsQueryer, userID string) (map[string]bool, error) {
	rows, err := q.Query(ctx, `select item from character_items where user_id = $1`, userID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	owned := map[string]bool{}
	for rows.Next() {
		var id string
		if err := rows.Scan(&id); err != nil {
			return nil, err
		}
		owned[id] = true
	}
	return owned, rows.Err()
}

func ownedList(owned map[string]bool) []string {
	list := make([]string, 0, len(owned))
	for _, item := range shopCatalog {
		if owned[item.ID] {
			list = append(list, item.ID)
		}
	}
	return list
}

// POST /api/pet/items — 상대 캐릭터에게 입힐 옷을 산다. 값은 내 실타래에서 빠진다.
func (a *app) handleBuyCharacterItem(w http.ResponseWriter, r *http.Request) {
	var body struct {
		ID string `json:"id"`
	}
	if err := readJSON(r, &body, 1<<10); err != nil {
		writeError(w, http.StatusBadRequest, "요청을 읽지 못했습니다")
		return
	}
	item, ok := findShopItem(body.ID)
	if !ok {
		writeError(w, http.StatusBadRequest, "상점에 없는 옷입니다")
		return
	}
	ctx := r.Context()
	u := currentUser(r)
	tx, err := a.db.Begin(ctx)
	if err != nil {
		a.internalError(w, r, err)
		return
	}
	defer tx.Rollback(ctx)
	// 선물 사기와 같이 산 사람 행을 잠가서 두 번 눌러도 같은 실타래를 겹쳐 쓰지 않게 한다.
	if _, err := tx.Exec(ctx, `select 1 from users where id = $1 for update`, u.ID); err != nil {
		a.internalError(w, r, err)
		return
	}
	points, err := pointsOf(ctx, tx, u.ID)
	if err != nil {
		a.internalError(w, r, err)
		return
	}
	if points < item.Price {
		writeError(w, http.StatusConflict, "실타래가 모자라요. 일상 기록을 남기면 실타래가 쌓여요")
		return
	}
	partner, err := a.partnerID(ctx, tx, u)
	if err != nil {
		a.internalError(w, r, err)
		return
	}
	tag, err := tx.Exec(ctx, `insert into character_items (user_id, bought_by, item, price) values ($1, $2, $3, $4) on conflict (user_id, item) do nothing`,
		partner, u.ID, item.ID, item.Price)
	if err != nil {
		a.internalError(w, r, err)
		return
	}
	if tag.RowsAffected() == 0 {
		writeError(w, http.StatusConflict, "이미 옷장에 있는 옷이에요")
		return
	}
	owned, err := ownedItemsOf(ctx, tx, partner)
	if err != nil {
		a.internalError(w, r, err)
		return
	}
	if err := tx.Commit(ctx); err != nil {
		a.internalError(w, r, err)
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"points": points - item.Price, "owned": ownedList(owned)})
}

// homeItemsOf는 방 꾸미기 값에서 쓰고 있는 상품 id(벽지, 무늬, 바닥, 커튼, 가구)를 뽑는다. 비어 있는 칸은 기본값이라 건너뛴다.
func homeItemsOf(raw json.RawMessage) ([]string, error) {
	var home struct {
		Wall      string   `json:"wall"`
		Pattern   string   `json:"pattern"`
		Floor     string   `json:"floor"`
		Curtain   string   `json:"curtain"`
		Furniture []string `json:"furniture"`
	}
	if err := json.Unmarshal(raw, &home); err != nil {
		return nil, err
	}
	items := []string{}
	for _, s := range []struct{ slot, name string }{{"wall", home.Wall}, {"pattern", home.Pattern}, {"floor", home.Floor}, {"curtain", home.Curtain}} {
		if s.name != "" {
			items = append(items, s.slot+":"+s.name)
		}
	}
	for _, name := range home.Furniture {
		items = append(items, "home:"+name)
	}
	return items, nil
}

// PUT /api/couple/partner-home — 상대 다마고치의 방을 꾸민다. 벽지, 바닥, 커튼, 가구 모두 무료이거나 상대 옷장에 있는 것만 쓴다.
// 벽지와 바닥 같은 값은 화면이 그릴 때 다시 거른다.
func (a *app) handlePutPartnerHome(w http.ResponseWriter, r *http.Request) {
	var body struct {
		Home json.RawMessage `json:"home"`
	}
	if err := readJSON(r, &body, 4<<10); err != nil || !isCharacterObject(body.Home) {
		writeError(w, http.StatusBadRequest, "방을 읽지 못했습니다")
		return
	}
	placed, err := homeItemsOf(body.Home)
	if err != nil {
		writeError(w, http.StatusBadRequest, "방을 읽지 못했습니다")
		return
	}
	ctx := r.Context()
	partner, err := a.partnerID(ctx, a.db, currentUser(r))
	if err != nil {
		a.internalError(w, r, err)
		return
	}
	owned, err := ownedItemsOf(ctx, a.db, partner)
	if err != nil {
		a.internalError(w, r, err)
		return
	}
	if missing := missingItemsOf(placed, owned); len(missing) > 0 {
		writeError(w, http.StatusConflict, "아직 사지 않은 꾸미기가 있어요. 상점에서 먼저 사 주세요")
		return
	}
	if _, err := a.db.Exec(ctx, `update users set home = $2 where id = $1`, partner, []byte(body.Home)); err != nil {
		a.internalError(w, r, err)
		return
	}
	writeJSON(w, http.StatusOK, map[string]json.RawMessage{"home": body.Home})
}
