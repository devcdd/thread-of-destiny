package pet

import (
	"context"
	"encoding/json"
	"fmt"
	"net/http"
	"slices"
	"strings"
	"testing"

	"thread-of-destiny/server/internal/core"
)

// testRoom은 화면이 읽는 방이다. HomeItems는 필드가 빠진 것과 null을 가리려고 그대로 둔다.
type testRoom struct {
	Home      json.RawMessage `json:"home"`
	HomeItems json.RawMessage `json:"homeItems"`
}

func (r testRoom) names(t *testing.T) []string {
	t.Helper()
	var items []homeItem
	if err := json.Unmarshal(r.HomeItems, &items); err != nil {
		t.Fatalf("homeItems가 없습니다: %q %v", r.HomeItems, err)
	}
	names := []string{}
	for _, item := range items {
		names = append(names, item.Name)
	}
	return names
}

// roomsOf는 GET /api/pet을 u로 불러 u가 꾸미는 상대의 방과 u의 방을 준다.
func roomsOf(t *testing.T, a *Service, u core.User) (partner, mine testRoom) {
	t.Helper()
	got := decodeOK[struct {
		testRoom
		Mine testRoom `json:"mine"`
	}](t, call(a.HandleGetPet, u, ""))
	return got.testRoom, got.Mine
}

func putHome(t *testing.T, a *Service, u core.User, body string) testRoom {
	t.Helper()
	return decodeOK[testRoom](t, call(a.HandlePutPartnerHome, u, body))
}

func homeWith(furniture ...string) string {
	names, _ := json.Marshal(append([]string{}, furniture...))
	return `{"wall":"cream","pattern":"none","floor":"wood","curtain":"pink","furniture":` + string(names) + `}`
}

// at은 이름마다 다른 자리를 준다. 자리가 바뀌거나 섞이면 알 수 있다.
func at(names ...string) string {
	items := []homeItem{}
	for i, name := range names {
		items = append(items, homeItem{Name: name, X: 100 + i, Y: 210 + i, Flipped: i%2 == 1})
	}
	raw, _ := json.Marshal(items)
	return string(raw)
}

func freeHome(furniture []string, placed ...string) string {
	return `{"home":` + homeWith(furniture...) + `,"homeItems":` + at(placed...) + `}`
}

// savedHome은 DB에 있는 그대로의 방과, 그 줄을 마지막으로 고친 트랜잭션 번호다.
func savedHome(t *testing.T, a *Service, owner core.User) (home, items, xmin string) {
	t.Helper()
	if err := a.DB.QueryRow(context.Background(), `select coalesce(home::text, ''), coalesce(home_items::text, ''), xmin::text from users where id = $1`, owner.ID).Scan(&home, &items, &xmin); err != nil {
		t.Fatal(err)
	}
	return home, items, xmin
}

func wantNames(t *testing.T, what string, got []string, want ...string) {
	t.Helper()
	if !slices.Equal(got, want) {
		t.Fatalf("%s: %v, 기대 %v", what, got, want)
	}
}

// 새로 이어진 두 사람은 가구가 하나도 없는 방에서 시작한다. 화면은 homeItems가 있는 것만 보고 좌표를 아는 서버인지 안다.
func TestNewCoupleHasEmptyHome(t *testing.T) {
	a := newDBApp(t)
	me, _ := newTestCouple(t, a)
	partner, mine := roomsOf(t, a, me)
	for whose, room := range map[string]testRoom{"상대": partner, "나": mine} {
		if string(room.Home) != "null" || string(room.HomeItems) != "null" {
			t.Fatalf("%s의 방: home %q, homeItems %q", whose, room.Home, room.HomeItems)
		}
	}
	for id := range freeItems {
		if strings.HasPrefix(id, "home:") {
			t.Fatalf("산 기록이 없는 기본 가구가 생겼습니다: %s", id)
		}
	}
	saved := putHome(t, a, me, freeHome(nil))
	if string(saved.HomeItems) != "[]" {
		t.Fatalf("빈 방도 자유 배치로 저장되어야 합니다: %q", saved.HomeItems)
	}
}

// 좌표를 모르는 화면이 저장하는 길은 home_items가 생기기 전과 같아야 한다.
func TestOldHomeSaveLeavesHomeItems(t *testing.T) {
	a := newDBApp(t)
	ctx := context.Background()
	me, partner := newTestCouple(t, a)
	ownItem(t, a, partner, me, "home:sofa", "home:shelf", "home:arcade", "wall:pink")
	const old = `{"wall":"pink","pattern":"none","floor":"wood","curtain":"pink","furniture":["sofa","shelf"]}`

	check := func(when string) {
		t.Helper()
		_, itemsBefore, _ := savedHome(t, a, partner)
		saved := putHome(t, a, me, `{"home":`+old+`}`)
		if string(saved.Home) != old {
			t.Fatalf("%s: 답의 home = %s", when, saved.Home)
		}
		home, items, _ := savedHome(t, a, partner)
		if !isSameJSON([]byte(home), []byte(old)) {
			t.Fatalf("%s: 저장한 home = %s", when, home)
		}
		if items != itemsBefore {
			t.Fatalf("%s: home_items를 건드렸습니다: %s, 전에는 %s", when, items, itemsBefore)
		}
		if room, _ := roomsOf(t, a, me); !isSameJSON(room.Home, []byte(old)) {
			t.Fatalf("%s: 읽은 home = %s", when, room.Home)
		}
	}
	check("자유 배치로 저장한 적이 없을 때")
	if _, items, _ := savedHome(t, a, partner); items != "" {
		t.Fatalf("home_items가 생겼습니다: %s", items)
	}
	putHome(t, a, me, freeHome([]string{"arcade", "sofa"}, "shelf", "arcade", "sofa"))
	check("자유 배치로 저장한 뒤")

	// home_items가 있어도 막는 것과 오류 문구는 같다.
	for body, want := range map[string]struct {
		code int
		text string
	}{
		`{"home":{"furniture":["teddy"]}}`: {http.StatusConflict, "아직 사지 않은 꾸미기가 있어요. 상점에서 먼저 사 주세요"},
		`{"home":[]}`:                      {http.StatusBadRequest, "방을 읽지 못했어요"},
		`{}`:                               {http.StatusBadRequest, "방을 읽지 못했어요"},
		`{"home":{"wall":"` + strings.Repeat("a", characterMaxBytes) + `"}}`: {http.StatusBadRequest, "방을 읽지 못했어요"},
	} {
		if rec := call(a.HandlePutPartnerHome, me, body); rec.Code != want.code || !strings.Contains(rec.Body.String(), want.text) {
			t.Errorf("%.60s: %d %s", body, rec.Code, rec.Body)
		}
	}
	var n int
	if err := a.DB.QueryRow(ctx, `select count(*) from users where home_items is not null`).Scan(&n); err != nil || n != 1 {
		t.Fatalf("home_items가 있는 사람 = %d %v", n, err)
	}
}

func TestHomeItemsReachBothScreens(t *testing.T) {
	a := newDBApp(t)
	me, partner := newTestCouple(t, a)
	ownItem(t, a, partner, me, "home:shelf", "home:arcade", "home:sofa")
	// 책장과 오락기는 예전 화면에서 같은 자리라 home에는 하나만 온다.
	saved := putHome(t, a, me, freeHome([]string{"arcade", "sofa"}, "shelf", "arcade", "sofa"))
	want := `[{"name":"shelf","x":100,"y":210,"flip":false},{"name":"arcade","x":101,"y":211,"flip":true},{"name":"sofa","x":102,"y":212,"flip":false}]`
	seenByMe, _ := roomsOf(t, a, me)
	_, seenByOwner := roomsOf(t, a, partner)
	for where, room := range map[string]testRoom{"저장한 답": saved, "꾸민 사람": seenByMe, "캐릭터 주인": seenByOwner} {
		if string(room.HomeItems) != want || !isSameJSON(room.Home, []byte(homeWith("arcade", "sofa"))) {
			t.Errorf("%s: home %s, homeItems %s", where, room.Home, room.HomeItems)
		}
	}
	if _, items, _ := savedHome(t, a, partner); !isSameJSON([]byte(items), []byte(`{"items":`+want+`,"base":["arcade","sofa"]}`)) {
		t.Fatalf("저장한 home_items = %s", items)
	}
}

// 예전 화면이나 되돌린 서버가 home만 고친 것을 읽을 때 맞춘다. 읽는 길은 DB를 고치지 않는다.
func TestHomeItemsFollowOldScreen(t *testing.T) {
	a := newDBApp(t)
	me, partner := newTestCouple(t, a)
	ownItem(t, a, partner, me, "home:shelf", "home:arcade", "home:sofa", "home:lamp", "home:fridge")
	putHome(t, a, me, freeHome([]string{"arcade", "sofa", "lamp"}, "shelf", "arcade", "sofa", "lamp"))
	_, itemsBefore, _ := savedHome(t, a, partner)

	// 소파를 치우고, 오락기 자리에 냉장고를 놓았다. 예전 화면에 안 보이던 책장은 남고, 냉장고는 좌표가 없어서 화면이 자리를 정한다.
	saved := putHome(t, a, me, `{"home":`+homeWith("lamp", "fridge")+`}`)
	wantNames(t, "저장한 답", saved.names(t), "shelf", "lamp")

	home, items, xmin := savedHome(t, a, partner)
	room, _ := roomsOf(t, a, me)
	_, owners := roomsOf(t, a, partner)
	wantNames(t, "꾸민 사람", room.names(t), "shelf", "lamp")
	wantNames(t, "캐릭터 주인", owners.names(t), "shelf", "lamp")
	homeAfter, itemsAfter, xminAfter := savedHome(t, a, partner)
	if homeAfter != home || itemsAfter != items || xminAfter != xmin {
		t.Fatalf("읽기만 했는데 users 줄이 바뀌었습니다: xmin %s → %s", xmin, xminAfter)
	}
	if itemsAfter != itemsBefore {
		t.Fatalf("걸러 낸 좌표도 남아야 합니다: %s", itemsAfter)
	}

	// 예전 화면에서 소파를 다시 놓으면 두었던 자리로 돌아온다.
	saved = putHome(t, a, me, `{"home":`+homeWith("lamp", "sofa")+`}`)
	wantNames(t, "다시 놓은 뒤", saved.names(t), "shelf", "sofa", "lamp")
}

func TestHomeItemsNeedHome(t *testing.T) {
	a := newDBApp(t)
	ctx := context.Background()
	me, partner := newTestCouple(t, a)
	ownItem(t, a, partner, me, "home:shelf", "home:arcade")
	putHome(t, a, me, freeHome([]string{"arcade"}, "shelf", "arcade"))

	// home_items를 모르는 서버로 되돌린 사이에 커플이 풀리면 home과 옷장만 비고 좌표는 남는다.
	for _, step := range []string{`update users set home = null where id = $1`, `delete from character_items where user_id = $1`} {
		if _, err := a.DB.Exec(ctx, step, partner.ID); err != nil {
			t.Fatal(err)
		}
	}
	if room, _ := roomsOf(t, a, me); string(room.HomeItems) != "null" {
		t.Fatalf("home이 없으면 homeItems도 없어야 합니다: %s", room.HomeItems)
	}
	// 새 상대가 예전 화면으로 다시 꾸며도, 옷장에 없는 책장이 나타나지 않는다.
	ownItem(t, a, partner, me, "home:sofa")
	saved := putHome(t, a, me, `{"home":`+homeWith("sofa")+`}`)
	wantNames(t, "새로 꾸민 방", saved.names(t))
}

// 예전 상대가 사 줘서 옷장에는 없고 방에만 놓인 가구도 자유 배치에서 그대로 쓴다.
func TestHomeItemsKeepUnownedFurniture(t *testing.T) {
	a := newDBApp(t)
	me, partner := newTestCouple(t, a)
	ownItem(t, a, partner, me, "home:arcade")
	if _, err := a.DB.Exec(context.Background(), `update users set home = $2 where id = $1`, partner.ID, homeWith("shelf")); err != nil {
		t.Fatal(err)
	}
	// 책장이 같은 자리의 오락기에 밀려 home에서 빠져도 숨기지 않는다.
	saved := putHome(t, a, me, freeHome([]string{"arcade"}, "shelf", "arcade"))
	wantNames(t, "저장한 답", saved.names(t), "shelf", "arcade")
	room, _ := roomsOf(t, a, me)
	wantNames(t, "다시 읽은 방", room.names(t), "shelf", "arcade")
	// 그 책장을 옮겨서 home에 다시 와도 막지 않는다.
	saved = putHome(t, a, me, freeHome([]string{"shelf"}, "arcade", "shelf"))
	wantNames(t, "옮긴 뒤", saved.names(t), "arcade", "shelf")
	// 치운 뒤에는 옷장에 없어서 다시 놓지 못한다.
	putHome(t, a, me, freeHome([]string{"arcade"}, "arcade"))
	if rec := call(a.HandlePutPartnerHome, me, freeHome([]string{"shelf"}, "arcade", "shelf")); rec.Code != http.StatusConflict {
		t.Fatalf("치운 가구를 다시 놓았습니다: %d %s", rec.Code, rec.Body)
	}
}

func TestHomeItemsRejectBadPlacement(t *testing.T) {
	a := newDBApp(t)
	me, partner := newTestCouple(t, a)
	ownItem(t, a, partner, me, "home:sofa", "home:shelf")
	putHome(t, a, me, freeHome([]string{"sofa"}, "sofa"))
	homeBefore, itemsBefore, xmin := savedHome(t, a, partner)
	body := func(home, items string) string { return `{"home":` + home + `,"homeItems":` + items + `}` }
	one := func(x, y string) string { return `[{"name":"sofa","x":` + x + `,"y":` + y + `,"flip":false}]` }
	many := make([]string, homeMaxItems+1)
	for i := range many {
		many[i] = fmt.Sprintf("sofa%d", i)
	}
	for _, c := range []struct {
		name, body string
		code       int
		text       string
	}{
		{"사지 않은 가구", body(homeWith("sofa"), at("sofa", "teddy")), http.StatusConflict, "아직 사지 않은 꾸미기가 있어요. 상점에서 먼저 사 주세요"},
		{"없는 가구", body(homeWith(), at("nope")), http.StatusConflict, "아직 사지 않은 꾸미기가 있어요. 상점에서 먼저 사 주세요"},
		{"같은 가구 둘", body(homeWith("sofa"), at("sofa", "sofa")), http.StatusBadRequest, "같은 가구는 하나만 놓을 수 있어요"},
		{"오른쪽으로 벗어남", body(homeWith("sofa"), one("2001", "0")), http.StatusBadRequest, "가구를 놓지 못했어요. 다시 해 주세요"},
		{"위로 벗어남", body(homeWith("sofa"), one("0", "-2001")), http.StatusBadRequest, "가구를 놓지 못했어요. 다시 해 주세요"},
		{"정수가 아닌 좌표", body(homeWith("sofa"), one("1.5", "0")), http.StatusBadRequest, "방을 읽지 못했어요"},
		{"배열이 아닌 homeItems", body(homeWith("sofa"), `{}`), http.StatusBadRequest, "방을 읽지 못했어요"},
		{"좌표 없이 home에만 있는 가구", body(homeWith("sofa", "shelf"), at("sofa")), http.StatusBadRequest, "가구를 놓지 못했어요. 다시 해 주세요"},
		{"너무 많은 가구", body(homeWith(), at(many...)), http.StatusBadRequest, "가구는 200개까지 놓을 수 있어요"},
		{"사지 않은 벽지", body(`{"wall":"sky","furniture":["sofa"]}`, at("sofa")), http.StatusConflict, "아직 사지 않은 꾸미기가 있어요. 상점에서 먼저 사 주세요"},
	} {
		if rec := call(a.HandlePutPartnerHome, me, c.body); rec.Code != c.code || !strings.Contains(rec.Body.String(), c.text) {
			t.Errorf("%s: %d %s", c.name, rec.Code, rec.Body)
		}
	}
	if home, items, after := savedHome(t, a, partner); home != homeBefore || items != itemsBefore || after != xmin {
		t.Fatalf("막은 요청이 방을 바꿨습니다: %s %s", home, items)
	}
	for _, edge := range []string{one("2000", "-2000"), one("-2000", "2000")} {
		putHome(t, a, me, body(homeWith("sofa"), edge))
	}
}

func TestCheckoutPlacesHomeItems(t *testing.T) {
	a := newDBApp(t)
	me, partner := newTestCouple(t, a)
	grantTestPoints(t, a, me.ID, 20_000)
	ownItem(t, a, partner, me, "home:shelf")
	buy := func(body string) testRoom {
		t.Helper()
		return decodeOK[testRoom](t, checkout(t, a, me, body))
	}
	// 같은 자리의 가구를 사도 바꾸지 않고 나란히 놓는다.
	got := buy(`{"ids":["home:arcade"],` + freeHome([]string{"arcade"}, "shelf", "arcade")[1:])
	wantNames(t, "사서 놓은 답", got.names(t), "shelf", "arcade")

	// 예전 화면에서 사면 오락기 자리에 냉장고가 온다. 좌표는 그대로 두고 읽을 때 맞춘다.
	_, itemsBefore, _ := savedHome(t, a, partner)
	got = buy(`{"ids":["home:fridge"],"home":` + homeWith("fridge") + `}`)
	wantNames(t, "예전 화면에서 산 답", got.names(t), "shelf")
	if _, items, _ := savedHome(t, a, partner); items != itemsBefore {
		t.Fatalf("예전 화면에서 산 것이 home_items를 건드렸습니다: %s", items)
	}

	// 방을 보내지 않은 구매와 선물은 방을 바꾸지 않고, 답에도 방이 없다.
	homeBefore, itemsBefore, _ := savedHome(t, a, partner)
	for _, body := range []string{`{"ids":["hat:cap"]}`, `{"ids":["home:teddy"],"gift":true,` + freeHome([]string{"teddy"}, "teddy")[1:]} {
		if got := buy(body); got.Home != nil || got.HomeItems != nil {
			t.Errorf("%s: 답에 방이 있습니다: %s %s", body, got.Home, got.HomeItems)
		}
	}
	if home, items, _ := savedHome(t, a, partner); home != homeBefore || items != itemsBefore {
		t.Fatalf("방을 바꿨습니다: %s %s", home, items)
	}

	// 배치를 저장하지 못하면 사지도 않는다.
	points := testPointsOf(t, a, me.ID)
	for body, code := range map[string]int{
		`{"ids":["home:lamp"],"homeItems":` + at("lamp") + `}`:                         http.StatusBadRequest,
		`{"ids":["home:lamp"],` + freeHome([]string{"lamp"}, "lamp", "piano")[1:]:      http.StatusConflict,
		`{"ids":["home:lamp"],` + freeHome([]string{"lamp"}, "lamp", "lamp")[1:]:       http.StatusBadRequest,
		`{"ids":["home:lamp"],` + freeHome([]string{"lamp", "shelf"}, "lamp")[1:] + ``: http.StatusBadRequest,
	} {
		if rec := checkout(t, a, me, body); rec.Code != code {
			t.Errorf("%s: %d %s", body, rec.Code, rec.Body)
		}
	}
	if left := testPointsOf(t, a, me.ID); left != points || slices.Contains(testItemsOf(t, a, partner.ID), "home:lamp") {
		t.Fatalf("실패한 구매가 남았습니다: %d", left)
	}
}

// 가구 전부를 놓은 저장과 구매가 본문 한도에 걸리지 않는다.
func TestHomeItemsFitWholeCatalog(t *testing.T) {
	a := newDBApp(t)
	me, partner := newTestCouple(t, a)
	var names []string
	for _, item := range shopCatalog {
		if name, ok := strings.CutPrefix(item.ID, "home:"); ok {
			names = append(names, name)
			ownItem(t, a, partner, partner, item.ID)
		}
	}
	if len(names) > homeMaxItems {
		t.Fatalf("가구가 %d가지라 homeMaxItems %d를 넘습니다", len(names), homeMaxItems)
	}
	items := []homeItem{}
	for _, name := range names {
		items = append(items, homeItem{Name: name, X: -2000, Y: -2000})
	}
	raw, _ := json.Marshal(items)
	body := `"home":` + homeWith(names[:12]...) + `,"homeItems":` + string(raw) + `}`
	if got := putHome(t, a, me, `{`+body).names(t); len(got) != len(names) {
		t.Fatalf("놓은 가구 %d개, 기대 %d개", len(got), len(names))
	}
	grantTestPoints(t, a, me.ID, testPriceOf(t, "hat:cap"))
	if got := decodeOK[testRoom](t, checkout(t, a, me, `{"ids":["hat:cap"],"character":`+testCharacterWithCap+`,`+body)).names(t); len(got) != len(names) {
		t.Fatalf("사면서 놓은 가구 %d개, 기대 %d개", len(got), len(names))
	}
}

func TestMakeoverIgnoresMovedFurniture(t *testing.T) {
	a := newDBApp(t)
	me, partner := newTestCouple(t, a)
	ownItem(t, a, partner, me, "home:shelf", "home:arcade", "home:sofa")
	if _, err := a.DB.Exec(context.Background(), `update users set home = $2 where id = $1`, partner.ID, homeWith("shelf", "sofa")); err != nil {
		t.Fatal(err)
	}
	quiet := func(when string) {
		t.Helper()
		if notes := inboxOf(t, a, partner.ID); len(notes) != 0 || makeoverTextOf(t, a, partner) != "" {
			t.Fatalf("%s: 알렸습니다: %+v %q", when, notes, makeoverTextOf(t, a, partner))
		}
	}
	putHome(t, a, me, freeHome([]string{"shelf", "sofa"}, "shelf", "sofa"))
	quiet("예전 방을 자유 배치로 처음 저장")
	putHome(t, a, me, `{"home":`+homeWith("shelf", "sofa")+`,"homeItems":[{"name":"sofa","x":-50,"y":300,"flip":true},{"name":"shelf","x":400,"y":210,"flip":false}]}`)
	quiet("자리만 옮김")

	// 예전 화면에는 안 보이는 가구를 놓아도 알리고, 치우기 전까지는 '나' 화면에 이름이 남는다.
	putHome(t, a, me, freeHome([]string{"shelf", "sofa"}, "arcade", "shelf", "sofa"))
	want := me.Nickname + "님이 내 캐릭터 방에 오락기를 놓아 줬어요"
	if notes := inboxOf(t, a, partner.ID); len(notes) != 1 || notes[0].Body != want {
		t.Fatalf("놓은 소식 = %+v", notes)
	}
	if text := makeoverTextOf(t, a, partner); text != "오락기를 놓아 줬어요" {
		t.Fatalf("'나' 화면: %q", text)
	}
	putHome(t, a, me, freeHome([]string{"shelf", "sofa"}, "shelf", "sofa"))
	if text := makeoverTextOf(t, a, partner); text != "새로 꾸며 줬어요" {
		t.Fatalf("치운 뒤 '나' 화면: %q", text)
	}
}
