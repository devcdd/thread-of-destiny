package pet

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"slices"
	"strings"
	"testing"

	"thread-of-destiny/server/internal/core"
	"thread-of-destiny/server/internal/httpx"
)

const testCharacterWithCap = `{"hair":["bowl","#3a312b"],"hat":["cap","#e8695a"],"top":["tee","#ffffff"],"bottom":["shorts","#7f9ccb"]}`

func checkout(t *testing.T, a *Service, u core.User, body string) *httptest.ResponseRecorder {
	t.Helper()
	r := httptest.NewRequest(http.MethodPost, "/api/pet/checkout", strings.NewReader(body))
	r = r.WithContext(context.WithValue(r.Context(), core.CtxKey{}, u))
	rec := httptest.NewRecorder()
	httpx.Handler(a.HandlePetCheckout).ServeHTTP(rec, r)
	return rec
}

func grantTestPoints(t *testing.T, a *Service, userID string, amount int) {
	t.Helper()
	if _, err := a.DB.Exec(context.Background(), `insert into point_grants (user_id, amount, reason) values ($1, $2, 'admin')`, userID, amount); err != nil {
		t.Fatal(err)
	}
}

func testPriceOf(t *testing.T, ids ...string) int {
	t.Helper()
	total := 0
	for _, id := range ids {
		item, ok := FindShopItem(id)
		if !ok {
			t.Fatalf("상점에 없는 물건입니다: %s", id)
		}
		total += item.Price
	}
	return total
}

func testItemsOf(t *testing.T, a *Service, userID string) []string {
	t.Helper()
	owned, err := ownedItemsOf(context.Background(), a.DB, userID)
	if err != nil {
		t.Fatal(err)
	}
	items := ownedList(owned)
	slices.Sort(items)
	return items
}

func testPointsOf(t *testing.T, a *Service, userID string) int {
	t.Helper()
	points, err := core.PointsOf(context.Background(), a.DB, userID)
	if err != nil {
		t.Fatal(err)
	}
	return points
}

func TestPetCheckoutBuysAndDresses(t *testing.T) {
	a := newDBApp(t)
	me, partner := newTestCouple(t, a)
	left := 350
	grantTestPoints(t, a, me.ID, testPriceOf(t, "hat:cap", "home:sofa")+left)
	rec := checkout(t, a, me, `{"ids":["hat:cap","home:sofa","hat:cap"],"character":`+testCharacterWithCap+`,"home":{"wall":"cream","pattern":"none","floor":"wood","curtain":"pink","furniture":["sofa"]}}`)
	if rec.Code != http.StatusOK {
		t.Fatalf("%d %s", rec.Code, rec.Body)
	}
	var got struct {
		Points int            `json:"points"`
		Bought int            `json:"bought"`
		Owned  []string       `json:"owned"`
		Home   map[string]any `json:"home"`
	}
	if err := json.Unmarshal(rec.Body.Bytes(), &got); err != nil {
		t.Fatal(err)
	}
	if got.Points != left || got.Bought != 2 || got.Home == nil {
		t.Fatalf("checkout = %+v", got)
	}
	if items := testItemsOf(t, a, partner.ID); !slices.Equal(items, []string{"hat:cap", "home:sofa"}) {
		t.Fatalf("상대 캐릭터의 외형 = %v", items)
	}
	var character, home string
	if err := a.DB.QueryRow(context.Background(), `select character::text, home::text from users where id = $1`, partner.ID).Scan(&character, &home); err != nil {
		t.Fatal(err)
	}
	if !strings.Contains(character, `"cap"`) || !strings.Contains(home, `"sofa"`) {
		t.Fatalf("산 것을 입히고 놓아야 합니다: %s %s", character, home)
	}
	if points := testPointsOf(t, a, me.ID); points != left {
		t.Fatalf("남은 실타래 = %d", points)
	}
}

func TestPetCheckoutBuysNothingOnFailure(t *testing.T) {
	a := newDBApp(t)
	me, partner := newTestCouple(t, a)
	points := testPriceOf(t, "hat:cap", "home:sofa") - 50
	grantTestPoints(t, a, me.ID, points)
	cases := []struct {
		name, body string
		status     int
	}{
		{"실타래가 모자람", `{"ids":["hat:cap","home:sofa"]}`, http.StatusConflict},
		{"상점에 없는 물건", `{"ids":["hat:cap","hat:nope"]}`, http.StatusBadRequest},
		{"사지 않은 옷을 입힘", `{"ids":["hat:cap"],"character":{"hair":["bowl","#3a312b"],"hat":["cap","#e8695a"],"top":["hoodie","#ffffff"],"bottom":["shorts","#7f9ccb"]}}`, http.StatusConflict},
		{"사지 않은 가구를 놓음", `{"ids":["hat:cap"],"character":` + testCharacterWithCap + `,"home":{"furniture":["teddy"]}}`, http.StatusConflict},
		{"담은 것이 없음", `{"ids":[]}`, http.StatusBadRequest},
	}
	for _, c := range cases {
		rec := checkout(t, a, me, c.body)
		if rec.Code != c.status {
			t.Errorf("%s: %d %s", c.name, rec.Code, rec.Body)
		}
		if items := testItemsOf(t, a, partner.ID); len(items) != 0 {
			t.Fatalf("%s: 하나라도 실패하면 아무것도 사지 않아야 합니다: %v", c.name, items)
		}
		if left := testPointsOf(t, a, me.ID); left != points {
			t.Fatalf("%s: 실타래가 빠졌습니다: %d", c.name, left)
		}
	}
	var character *string
	if err := a.DB.QueryRow(context.Background(), `select character::text from users where id = $1`, partner.ID).Scan(&character); err != nil {
		t.Fatal(err)
	}
	if character != nil {
		t.Fatalf("실패한 요청이 캐릭터를 바꿨습니다: %s", *character)
	}
}

// 외형에서 입혀 본 잠긴 색은 저장할 때 열면서 입힌다.
func TestPetCheckoutUnlocksTriedColor(t *testing.T) {
	a := newDBApp(t)
	ctx := context.Background()
	me, partner := newTestCouple(t, a)
	const body = `{"ids":["topcolor:sky"],"character":{"hair":["bowl","#3a312b"],"top":["tee","#8fb4e3"],"bottom":["shorts","#7f9ccb"]}}`
	saved := func() string {
		t.Helper()
		var character *string
		if err := a.DB.QueryRow(ctx, `select character->'top'->>1 from users where id = $1`, partner.ID).Scan(&character); err != nil {
			t.Fatal(err)
		}
		if character == nil {
			return ""
		}
		return *character
	}
	grantTestPoints(t, a, me.ID, colorPrice-1)
	if rec := checkout(t, a, me, body); rec.Code != http.StatusConflict || saved() != "" || len(testItemsOf(t, a, partner.ID)) != 0 {
		t.Fatalf("실타래가 모자라면 색도 모습도 그대로여야 합니다: %d %s, %q", rec.Code, rec.Body, saved())
	}
	grantTestPoints(t, a, me.ID, colorPrice)
	// 두 번 눌러도 값은 한 번만 낸다.
	for range 2 {
		if rec := checkout(t, a, me, body); rec.Code != http.StatusOK {
			t.Fatalf("%d %s", rec.Code, rec.Body)
		}
	}
	if items := testItemsOf(t, a, partner.ID); !slices.Equal(items, []string{"topcolor:sky"}) || saved() != "#8fb4e3" {
		t.Fatalf("연 색 %v, 입은 색 %q", items, saved())
	}
	if points := testPointsOf(t, a, me.ID); points != colorPrice-1 {
		t.Fatalf("남은 실타래 = %d", points)
	}
	if text := makeoverTextOf(t, a, partner); text != "새로 꾸며 줬어요" {
		t.Fatalf("'나' 화면: %q", text)
	}
}

func TestPetCheckoutSkipsAlreadyOwned(t *testing.T) {
	a := newDBApp(t)
	me, partner := newTestCouple(t, a)
	grantTestPoints(t, a, me.ID, 1000)
	// 상대가 다른 기기에서 먼저 넣어 둔 모자는 값을 다시 받지 않고 입힌다.
	if _, err := a.DB.Exec(context.Background(), `insert into character_items (user_id, bought_by, item, price) values ($1, $1, 'hat:cap', 150)`, partner.ID); err != nil {
		t.Fatal(err)
	}
	rec := checkout(t, a, me, `{"ids":["hat:cap","hat:beanie"],"character":`+testCharacterWithCap+`}`)
	if rec.Code != http.StatusOK {
		t.Fatalf("%d %s", rec.Code, rec.Body)
	}
	if points := testPointsOf(t, a, me.ID); points != 1000-testPriceOf(t, "hat:beanie") {
		t.Fatalf("비니 값만 빠져야 합니다: %d", points)
	}
}

func TestPetCheckoutGift(t *testing.T) {
	a := newDBApp(t)
	me, partner := newTestCouple(t, a)
	granted := testPriceOf(t, "hat:beanie", "home:plant", "hat:cap")
	grantTestPoints(t, a, me.ID, granted)
	ctx := context.Background()
	// 상대가 내 캐릭터에 이미 사 준 모자가 섞이면 아무것도 선물하지 않는다.
	if _, err := a.DB.Exec(ctx, `insert into character_items (user_id, bought_by, item, price) values ($1, $2, 'hat:cap', 150)`, me.ID, partner.ID); err != nil {
		t.Fatal(err)
	}
	countGifts := func() int {
		var n int
		if err := a.DB.QueryRow(ctx, `select count(*) from pet_item_gifts where from_user_id = $1`, me.ID).Scan(&n); err != nil {
			t.Fatal(err)
		}
		return n
	}
	if rec := checkout(t, a, me, `{"ids":["hat:beanie","hat:cap"],"gift":true}`); rec.Code != http.StatusConflict {
		t.Fatalf("이미 받은 것을 선물했습니다: %d %s", rec.Code, rec.Body)
	}
	if items := testItemsOf(t, a, me.ID); !slices.Equal(items, []string{"hat:cap"}) || countGifts() != 0 || testPointsOf(t, a, me.ID) != granted {
		t.Fatalf("실패한 선물이 남았습니다: %v", items)
	}

	rec := checkout(t, a, me, `{"ids":["hat:beanie","home:plant"],"gift":true,"character":`+testCharacterWithCap+`}`)
	if rec.Code != http.StatusOK {
		t.Fatalf("%d %s", rec.Code, rec.Body)
	}
	var got struct {
		Points    int      `json:"points"`
		MineOwned []string `json:"mineOwned"`
		Owned     []string `json:"owned"`
	}
	if err := json.Unmarshal(rec.Body.Bytes(), &got); err != nil {
		t.Fatal(err)
	}
	if got.Points != testPriceOf(t, "hat:cap") || len(got.MineOwned) != 3 || len(got.Owned) != 0 {
		t.Fatalf("checkout = %+v", got)
	}
	if countGifts() != 2 {
		t.Fatalf("선물 팝업 줄 = %d", countGifts())
	}
	if notes := inboxOf(t, a, partner.ID); len(notes) != 1 || notes[0] != (testNote{core.PushGift, me.Nickname + "님이 비니 외 1개를 선물했어요", "/gifts/pet"}) {
		t.Fatalf("선물 소식 = %+v", notes)
	}
	// 선물은 입히지 않아서 같이 보낸 캐릭터는 무시한다.
	var character *string
	if err := a.DB.QueryRow(ctx, `select character::text from users where id = $1`, partner.ID).Scan(&character); err != nil {
		t.Fatal(err)
	}
	if character != nil {
		t.Fatalf("선물이 상대 캐릭터를 바꿨습니다: %s", *character)
	}
}

func TestPetGiftMessage(t *testing.T) {
	items := func(ids ...string) []shopItem {
		items, err := checkoutItemsOf(ids)
		if err != nil {
			t.Fatal(err)
		}
		return items
	}
	for want, ids := range map[string][]string{
		"도윤님이 동그란 러그를 선물했어요":     {"home:rug"},
		"도윤님이 곰인형을 선물했어요":        {"home:teddy"},
		"도윤님이 레트로 TV를 선물했어요":     {"home:retrotv"},
		"도윤님이 하트 무늬 외 2개를 선물했어요": {"pattern:hearts", "home:rug", "hat:cap"},
		"도윤님이 연인 키우기 선물을 보냈어요":   {"topcolor:red"},
	} {
		if got := petGiftMessage("도윤", items(ids...)); got != want {
			t.Errorf("%v: %q, 기대 %q", ids, got, want)
		}
	}
}
