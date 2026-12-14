package main

import (
	"context"
	"encoding/json"
	"fmt"
	"net/http"
	"strings"
	"time"
)

// 연인 키우기 의상 상점. 내가 산 옷은 상대 캐릭터의 옷장에 들어가고, 값은 내 실타래에서 빠진다.
// 옷 id는 "칸:파츠"(예: top:hoodie)이고 파츠 이름은 웹 parts.js의 표 키와 같다. 머리, 모자, 옷 색은 haircolor, hatcolor, topcolor, accent, bottomcolor, shoes 칸의 "칸:색 이름"(예: shoes:red)이다.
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
	{"top:raincoat", 500}, {"top:sailor", 350}, {"top:dress", 350},
	{"top:tank", 150}, {"top:sweatshirt", 200}, {"top:turtleneck", 200}, {"top:flannel", 250}, {"top:cardigan", 250}, {"top:jersey", 250},
	{"top:vest", 300}, {"top:varsity", 350}, {"top:denim", 350}, {"top:padding", 400}, {"top:leather", 450}, {"top:coat", 450},
	{"bottom:overall", 200}, {"bottom:jeans", 200}, {"bottom:joggers", 200}, {"bottom:slacks", 200},
	{"bottom:cargo", 250}, {"bottom:checkskirt", 250}, {"bottom:leatherpants", 350},
	{"held:icecream", 100}, {"held:lollipop", 100}, {"held:donut", 100}, {"held:fishbread", 100}, {"held:onigiri", 100},
	{"held:cup", 150}, {"held:balloon", 150}, {"held:flower", 150}, {"held:book", 150}, {"held:phone", 200},
	{"held:heart", 200}, {"held:gift", 200}, {"held:wand", 99999}, {"held:camera", 1000},
	{"home:frame", 100}, {"home:plant", 150}, {"home:rug", 200}, {"home:lamp", 200}, {"home:shelf", 300},
	{"home:clock", 200}, {"home:mirror", 250}, {"home:calendar", 150}, {"home:photos", 250}, {"home:garland", 200}, {"home:lights", 300}, {"home:pendant", 300},
	{"home:hanging", 250}, {"home:beanbag", 350}, {"home:turntable", 450}, {"home:fishbowl", 400}, {"home:easel", 350}, {"home:tree", 500}, {"home:moon", 300},
	{"home:sofa", 500}, {"home:tea", 350}, {"home:teddy", 250}, {"home:cat", 400}, {"home:guitar", 350}, {"home:balloons", 200},
	{"wall:pink", 150}, {"wall:mint", 150}, {"wall:sky", 150}, {"wall:lavender", 150}, {"wall:butter", 150},
	{"pattern:dots", 200}, {"pattern:stripes", 200}, {"pattern:hearts", 250}, {"pattern:check", 250},
	{"floor:pink", 200}, {"floor:mint", 200}, {"floor:gray", 200}, {"floor:lavender", 200},
	{"curtain:sky", 100}, {"curtain:mint", 100}, {"curtain:butter", 100}, {"curtain:lavender", 100}, {"curtain:coral", 100}, {"curtain:white", 100},
}

type namedColor struct{ name, hex string }

// 옷 색 팔레트. 웹 options.ts의 CLOTH_COLOR_HEX와 같은 색이고, 이름은 색 상품 id에 쓴다.
var clothColors = []namedColor{
	{"white", "#ffffff"}, {"ivory", "#fff6ec"}, {"gray", "#b9bcc6"}, {"red", "#e8695a"}, {"orange", "#f5a55a"}, {"yellow", "#f6cf5f"}, {"green", "#9ccf9a"},
	{"mint", "#a8ddd0"}, {"sky", "#8fb4e3"}, {"blue", "#7f9ccb"}, {"navy", "#44567a"}, {"purple", "#b9a4e6"}, {"pink", "#f7b2c4"}, {"brown", "#b98a62"},
}

// 머리 색 팔레트. 웹 options.ts의 HAIR_COLOR_HEX와 같다.
var hairColors = []namedColor{
	{"black", "#3a312b"}, {"brown", "#7a5238"}, {"caramel", "#c98b4f"}, {"blonde", "#f2c66d"},
	{"orange", "#e58a6f"}, {"pink", "#f3a6b8"}, {"gray", "#8a8fa8"}, {"navy", "#4b5878"},
}

// 색 칸마다 처음부터 쓸 수 있는 색 하나. 나머지 색은 외형에서 칸마다 따로 연다. 상점 목록에는 보이지 않는다.
var colorSlots = []struct {
	slot, free string
	palette    []namedColor
}{
	{"haircolor", "black", hairColors},
	{"hatcolor", "red", clothColors},
	{"topcolor", "white", clothColors},
	{"accent", "red", clothColors},
	{"bottomcolor", "blue", clothColors},
	{"shoes", "white", clothColors},
}

const colorPrice = 200

func init() {
	for _, c := range colorSlots {
		for _, color := range c.palette {
			if color.name != c.free {
				shopCatalog = append(shopCatalog, shopItem{c.slot + ":" + color.name, colorPrice})
			}
		}
		freeItems[c.slot+":"+c.free] = true
	}
}

// 처음부터 입을 수 있는 옷. 상점에 없다. 색 칸의 기본색은 init에서 더한다.
var freeItems = map[string]bool{
	"hat:none": true, "top:tee": true, "bottom:shorts": true, "bottom:pants": true, "bottom:skirt": true, "bottom:none": true, "held:none": true,
	"wall:cream": true, "pattern:none": true, "floor:wood": true, "curtain:pink": true,
}

// colorItemID는 색 칸과 색 값으로 색 상품 id를 만든다. 팔레트에 없는 색은 살 수 없는 id가 된다.
func colorItemID(slot, hex string) string {
	for _, c := range colorSlots {
		if c.slot != slot {
			continue
		}
		for _, color := range c.palette {
			if strings.EqualFold(color.hex, hex) {
				return slot + ":" + color.name
			}
		}
	}
	return slot + ":" + hex
}

// wornColorsOf는 캐릭터가 쓰는 머리 색, 모자 색, 상의 색, 포인트 색, 하의 색, 신발 색을 색 상품 id로 뽑는다. 신발 색이 없으면 웹이 그리는 흰색으로 본다.
func wornColorsOf(raw json.RawMessage) ([]string, error) {
	var spec struct {
		Hair   []any  `json:"hair"`
		Hat    []any  `json:"hat"`
		Top    []any  `json:"top"`
		Bottom []any  `json:"bottom"`
		Shoes  string `json:"shoes"`
	}
	if err := json.Unmarshal(raw, &spec); err != nil {
		return nil, err
	}
	colorAt := func(values []any, i int) string {
		if i < len(values) {
			if s, ok := values[i].(string); ok {
				return s
			}
		}
		return ""
	}
	items := []string{}
	add := func(slot, hex string) {
		if hex != "" {
			items = append(items, colorItemID(slot, hex))
		}
	}
	add("haircolor", colorAt(spec.Hair, 1))
	if name := colorAt(spec.Hat, 0); name != "" && name != "none" {
		add("hatcolor", colorAt(spec.Hat, 1))
	}
	add("topcolor", colorAt(spec.Top, 1))
	add("accent", colorAt(spec.Top, 2))
	if colorAt(spec.Bottom, 0) != "none" {
		add("bottomcolor", colorAt(spec.Bottom, 1))
	}
	shoes := spec.Shoes
	if shoes == "" {
		shoes = "#ffffff"
	}
	add("shoes", shoes)
	return items, nil
}

func findShopItem(id string) (shopItem, bool) {
	for _, item := range shopCatalog {
		if item.ID == id {
			return item, true
		}
	}
	return shopItem{}, false
}

// wornItemsOf는 캐릭터 값에서 상점 칸에 해당하는 옷 id를 뽑는다. 머리와 얼굴은 상점 물건이 아니라서 보지 않고, 옷 색은 wornColorsOf가 본다.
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
// gift가 참이면 상대가 키우는 내 캐릭터의 옷장에 넣고 입히지는 않는다. 상대에게 선물 팝업과 푸시가 간다. owned는 어느 쪽이든 내가 키우는 상대 캐릭터의 옷장이다.
func (a *app) handleBuyCharacterItem(w http.ResponseWriter, r *http.Request) {
	var body struct {
		ID   string `json:"id"`
		Gift bool   `json:"gift"`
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
		writeError(w, http.StatusConflict, "실타래가 모자라요. 끄적끄적을 남기면 실타래가 쌓여요")
		return
	}
	partner, err := a.partnerID(ctx, tx, u)
	if err != nil {
		a.internalError(w, r, err)
		return
	}
	// 구매하기는 내가 키우는 상대 캐릭터의 옷장에 넣는다. 선물하기는 상대가 키우는 내 캐릭터의 옷장에 넣어서, 상대가 골라 입히게 한다.
	owner := partner
	if body.Gift {
		owner = u.ID
	}
	tag, err := tx.Exec(ctx, `insert into character_items (user_id, bought_by, item, price) values ($1, $2, $3, $4) on conflict (user_id, item) do nothing`,
		owner, u.ID, item.ID, item.Price)
	if err != nil {
		a.internalError(w, r, err)
		return
	}
	if tag.RowsAffected() == 0 {
		if body.Gift {
			writeError(w, http.StatusConflict, "이미 받은 적이 있는 거라 선물할 수 없어요")
		} else {
			writeError(w, http.StatusConflict, "이미 옷장에 있는 옷이에요")
		}
		return
	}
	// 담은 것을 하나씩 사므로, 받은 사람이 아직 열지 않은 선물이 이미 있으면 푸시는 다시 보내지 않는다.
	notify := false
	if body.Gift {
		if err := tx.QueryRow(ctx, `select not exists (select 1 from pet_item_gifts where from_user_id = $1 and to_user_id = $2 and seen_at is null)`,
			u.ID, partner).Scan(&notify); err != nil {
			a.internalError(w, r, err)
			return
		}
		if _, err := tx.Exec(ctx, `insert into pet_item_gifts (from_user_id, to_user_id, item) values ($1, $2, $3)`, u.ID, partner, item.ID); err != nil {
			a.internalError(w, r, err)
			return
		}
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
	if notify {
		a.notifyPartner(u, pushNote{Kind: pushGift, Body: u.Nickname + "님이 연인 키우기 선물을 보냈어요 🎁", Path: "/gifts/pet", Thread: "gift"})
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

// PUT /api/couple/partner-home — 상대 캐릭터의 방을 꾸민다. 벽지, 바닥, 커튼, 가구 모두 무료이거나 상대 옷장에 있는 것만 쓴다.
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

// 받은 사람이 아직 열어 보지 않은 연인 키우기 선물 하나. item은 상품 id(예: hat:catears)다.
type petItemGift struct {
	ID        string    `json:"id"`
	Item      string    `json:"item"`
	CreatedAt time.Time `json:"createdAt"`
}
