package pet

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"maps"
	"net/http"
	"strings"
	"time"

	"thread-of-destiny/server/internal/core"
	"thread-of-destiny/server/internal/httpx"
)

// 연인 키우기 의상 상점. 내가 산 옷은 상대 캐릭터의 옷장에 들어가고, 값은 내 실타래에서 빠진다.
// 옷 id는 "칸:파츠"(예: top:hoodie)이고 파츠 이름은 웹 parts.js의 표 키와 같다. 머리, 모자, 안경, 옷 색은 haircolor, hatcolor, glassescolor, topcolor, accent, bottomcolor, shoes 칸의 "칸:색 이름"(예: shoes:red)이다.
// held 칸은 한 손(right)과 두 손(both)에 드는 물건을 같이 담는다. home 칸은 옷이 아니라 방에 놓는 가구와 오브제이고, wall, pattern, floor, curtain은 방의 벽지 색, 벽지 무늬, 바닥, 커튼이다.

type shopItem struct {
	ID    string `json:"id"`
	Price int    `json:"price"`
}

// 상점 화면은 칸마다 이 순서대로 보여 주고, 가구는 웹 home.ts의 자리별로 나눠 보여 준다. 가장 싼 값은 500이다.
var shopCatalog = []shopItem{
	{"hat:flower", 500}, {"hat:sprout", 500}, {"hat:ribbon", 550}, {"hat:cap", 550}, {"hat:beanie", 550}, {"hat:bucket", 550},
	{"hat:beret", 600}, {"hat:straw", 600}, {"hat:party", 600}, {"hat:catears", 800}, {"hat:bunny", 800}, {"hat:headphones", 800},
	{"hat:crown", 1000}, {"hat:bearhood", 1200},
	{"glasses:horn", 600}, {"glasses:slim", 600}, {"glasses:oval", 600}, {"glasses:metal", 700}, {"glasses:clear", 700}, {"glasses:browline", 700}, {"glasses:cateye", 700},
	{"glasses:square", 800}, {"glasses:slimsun", 800}, {"glasses:ovalsun", 800}, {"glasses:aviator", 900}, {"glasses:tint", 900}, {"glasses:heart", 900},
	{"glasses:goggle", 1000}, {"glasses:petal", 1000},
	{"top:rugby", 700}, {"top:nordic", 800}, {"top:ziphood", 800}, {"top:wind", 800}, {"top:fleece", 900}, {"top:puffervest", 900},
	{"top:worker", 1000}, {"top:tweed", 1000}, {"top:peplum", 1000}, {"top:blazer", 1100}, {"top:shearling", 1200}, {"top:fur", 1200},
	{"top:duffle", 1200}, {"top:trench", 1300}, {"top:doublecoat", 1300}, {"top:asym", 1500},
	{"top:stripe", 550}, {"top:long", 550}, {"top:hoodie", 700}, {"top:shirt", 700}, {"top:sweater", 700},
	{"top:raincoat", 1200}, {"top:sailor", 900}, {"top:dress", 900},
	{"top:tank", 550}, {"top:sweatshirt", 600}, {"top:turtleneck", 600}, {"top:flannel", 700}, {"top:cardigan", 700}, {"top:jersey", 700},
	{"top:vest", 800}, {"top:varsity", 900}, {"top:denim", 900}, {"top:padding", 1000}, {"top:leather", 1100}, {"top:coat", 1100},
	{"bottom:corduroy", 700}, {"bottom:checkpants", 700}, {"bottom:midiskirt", 700}, {"bottom:widedenim", 800}, {"bottom:bootcut", 800}, {"bottom:denimskirt", 800},
	{"bottom:doubleknee", 900}, {"bottom:camo", 900}, {"bottom:leatherskirt", 900},
	{"bottom:overall", 600}, {"bottom:jeans", 600}, {"bottom:joggers", 600}, {"bottom:slacks", 600},
	{"bottom:cargo", 700}, {"bottom:checkskirt", 700}, {"bottom:leatherpants", 900},
	{"held:icecream", 500}, {"held:lollipop", 500}, {"held:donut", 500}, {"held:fishbread", 500}, {"held:onigiri", 500},
	{"held:cup", 550}, {"held:balloon", 550}, {"held:flower", 550}, {"held:book", 550}, {"held:phone", 600},
	{"held:heart", 600}, {"held:gift", 600}, {"held:wand", 99999}, {"held:camera", 2000},
	{"home:frame", 500}, {"home:plant", 550}, {"home:rug", 600}, {"home:lamp", 600}, {"home:shelf", 800},
	{"home:clock", 600}, {"home:mirror", 700}, {"home:calendar", 550}, {"home:photos", 700}, {"home:garland", 600}, {"home:lights", 800}, {"home:pendant", 800},
	{"home:hanging", 700}, {"home:beanbag", 900}, {"home:turntable", 1100}, {"home:fishbowl", 1000}, {"home:easel", 900}, {"home:tree", 1200}, {"home:moon", 800},
	{"home:sofa", 1200}, {"home:tea", 900}, {"home:teddy", 700}, {"home:cat", 1000}, {"home:guitar", 900}, {"home:balloons", 600},
	{"home:candles", 600}, {"home:cacti", 600}, {"home:tulips", 650}, {"home:berryvase", 650}, {"home:snowglobe", 700}, {"home:luckycat", 700}, {"home:mushroom", 750}, {"home:lava", 750}, {"home:cassette", 800}, {"home:glassdome", 850}, {"home:musicbox", 900},
	{"home:books", 600}, {"home:lpbox", 700}, {"home:snowman", 700}, {"home:balloondog", 800}, {"home:chess", 800}, {"home:gumball", 850}, {"home:goose", 850}, {"home:heater", 900},
	{"home:plates", 650}, {"home:moons", 700}, {"home:quilt", 750}, {"home:map", 750}, {"home:board", 800}, {"home:sunmirror", 850},
	{"home:cutout", 600}, {"home:fruitart", 650}, {"home:lpframe", 750}, {"home:dart", 750}, {"home:wavymirror", 850}, {"home:cuckoo", 900}, {"home:neon", 950},
	{"home:starfall", 750}, {"home:mobile", 800}, {"home:paperlamp", 900}, {"home:petallamp", 1000}, {"home:disco", 1200}, {"home:chandelier", 1500},
	{"home:bouquet", 600}, {"home:cranes", 650}, {"home:windchime", 700}, {"home:dreamcatcher", 750}, {"home:birdcage", 900},
	{"home:coatrack", 700}, {"home:washi", 900}, {"home:kokeshi", 1000}, {"home:tuliplamp", 1100},
	{"home:longmirror", 900}, {"home:fridge", 1100}, {"home:cabinet", 1200}, {"home:longclock", 1300}, {"home:vending", 1500}, {"home:arcade", 1600},
	{"home:monstera", 650}, {"home:bigcactus", 700}, {"home:pampas", 800}, {"home:olive", 900}, {"home:giantflower", 1000},
	{"home:flowerrug", 700}, {"home:heartrug", 700}, {"home:checkrug", 800}, {"home:cloudrug", 800}, {"home:bearrug", 900},
	{"home:telescope", 1000}, {"home:retrotv", 1100}, {"home:armchair", 1200}, {"home:vanity", 1300}, {"home:popcorn", 1400}, {"home:bigbear", 1800},
	{"home:tent", 1100}, {"home:dachshund", 1300}, {"home:cafecart", 1400}, {"home:drums", 1500}, {"home:fireplace", 1600}, {"home:piano", 1800},
	{"wall:pink", 550}, {"wall:mint", 550}, {"wall:sky", 550}, {"wall:lavender", 550}, {"wall:butter", 550},
	{"pattern:dots", 600}, {"pattern:stripes", 600}, {"pattern:hearts", 700}, {"pattern:check", 700},
	{"floor:pink", 600}, {"floor:mint", 600}, {"floor:gray", 600}, {"floor:lavender", 600},
	{"curtain:sky", 500}, {"curtain:mint", 500}, {"curtain:butter", 500}, {"curtain:lavender", 500}, {"curtain:coral", 500}, {"curtain:white", 500},
}

type namedColor struct{ name, hex string }

// 옷 색 팔레트. 웹 options.ts의 CLOTH_COLOR_HEX와 같은 색이고, 이름은 색 상품 id에 쓴다.
var clothColors = []namedColor{
	{"white", "#ffffff"}, {"ivory", "#fff6ec"}, {"gray", "#b9bcc6"}, {"red", "#e8695a"}, {"orange", "#f5a55a"}, {"yellow", "#f6cf5f"}, {"green", "#9ccf9a"},
	{"mint", "#a8ddd0"}, {"sky", "#8fb4e3"}, {"blue", "#7f9ccb"}, {"navy", "#44567a"}, {"purple", "#b9a4e6"}, {"pink", "#f7b2c4"}, {"brown", "#b98a62"},
	{"beige", "#e0c9a6"}, {"khaki", "#8b8f64"}, {"wine", "#94495a"}, {"black", "#4a4b55"},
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
	{"glassescolor", "black", clothColors},
	{"topcolor", "white", clothColors},
	{"accent", "red", clothColors},
	{"bottomcolor", "blue", clothColors},
	{"shoes", "white", clothColors},
}

const colorPrice = 500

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
	"hat:none": true, "glasses:none": true, "glasses:round": true, "top:tee": true, "bottom:shorts": true, "bottom:pants": true, "bottom:skirt": true, "bottom:none": true, "held:none": true,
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

// glassesOf는 안경 값을 파츠 값으로 바꾼다. 안경을 쓰고 벗기만 하던 때 저장한 true는 동글 안경이고, false는 벗은 것이다.
func glassesOf(raw json.RawMessage) json.RawMessage {
	switch string(bytes.TrimSpace(raw)) {
	case "true":
		return json.RawMessage(`["round"]`)
	case "false":
		return json.RawMessage("null")
	}
	return raw
}

// wornColorsOf는 캐릭터가 쓰는 머리 색, 모자 색, 안경 색, 상의 색, 포인트 색, 하의 색, 신발 색을 색 상품 id로 뽑는다. 신발 색이 없으면 웹이 그리는 흰색으로 본다.
func wornColorsOf(raw json.RawMessage) ([]string, error) {
	var spec struct {
		Hair    []any           `json:"hair"`
		Hat     []any           `json:"hat"`
		Glasses json.RawMessage `json:"glasses"`
		Top     []any           `json:"top"`
		Bottom  []any           `json:"bottom"`
		Shoes   string          `json:"shoes"`
	}
	if err := json.Unmarshal(raw, &spec); err != nil {
		return nil, err
	}
	var glasses []any
	if len(spec.Glasses) > 0 {
		if err := json.Unmarshal(glassesOf(spec.Glasses), &glasses); err != nil {
			return nil, err
		}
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
	if name := colorAt(glasses, 0); name != "" && name != "none" {
		add("glassescolor", colorAt(glasses, 1))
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

func FindShopItem(id string) (shopItem, bool) {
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
	slots := []struct{ key, slot string }{{"hat", "hat"}, {"glasses", "glasses"}, {"top", "top"}, {"bottom", "bottom"}, {"left", "held"}, {"right", "held"}, {"both", "held"}}
	var items []string
	for _, s := range slots {
		part, ok := spec[s.key]
		if s.key == "glasses" {
			part = glassesOf(part)
		}
		if !ok || string(part) == "null" {
			continue
		}
		var values []any
		if err := json.Unmarshal(part, &values); err != nil || len(values) == 0 {
			return nil, fmt.Errorf("%s 값을 읽지 못했어요", s.key)
		}
		name, ok := values[0].(string)
		if !ok {
			return nil, fmt.Errorf("%s 이름이 문자열이 아니에요", s.key)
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

func ownedItemsOf(ctx context.Context, q core.RowsQueryer, userID string) (map[string]bool, error) {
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
func (a *Service) HandleBuyCharacterItem(w http.ResponseWriter, r *http.Request) error {
	var body struct {
		ID   string `json:"id"`
		Gift bool   `json:"gift"`
	}
	if err := httpx.ReadJSON(r, &body, 1<<10); err != nil {
		return err
	}
	item, ok := FindShopItem(body.ID)
	if !ok {
		return httpx.Error(http.StatusBadRequest, "상점에 없는 물건이에요")
	}
	ctx := r.Context()
	u := core.CurrentUser(r)
	tx, err := a.DB.Begin(ctx)
	if err != nil {
		return err
	}
	defer tx.Rollback(ctx)
	// 선물 사기와 같이 산 사람 행을 잠가서 두 번 눌러도 같은 실타래를 겹쳐 쓰지 않게 한다.
	if err := core.LockUser(ctx, tx, u.ID); err != nil {
		return err
	}
	points, err := core.PointsFor(ctx, tx, u.ID, item.Price)
	if err != nil {
		return err
	}
	partner, err := a.PartnerID(ctx, tx, u)
	if err != nil {
		return err
	}
	// 구매하기는 내가 키우는 상대 캐릭터의 옷장에 넣는다. 선물하기는 상대가 키우는 내 캐릭터의 옷장에 넣어서, 상대가 골라 입히게 한다.
	owner := partner
	if body.Gift {
		owner = u.ID
	}
	tag, err := tx.Exec(ctx, `insert into character_items (user_id, bought_by, item, price) values ($1, $2, $3, $4) on conflict (user_id, item) do nothing`,
		owner, u.ID, item.ID, item.Price)
	if err != nil {
		return err
	}
	if tag.RowsAffected() == 0 {
		if body.Gift {
			return httpx.Error(http.StatusConflict, "이미 받은 적이 있는 거라 선물할 수 없어요")
		}
		return httpx.Error(http.StatusConflict, "이미 갖고 있는 거예요")
	}
	// 담은 것을 하나씩 사므로, 받은 사람이 아직 열지 않은 선물이 이미 있으면 푸시는 다시 보내지 않는다.
	notify := false
	if body.Gift {
		if err := tx.QueryRow(ctx, `select not exists (select 1 from pet_item_gifts where from_user_id = $1 and to_user_id = $2 and seen_at is null)`,
			u.ID, partner).Scan(&notify); err != nil {
			return err
		}
		if _, err := tx.Exec(ctx, `insert into pet_item_gifts (from_user_id, to_user_id, item) values ($1, $2, $3)`, u.ID, partner, item.ID); err != nil {
			return err
		}
	}
	owned, err := ownedItemsOf(ctx, tx, partner)
	if err != nil {
		return err
	}
	if err := tx.Commit(ctx); err != nil {
		return err
	}
	if notify {
		a.NotifyPartner(u, core.PushNote{Kind: core.PushGift, Body: u.Nickname + "님이 연인 키우기 선물을 보냈어요", Path: "/gifts/pet", Thread: "gift"})
	}
	return httpx.WriteJSON(w, http.StatusOK, map[string]any{"points": points - item.Price, "owned": ownedList(owned)})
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
func (a *Service) HandlePutPartnerHome(w http.ResponseWriter, r *http.Request) error {
	var body struct {
		Home json.RawMessage `json:"home"`
	}
	if err := httpx.ReadJSON(r, &body, 4<<10); err != nil || !isCharacterObject(body.Home) {
		return httpx.Error(http.StatusBadRequest, "방을 읽지 못했어요")
	}
	ctx := r.Context()
	partner, err := a.PartnerID(ctx, a.DB, core.CurrentUser(r))
	if err != nil {
		return err
	}
	owned, err := ownedItemsOf(ctx, a.DB, partner)
	if err != nil {
		return err
	}
	if err := checkHomeItems(ctx, a.DB, partner, body.Home, owned); err != nil {
		return err
	}
	if _, err := a.DB.Exec(ctx, `update users set home = $2 where id = $1`, partner, []byte(body.Home)); err != nil {
		return err
	}
	return httpx.WriteJSON(w, http.StatusOK, map[string]json.RawMessage{"home": body.Home})
}

// checkHomeItems는 partner의 방에 놓으려는 것이 모두 기본값이거나 owned에 있거나 지금 놓여 있는 것인지 본다.
func checkHomeItems(ctx context.Context, q core.Queryer, partner string, home json.RawMessage, owned map[string]bool) error {
	placed, err := homeItemsOf(home)
	if err != nil {
		return httpx.Error(http.StatusBadRequest, "방을 읽지 못했어요")
	}
	// 예전 상대가 사 줬던 꾸미기가 남은 방도 다른 곳만 고쳐 저장할 수 있게, 지금 놓여 있는 것은 갖고 있지 않아도 둔다.
	var current json.RawMessage
	if err := q.QueryRow(ctx, `select home from users where id = $1`, partner).Scan(&current); err != nil {
		return err
	}
	allowed := maps.Clone(owned)
	if current != nil {
		if keep, err := homeItemsOf(current); err == nil {
			for _, id := range keep {
				allowed[id] = true
			}
		}
	}
	if missing := missingItemsOf(placed, allowed); len(missing) > 0 {
		return httpx.Error(http.StatusConflict, "아직 사지 않은 꾸미기가 있어요. 상점에서 먼저 사 주세요")
	}
	return nil
}

// checkoutItemsOf는 담은 상품 id를 상점 물건으로 바꾼다. 겹친 id는 한 번만 센다.
func checkoutItemsOf(ids []string) ([]shopItem, error) {
	if len(ids) == 0 {
		return nil, httpx.Error(http.StatusBadRequest, "담은 것이 없어요")
	}
	seen := map[string]bool{}
	var items []shopItem
	for _, id := range ids {
		if seen[id] {
			continue
		}
		seen[id] = true
		item, ok := FindShopItem(id)
		if !ok {
			return nil, httpx.Error(http.StatusBadRequest, "상점에 없는 물건이 있어요")
		}
		items = append(items, item)
	}
	return items, nil
}

// hasJSONValue는 빠졌거나 null인 값이 아닌지 본다.
func hasJSONValue(raw json.RawMessage) bool {
	trimmed := bytes.TrimSpace(raw)
	return len(trimmed) > 0 && string(trimmed) != "null"
}

// POST /api/pet/checkout — 상점에서 담은 것을 한 번에 산다. 실타래가 모자라거나 하나라도 사지 못하면 아무것도 사지 않는다.
// 구매하기는 내가 키우는 상대 캐릭터의 외형에 넣고, 같이 보낸 character와 home으로 바로 입히고 놓는다. 다른 기기에서 먼저 산 것은 값을 다시 받지 않는다.
// gift가 참이면 상대가 키우는 내 캐릭터의 외형에 넣고 선물로 알린다. 이미 받은 것이 하나라도 있으면 아무것도 사지 않는다.
// owned는 내가 키우는 상대 캐릭터의 것이고, mineOwned는 상대가 키우는 내 캐릭터의 것이다.
func (a *Service) HandlePetCheckout(w http.ResponseWriter, r *http.Request) error {
	var body struct {
		IDs       []string        `json:"ids"`
		Gift      bool            `json:"gift"`
		Character json.RawMessage `json:"character"`
		Home      json.RawMessage `json:"home"`
	}
	if err := httpx.ReadJSON(r, &body, 16<<10); err != nil {
		return httpx.Error(http.StatusBadRequest, "담은 것을 읽지 못했어요")
	}
	items, err := checkoutItemsOf(body.IDs)
	if err != nil {
		return err
	}
	wears := !body.Gift && hasJSONValue(body.Character)
	places := !body.Gift && hasJSONValue(body.Home)
	if wears && !isCharacterObject(body.Character) {
		return httpx.Error(http.StatusBadRequest, "캐릭터를 읽지 못했어요")
	}
	if places && !isCharacterObject(body.Home) {
		return httpx.Error(http.StatusBadRequest, "방을 읽지 못했어요")
	}
	ctx := r.Context()
	u := core.CurrentUser(r)
	tx, err := a.DB.Begin(ctx)
	if err != nil {
		return err
	}
	defer tx.Rollback(ctx)
	// 하나씩 살 때와 같이 산 사람 행을 잠가서 두 번 눌러도 같은 실타래를 겹쳐 쓰지 않게 한다.
	if err := core.LockUser(ctx, tx, u.ID); err != nil {
		return err
	}
	partner, err := a.PartnerID(ctx, tx, u)
	if err != nil {
		return err
	}
	owner := partner
	if body.Gift {
		owner = u.ID
	}
	owned, err := ownedItemsOf(ctx, tx, owner)
	if err != nil {
		return err
	}
	var toBuy []shopItem
	total := 0
	for _, item := range items {
		if !owned[item.ID] {
			toBuy = append(toBuy, item)
			total += item.Price
			continue
		}
		if body.Gift {
			return httpx.Error(http.StatusConflict, "이미 받은 적이 있는 것이 있어서 선물할 수 없어요")
		}
	}
	points, err := core.PointsFor(ctx, tx, u.ID, total)
	if err != nil {
		return err
	}
	charged, bought := 0, 0
	for _, item := range toBuy {
		tag, err := tx.Exec(ctx, `insert into character_items (user_id, bought_by, item, price) values ($1, $2, $3, $4) on conflict (user_id, item) do nothing`,
			owner, u.ID, item.ID, item.Price)
		if err != nil {
			return err
		}
		// 상대가 그 사이 같은 것을 선물해서 이미 들어 있으면 값을 받지 않는다. 선물은 이미 받은 것이라 통째로 되돌린다.
		if tag.RowsAffected() == 0 {
			if body.Gift {
				return httpx.Error(http.StatusConflict, "이미 받은 적이 있는 것이 있어서 선물할 수 없어요")
			}
			continue
		}
		owned[item.ID] = true
		charged += item.Price
		bought++
	}
	notify := false
	if body.Gift {
		// 받은 사람이 아직 열지 않은 선물이 이미 있으면 푸시는 다시 보내지 않는다.
		if err := tx.QueryRow(ctx, `select not exists (select 1 from pet_item_gifts where from_user_id = $1 and to_user_id = $2 and seen_at is null)`,
			u.ID, partner).Scan(&notify); err != nil {
			return err
		}
		for _, item := range toBuy {
			if _, err := tx.Exec(ctx, `insert into pet_item_gifts (from_user_id, to_user_id, item) values ($1, $2, $3)`, u.ID, partner, item.ID); err != nil {
				return err
			}
		}
	}
	if wears {
		if err := checkCharacterItems(ctx, tx, partner, body.Character, owned); err != nil {
			return err
		}
		if _, err := tx.Exec(ctx, `update users set character = $2 where id = $1`, partner, []byte(body.Character)); err != nil {
			return err
		}
	}
	if places {
		if err := checkHomeItems(ctx, tx, partner, body.Home, owned); err != nil {
			return err
		}
		if _, err := tx.Exec(ctx, `update users set home = $2 where id = $1`, partner, []byte(body.Home)); err != nil {
			return err
		}
	}
	partnerOwned, mineOwned := owned, owned
	if body.Gift {
		partnerOwned, err = ownedItemsOf(ctx, tx, partner)
	} else {
		mineOwned, err = ownedItemsOf(ctx, tx, u.ID)
	}
	if err != nil {
		return err
	}
	if err := tx.Commit(ctx); err != nil {
		return err
	}
	if notify {
		a.NotifyPartner(u, core.PushNote{Kind: core.PushGift, Body: u.Nickname + "님이 연인 키우기 선물을 보냈어요", Path: "/gifts/pet", Thread: "gift"})
	}
	result := map[string]any{"points": points - charged, "bought": bought, "owned": ownedList(partnerOwned), "mineOwned": ownedList(mineOwned)}
	if wears {
		result["character"] = body.Character
	}
	if places {
		result["home"] = body.Home
	}
	return httpx.WriteJSON(w, http.StatusOK, result)
}

// 받은 사람이 아직 열어 보지 않은 연인 키우기 선물 하나. item은 상품 id(예: hat:catears)다.
type PetItemGift struct {
	ID        string    `json:"id"`
	Item      string    `json:"item"`
	CreatedAt time.Time `json:"createdAt"`
}
