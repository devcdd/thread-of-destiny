package pet

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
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
	// 알림 문장에 넣는 이름. 웹 이름표와 같은지는 웹 wardrobe.test.ts가 본다. 색 상품은 이름이 없다.
	Name string `json:"-"`
}

// 상점 화면은 칸마다 이 순서대로 보여 주고, 가구는 웹 home.ts의 자리별로 나눠 보여 준다. 가장 싼 값은 500이다.
var shopCatalog = []shopItem{
	{"hat:flower", 500, "꽃 핀"}, {"hat:sprout", 500, "새싹"}, {"hat:ribbon", 550, "리본"}, {"hat:cap", 550, "야구 모자"}, {"hat:beanie", 550, "비니"}, {"hat:bucket", 550, "벙거지"},
	{"hat:beret", 600, "베레모"}, {"hat:straw", 600, "밀짚모자"}, {"hat:party", 600, "고깔"}, {"hat:catears", 800, "고양이 귀"}, {"hat:bunny", 800, "토끼 귀"}, {"hat:headphones", 800, "헤드폰"},
	{"hat:crown", 1000, "왕관"}, {"hat:bearhood", 1200, "곰돌이 후드"},
	{"glasses:horn", 600, "뿔테 안경"}, {"glasses:slim", 600, "슬림 안경"}, {"glasses:oval", 600, "오벌 안경"}, {"glasses:metal", 700, "메탈 안경"}, {"glasses:clear", 700, "투명 뿔테"}, {"glasses:browline", 700, "하금테 안경"}, {"glasses:cateye", 700, "캣아이 안경"},
	{"glasses:square", 800, "사각 선글라스"}, {"glasses:slimsun", 800, "슬림 선글라스"}, {"glasses:ovalsun", 800, "오벌 선글라스"}, {"glasses:aviator", 900, "보잉 선글라스"}, {"glasses:tint", 900, "틴트 선글라스"}, {"glasses:heart", 900, "하트 선글라스"},
	{"glasses:goggle", 1000, "고글 선글라스"}, {"glasses:petal", 1000, "꽃 선글라스"},
	{"top:rugby", 700, "럭비 티"}, {"top:nordic", 800, "노르딕 니트"}, {"top:ziphood", 800, "후드 집업"}, {"top:wind", 800, "바람막이"}, {"top:fleece", 900, "플리스"}, {"top:puffervest", 900, "패딩 조끼"},
	{"top:worker", 1000, "워크 자켓"}, {"top:tweed", 1000, "트위드 자켓"}, {"top:peplum", 1000, "페플럼 자켓"}, {"top:blazer", 1100, "테일러드 자켓"}, {"top:shearling", 1200, "무스탕"}, {"top:fur", 1200, "퍼 자켓"},
	{"top:duffle", 1200, "더플코트"}, {"top:trench", 1300, "트렌치코트"}, {"top:doublecoat", 1300, "더블 코트"}, {"top:asym", 1500, "언밸런스 코트"},
	{"top:stripe", 550, "줄무늬 티"}, {"top:long", 550, "긴팔"}, {"top:hoodie", 700, "후드"}, {"top:shirt", 700, "셔츠"}, {"top:sweater", 700, "스웨터"},
	{"top:raincoat", 1200, "우비"}, {"top:sailor", 900, "세일러"}, {"top:dress", 900, "원피스"},
	{"top:tank", 550, "민소매"}, {"top:sweatshirt", 600, "맨투맨"}, {"top:turtleneck", 600, "목폴라"}, {"top:flannel", 700, "체크 셔츠"}, {"top:cardigan", 700, "가디건"}, {"top:jersey", 700, "져지"},
	{"top:vest", 800, "니트 조끼"}, {"top:varsity", 900, "야구 점퍼"}, {"top:denim", 900, "청자켓"}, {"top:padding", 1000, "패딩"}, {"top:leather", 1100, "가죽 자켓"}, {"top:coat", 1100, "코트"},
	{"bottom:corduroy", 700, "골덴 바지"}, {"bottom:checkpants", 700, "체크 바지"}, {"bottom:midiskirt", 700, "미디 치마"}, {"bottom:widedenim", 800, "와이드 데님"}, {"bottom:bootcut", 800, "부츠컷"}, {"bottom:denimskirt", 800, "데님 롱치마"},
	{"bottom:doubleknee", 900, "더블니 바지"}, {"bottom:camo", 900, "카모 바지"}, {"bottom:leatherskirt", 900, "가죽 치마"},
	{"bottom:overall", 600, "멜빵"}, {"bottom:jeans", 600, "청바지"}, {"bottom:joggers", 600, "츄리닝 바지"}, {"bottom:slacks", 600, "슬랙스"},
	{"bottom:cargo", 700, "카고 바지"}, {"bottom:checkskirt", 700, "체크 치마"}, {"bottom:leatherpants", 900, "가죽 바지"},
	{"held:icecream", 500, "아이스크림"}, {"held:lollipop", 500, "막대사탕"}, {"held:donut", 500, "도넛"}, {"held:fishbread", 500, "붕어빵"}, {"held:onigiri", 500, "주먹밥"},
	{"held:cup", 550, "버블티"}, {"held:balloon", 550, "풍선"}, {"held:flower", 550, "꽃 한 송이"}, {"held:book", 550, "책"}, {"held:phone", 600, "휴대폰"},
	{"held:heart", 600, "하트"}, {"held:gift", 600, "선물 상자"}, {"held:wand", 99999, "요술봉"}, {"held:camera", 2000, "카메라"},
	{"home:frame", 500, "하트 액자"}, {"home:plant", 550, "화분"}, {"home:rug", 600, "동그란 러그"}, {"home:lamp", 600, "스탠드"}, {"home:shelf", 800, "책장"},
	{"home:clock", 600, "벽시계"}, {"home:mirror", 700, "동그란 거울"}, {"home:calendar", 550, "기념일 달력"}, {"home:photos", 700, "폴라로이드 줄"}, {"home:garland", 600, "가랜드"}, {"home:lights", 800, "알전구"}, {"home:pendant", 800, "펜던트 조명"},
	{"home:hanging", 700, "행잉 플랜트"}, {"home:beanbag", 900, "빈백"}, {"home:turntable", 1100, "턴테이블"}, {"home:fishbowl", 1000, "어항"}, {"home:easel", 900, "이젤"}, {"home:tree", 1200, "크리스마스 트리"}, {"home:moon", 800, "달 무드등"},
	{"home:sofa", 1200, "2인 소파"}, {"home:tea", 900, "티 테이블"}, {"home:teddy", 700, "곰인형"}, {"home:cat", 1000, "고양이 방석"}, {"home:guitar", 900, "기타"}, {"home:balloons", 600, "풍선 다발"},
	{"home:candles", 600, "캔들 세 개"}, {"home:cacti", 600, "꼬마 선인장"}, {"home:tulips", 650, "튤립 화병"}, {"home:berryvase", 650, "딸기 화병"}, {"home:snowglobe", 700, "스노우볼"}, {"home:luckycat", 700, "복고양이"}, {"home:mushroom", 750, "버섯 조명"}, {"home:lava", 750, "라바 램프"}, {"home:cassette", 800, "빨간 카세트"}, {"home:glassdome", 850, "유리 돔 장미"}, {"home:musicbox", 900, "회전목마 오르골"},
	{"home:books", 600, "책 더미"}, {"home:lpbox", 700, "LP 상자"}, {"home:snowman", 700, "눈사람"}, {"home:balloondog", 800, "풍선 강아지"}, {"home:chess", 800, "체스 테이블"}, {"home:gumball", 850, "검볼 머신"}, {"home:goose", 850, "거위 무드등"}, {"home:heater", 900, "미니 난로"},
	{"home:plates", 650, "장식 접시"}, {"home:moons", 700, "달 장식"}, {"home:quilt", 750, "하트 퀼트"}, {"home:map", 750, "여행 지도"}, {"home:board", 800, "스케이트보드"}, {"home:sunmirror", 850, "태양 거울"},
	{"home:cutout", 600, "아치 포스터"}, {"home:fruitart", 650, "과일 그림"}, {"home:lpframe", 750, "LP 액자"}, {"home:dart", 750, "다트판"}, {"home:wavymirror", 850, "물결 거울"}, {"home:cuckoo", 900, "뻐꾸기시계"}, {"home:neon", 950, "네온 하트"},
	{"home:starfall", 750, "별 모빌"}, {"home:mobile", 800, "모빌"}, {"home:paperlamp", 900, "한지 등"}, {"home:petallamp", 1000, "꽃잎 조명"}, {"home:disco", 1200, "미러볼"}, {"home:chandelier", 1500, "샹들리에"},
	{"home:bouquet", 600, "말린 꽃다발"}, {"home:cranes", 650, "종이학 줄"}, {"home:windchime", 700, "물고기 풍경"}, {"home:dreamcatcher", 750, "드림캐처"}, {"home:birdcage", 900, "새장"},
	{"home:coatrack", 700, "옷걸이"}, {"home:washi", 900, "한지 스탠드"}, {"home:kokeshi", 1000, "인형 스탠드"}, {"home:tuliplamp", 1100, "튤립 스탠드"},
	{"home:longmirror", 900, "전신 거울"}, {"home:fridge", 1100, "레트로 냉장고"}, {"home:cabinet", 1200, "유리 진열장"}, {"home:longclock", 1300, "괘종시계"}, {"home:vending", 1500, "음료 자판기"}, {"home:arcade", 1600, "오락기"},
	{"home:monstera", 650, "몬스테라"}, {"home:bigcactus", 700, "큰 선인장"}, {"home:pampas", 800, "크롬 화병"}, {"home:olive", 900, "올리브 나무"}, {"home:giantflower", 1000, "대형 꽃 조각"},
	{"home:flowerrug", 700, "꽃 러그"}, {"home:heartrug", 700, "하트 러그"}, {"home:checkrug", 800, "체커보드 러그"}, {"home:cloudrug", 800, "구름 러그"}, {"home:bearrug", 900, "곰돌이 러그"},
	{"home:telescope", 1000, "망원경"}, {"home:retrotv", 1100, "레트로 TV"}, {"home:armchair", 1200, "체크 안락의자"}, {"home:vanity", 1300, "전구 화장대"}, {"home:popcorn", 1400, "팝콘 기계"}, {"home:bigbear", 1800, "대형 곰 피규어"},
	{"home:tent", 1100, "티피 텐트"}, {"home:dachshund", 1300, "닥스훈트"}, {"home:cafecart", 1400, "홈카페 수레"}, {"home:drums", 1500, "드럼"}, {"home:fireplace", 1600, "벽난로"}, {"home:piano", 1800, "피아노"},
	{"wall:pink", 550, "분홍 벽지"}, {"wall:mint", 550, "민트 벽지"}, {"wall:sky", 550, "하늘 벽지"}, {"wall:lavender", 550, "라벤더 벽지"}, {"wall:butter", 550, "버터 벽지"},
	{"pattern:dots", 600, "물방울 무늬"}, {"pattern:stripes", 600, "줄무늬"}, {"pattern:hearts", 700, "하트 무늬"}, {"pattern:check", 700, "체크 무늬"},
	{"floor:pink", 600, "분홍 타일"}, {"floor:mint", 600, "민트 장판"}, {"floor:gray", 600, "회색 카펫"}, {"floor:lavender", 600, "보라 카펫"},
	{"curtain:sky", 500, "하늘 커튼"}, {"curtain:mint", 500, "민트 커튼"}, {"curtain:butter", 500, "노랑 커튼"}, {"curtain:lavender", 500, "보라 커튼"}, {"curtain:coral", 500, "빨강 커튼"}, {"curtain:white", 500, "하얀 커튼"},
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
				shopCatalog = append(shopCatalog, shopItem{ID: c.slot + ":" + color.name, Price: colorPrice})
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
		if err := a.Chat.AddGiftCard(ctx, tx, u, []string{item.ID}, ""); err != nil {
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
		a.NotifyPartner(u, core.PushNote{Kind: core.PushGift, Body: petGiftMessage(u.Nickname, []shopItem{item}), Path: "/gifts/pet", Thread: "gift"})
	}
	return httpx.WriteJSON(w, http.StatusOK, map[string]any{"points": points - item.Price, "owned": ownedList(owned)})
}

// petGiftMessage는 선물 알림 문장이다. 받는 사람이 앱을 열면 뜨는 팝업(웹 GiftWatcher.tsx)과 같은 말을 쓴다.
func petGiftMessage(nickname string, items []shopItem) string {
	if items[0].Name == "" {
		return nickname + "님이 연인 키우기 선물을 보냈어요"
	}
	return nickname + "님이 " + core.Josa(titleOf(items), "을", "를") + " 선물했어요"
}

// titleOf는 여러 상품을 "트렌치코트 외 2개"처럼 첫 상품으로 묶어 부른다.
func titleOf(items []shopItem) string {
	if len(items) == 1 {
		return items[0].Name
	}
	return fmt.Sprintf("%s 외 %d개", items[0].Name, len(items)-1)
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
// 벽지와 바닥 같은 값은 화면이 그릴 때 다시 거른다. homeItems는 놓은 가구 전부의 좌표이고, 좌표를 모르는 예전 화면은 보내지 않는다.
// 답의 homeItems가 없으면 좌표를 모르는 서버라서, 화면은 자유 배치가 저장되지 않은 것으로 본다.
func (a *Service) HandlePutPartnerHome(w http.ResponseWriter, r *http.Request) error {
	var body struct {
		Home      json.RawMessage `json:"home"`
		HomeItems []homeItem      `json:"homeItems"`
	}
	if err := httpx.ReadJSON(r, &body, 20<<10); err != nil || !isCharacterObject(body.Home) {
		return httpx.Error(http.StatusBadRequest, "방을 읽지 못했어요")
	}
	after, err := a.decoratePartner(r, decoration{home: body.Home, homeItems: body.HomeItems})
	if err != nil {
		return err
	}
	return httpx.WriteJSON(w, http.StatusOK, map[string]any{"home": body.Home, "homeItems": after.homeItems})
}

// checkHomeItems는 partner의 방에 놓으려는 것이 모두 기본값이거나 owned에 있거나 지금 놓여 있는 것인지 본다.
func checkHomeItems(ctx context.Context, q core.Queryer, partner string, home json.RawMessage, owned map[string]bool) error {
	placed, err := homeItemsOf(home)
	if err != nil {
		return httpx.Error(http.StatusBadRequest, "방을 읽지 못했어요")
	}
	var now decoration
	var layout *homeLayout
	if err := q.QueryRow(ctx, `select home, home_items from users where id = $1`, partner).Scan(&now.home, &layout); err != nil {
		return err
	}
	now.homeItems = layout.shownIn(now.home, owned)
	if missing := missingItemsOf(placed, placeableIn(now, owned)); len(missing) > 0 {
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
// 구매하기는 내가 키우는 상대 캐릭터의 외형에 넣고, 같이 보낸 character와 home, homeItems로 바로 입히고 놓는다. 다른 기기에서 먼저 산 것은 값을 다시 받지 않는다.
// gift가 참이면 상대가 키우는 내 캐릭터의 외형에 넣고 선물로 알린다. 이미 받은 것이 하나라도 있으면 아무것도 사지 않는다.
// owned는 내가 키우는 상대 캐릭터의 것이고, mineOwned는 상대가 키우는 내 캐릭터의 것이다.
func (a *Service) HandlePetCheckout(w http.ResponseWriter, r *http.Request) error {
	var body struct {
		IDs       []string        `json:"ids"`
		Gift      bool            `json:"gift"`
		Character json.RawMessage `json:"character"`
		Home      json.RawMessage `json:"home"`
		HomeItems []homeItem      `json:"homeItems"`
	}
	if err := httpx.ReadJSON(r, &body, 32<<10); err != nil {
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
	// homeItems만 오면 어느 방에 놓은 것인지 몰라서 저장하지 못한다. 버리면 산 뒤에 배치가 사라진 것을 화면이 모른다.
	if places && !isCharacterObject(body.Home) || !body.Gift && !places && body.HomeItems != nil {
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
	if err := lockCouple(ctx, tx, *u.CoupleID); err != nil {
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
	charged := 0
	var bought []shopItem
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
		bought = append(bought, item)
	}
	notify := false
	if body.Gift {
		// 받은 사람이 아직 열지 않은 선물이 이미 있으면 푸시는 다시 보내지 않는다.
		if err := tx.QueryRow(ctx, `select not exists (select 1 from pet_item_gifts where from_user_id = $1 and to_user_id = $2 and seen_at is null)`,
			u.ID, partner).Scan(&notify); err != nil {
			return err
		}
		ids := make([]string, 0, len(toBuy))
		for _, item := range toBuy {
			if _, err := tx.Exec(ctx, `insert into pet_item_gifts (from_user_id, to_user_id, item) values ($1, $2, $3)`, u.ID, partner, item.ID); err != nil {
				return err
			}
			ids = append(ids, item.ID)
		}
		if err := a.Chat.AddGiftCard(ctx, tx, u, ids, ""); err != nil {
			return err
		}
	}
	var next decoration
	if wears {
		next.character = body.Character
	}
	if places {
		next.home, next.homeItems = body.Home, body.HomeItems
	}
	var after decoration
	var made *makeover
	if wears || places {
		if after, made, err = a.decorate(ctx, tx, partner, next, owned, bought); err != nil {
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
		a.NotifyPartner(u, core.PushNote{Kind: core.PushGift, Body: petGiftMessage(u.Nickname, toBuy), Path: "/gifts/pet", Thread: "gift"})
	}
	a.tellMakeover(ctx, u, made)
	result := map[string]any{"points": points - charged, "bought": len(bought), "owned": ownedList(partnerOwned), "mineOwned": ownedList(mineOwned)}
	if wears {
		result["character"] = body.Character
	}
	if places {
		result["home"], result["homeItems"] = body.Home, after.homeItems
	}
	return httpx.WriteJSON(w, http.StatusOK, result)
}

// 받은 사람이 아직 열어 보지 않은 연인 키우기 선물 하나. item은 상품 id(예: hat:catears)다.
type PetItemGift struct {
	ID        string    `json:"id"`
	Item      string    `json:"item"`
	CreatedAt time.Time `json:"createdAt"`
}
