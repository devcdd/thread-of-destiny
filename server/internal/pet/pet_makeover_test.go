package pet

import (
	"context"
	"fmt"
	"net/http"
	"slices"
	"sync"
	"testing"
	"time"

	"thread-of-destiny/server/internal/core"
)

func makeoverTextOf(t *testing.T, a *Service, owner core.User) string {
	t.Helper()
	got := decodeOK[struct {
		Mine struct{ Makeover *petMakeover }
	}](t, call(a.HandleGetPet, owner, "")).Mine.Makeover
	if got == nil {
		return ""
	}
	return got.Text
}

func bodiesOf(notes []testNote) []string {
	bodies := []string{}
	for _, n := range notes {
		bodies = append(bodies, n.Body)
	}
	return bodies
}

func ownItem(t *testing.T, a *Service, owner, buyer core.User, ids ...string) {
	t.Helper()
	for _, id := range ids {
		if _, err := a.DB.Exec(context.Background(), `insert into character_items (user_id, bought_by, item, price) values ($1, $2, $3, 500)`, owner.ID, buyer.ID, id); err != nil {
			t.Fatal(err)
		}
	}
}

const (
	testBareLook   = `{"hair":["bowl","#3a312b"],"top":["tee","#ffffff"],"bottom":["shorts","#7f9ccb"]}`
	testLongHair   = `{"hair":["longhair","#3a312b"],"top":["tee","#ffffff"],"bottom":["shorts","#7f9ccb"]}`
	testTrenchLook = `{"hair":["bowl","#3a312b"],"hat":["ribbon","#e8695a"],"top":["trench","#ffffff"],"bottom":["shorts","#7f9ccb"]}`
)

func TestMakeoverTellsOwnerOnceADay(t *testing.T) {
	a := newDBApp(t)
	owner, caretaker := newTestCouple(t, a)
	now := time.Date(2026, 12, 5, 12, 0, 0, 0, core.KST)
	a.Now = func() time.Time { return now }
	grantTestPoints(t, a, caretaker.ID, 10_000)
	put := func(look string) {
		t.Helper()
		if rec := call(a.HandlePutPartnerCharacter, caretaker, `{"character":`+look+`}`); rec.Code != http.StatusOK {
			t.Fatalf("%d %s", rec.Code, rec.Body)
		}
	}
	buy := func(body string) {
		t.Helper()
		if rec := call(a.HandlePetCheckout, caretaker, body); rec.Code != http.StatusOK {
			t.Fatalf("%d %s", rec.Code, rec.Body)
		}
	}

	// 살금살금 모드에서는 알리지 않지만 '나' 화면에는 보이고, 오늘 차례도 남는다.
	setQuiet(t, a, caretaker, true)
	put(testBareLook)
	if notes := inboxOf(t, a, owner.ID); len(notes) != 0 || makeoverTextOf(t, a, owner) != "새로 꾸며 줬어요" {
		t.Fatalf("살금살금 모드: %+v %q", notes, makeoverTextOf(t, a, owner))
	}
	setQuiet(t, a, caretaker, false)

	// 달라진 것이 없으면 아무 일도 아니다.
	put(testBareLook)
	if notes := inboxOf(t, a, owner.ID); len(notes) != 0 {
		t.Fatalf("같은 모습을 저장했는데 알렸습니다: %+v", notes)
	}

	buy(`{"ids":["top:trench","hat:ribbon"],"character":` + testTrenchLook + `}`)
	want := []testNote{{core.PushPet, caretaker.Nickname + "님이 내 캐릭터에게 트렌치코트 외 1개를 사 줬어요", "/gifts/pet?view=mine"}}
	if notes := inboxOf(t, a, owner.ID); !slices.Equal(notes, want) {
		t.Fatalf("사 입힌 소식 = %+v", notes)
	}
	// 그날 더 꾸며 준 것은 알리지 않고 '나' 화면에만 더한다. 벗긴 것은 빠진다.
	buy(`{"ids":["home:sofa"],"home":{"furniture":["sofa"]}}`)
	if notes := inboxOf(t, a, owner.ID); len(notes) != 1 || makeoverTextOf(t, a, owner) != "트렌치코트 외 2개를 사 줬어요" {
		t.Fatalf("같은 날 두 번째: %+v %q", notes, makeoverTextOf(t, a, owner))
	}
	put(testBareLook)
	if text := makeoverTextOf(t, a, owner); text != "2인 소파를 사 줬어요" {
		t.Fatalf("벗긴 옷이 남았습니다: %q", text)
	}
	// 꾸며 준 사람에게는 보이지 않는다.
	if text := makeoverTextOf(t, a, caretaker); text != "" {
		t.Fatalf("꾸며 준 사람의 '나' 화면: %q", text)
	}

	now = now.AddDate(0, 0, 1)
	put(testTrenchLook)
	if notes := inboxOf(t, a, owner.ID); len(notes) != 2 || notes[1].Body != caretaker.Nickname+"님이 내 캐릭터를 트렌치코트 외 1개로 꾸며 줬어요" {
		t.Fatalf("이튿날: %+v", notes)
	}
	now = now.Add(makeoverTTL)
	if text := makeoverTextOf(t, a, owner); text != "" {
		t.Fatalf("makeoverTTL이 지났는데 남았습니다: %q", text)
	}
}

func TestMakeoverFromTwoDevicesTellsOnce(t *testing.T) {
	a := newDBApp(t)
	owner, caretaker := newTestCouple(t, a)
	var wg sync.WaitGroup
	for i := range 8 {
		wg.Go(func() {
			look := fmt.Sprintf(`{"hair":["bowl","#3a312b"],"eyes":"%d","top":["tee","#ffffff"],"bottom":["shorts","#7f9ccb"]}`, i)
			if rec := call(a.HandlePutPartnerCharacter, caretaker, `{"character":`+look+`}`); rec.Code != http.StatusOK {
				t.Errorf("%d %s", rec.Code, rec.Body)
			}
		})
	}
	wg.Wait()
	if notes := inboxOf(t, a, owner.ID); len(notes) != 1 {
		t.Fatalf("하루에 한 번만 알려야 합니다: %+v", notes)
	}
}

func TestMakeoverWords(t *testing.T) {
	character, home := decoration{character: []byte(testBareLook)}, decoration{home: []byte(`{"wall":"cream","pattern":"none","floor":"wood","curtain":"pink","furniture":["sofa"]}`)}
	wearing := func(part string) decoration {
		return decoration{character: []byte(testBareLook[:len(testBareLook)-1] + "," + part + "}")}
	}
	for _, tt := range []struct {
		name          string
		before, after decoration
		bought        []string
		want          string
	}{
		{"모자", character, wearing(`"hat":["catears","#e8695a"]`), nil, "내 캐릭터에게 고양이 귀를 씌워 줬어요"},
		{"안경", character, wearing(`"glasses":["heart","#4a4b55"]`), nil, "내 캐릭터에게 하트 선글라스를 씌워 줬어요"},
		{"손", character, wearing(`"right":["balloon","#e8695a"]`), nil, "내 캐릭터에게 풍선을 쥐여 줬어요"},
		{"하의", character, decoration{character: []byte(`{"hair":["bowl","#3a312b"],"top":["tee","#ffffff"],"bottom":["jeans","#7f9ccb"]}`)}, nil, "내 캐릭터에게 청바지를 입혀 줬어요"},
		{"머리", character, decoration{character: []byte(testLongHair)}, nil, "내 캐릭터를 새로 꾸며 줬어요"},
		{"상점에서 뺀 모자", character, wearing(`"hat":["retired","#e8695a"]`), nil, "내 캐릭터를 새로 꾸며 줬어요"},
		{"상점에서 뺀 모자와 안경", character, wearing(`"hat":["retired","#e8695a"],"glasses":["heart","#4a4b55"]`), nil, "내 캐릭터에게 하트 선글라스를 씌워 줬어요"},
		{"처음 꾸민 방", decoration{}, home, []string{"home:sofa"}, "내 캐릭터에게 2인 소파를 사 줬어요"},
		{"가구", decoration{home: []byte(`{"furniture":["sofa"]}`)}, decoration{home: []byte(`{"furniture":["sofa","teddy"]}`)}, nil, "내 캐릭터 방에 곰인형을 놓아 줬어요"},
		{"벽지", home, decoration{home: []byte(`{"wall":"pink","pattern":"none","floor":"wood","curtain":"pink","furniture":["sofa"]}`)}, nil, "내 캐릭터 방을 분홍 벽지로 바꿔 줬어요"},
		{"바닥", home, decoration{home: []byte(`{"wall":"cream","pattern":"none","floor":"gray","curtain":"pink","furniture":["sofa"]}`)}, nil, "내 캐릭터 방을 회색 카펫으로 바꿔 줬어요"},
		{"치운 가구", home, decoration{home: []byte(`{"wall":"cream","pattern":"none","floor":"wood","curtain":"pink","furniture":[]}`)}, nil, "내 캐릭터 방을 새로 꾸며 줬어요"},
	} {
		var bought []shopItem
		for _, id := range tt.bought {
			item, _ := FindShopItem(id)
			bought = append(bought, item)
		}
		made := makeoverOf(tt.before, tt.after, bought)
		if made == nil {
			t.Errorf("%s: 달라진 것을 찾지 못했습니다", tt.name)
			continue
		}
		if got := made.target + " " + made.text; got != tt.want {
			t.Errorf("%s: %q, 기대 %q", tt.name, got, tt.want)
		}
	}
	for name, pair := range map[string][2]decoration{
		"칸 순서만 다른 모습":  {character, {character: []byte(`{"bottom":["shorts","#7f9ccb"],"top":["tee","#ffffff"],"hair":["bowl","#3a312b"]}`)}},
		"꾸민 적 없는 방":    {{}, {home: []byte(`{"wall":"cream","pattern":"none","floor":"wood","curtain":"pink","furniture":[]}`)}},
		"놓은 순서만 다른 가구": {{home: []byte(`{"furniture":["sofa","rug"]}`)}, {home: []byte(`{"furniture":["rug","sofa"]}`)}},
	} {
		if made := makeoverOf(pair[0], pair[1], nil); made != nil {
			t.Errorf("%s을 달라진 것으로 봤습니다: %+v", name, made)
		}
	}
}

func TestRenameAndSwapTellOwner(t *testing.T) {
	a := newDBApp(t)
	owner, caretaker := newTestCouple(t, a)
	now := time.Date(2026, 12, 5, 12, 0, 0, 0, core.KST)
	a.Now = func() time.Time { return now }
	grantTestPoints(t, a, caretaker.ID, 10_000)
	if rec := call(a.HandlePickPetGender, caretaker, `{"gender":"female"}`); rec.Code != http.StatusOK {
		t.Fatalf("%d %s", rec.Code, rec.Body)
	}
	if rec := call(a.HandleRenamePet, caretaker, `{"name":"별"}`); rec.Code != http.StatusOK {
		t.Fatalf("%d %s", rec.Code, rec.Body)
	}
	a.Notifying.Wait() // 뒤에서 도는 알림도 a.Now를 읽는다
	now = now.AddDate(0, 0, 1)
	if rec := call(a.HandleSwapPetGender, caretaker, ""); rec.Code != http.StatusOK {
		t.Fatalf("%d %s", rec.Code, rec.Body)
	}
	bodies := bodiesOf(inboxOf(t, a, owner.ID))
	for _, want := range []string{"님이 내 캐릭터 이름을 '별'로 지어 줬어요", "님이 내 캐릭터 성별을 바꿔 줬어요"} {
		if !slices.Contains(bodies, caretaker.Nickname+want) {
			t.Errorf("%q가 없습니다: %q", want, bodies)
		}
	}
	if text := makeoverTextOf(t, a, owner); text != "새로 꾸며 줬어요" {
		t.Errorf("성별을 바꾼 뒤 '나' 화면: %q", text)
	}
}

// 답을 받지 못해 같은 성별 교환을 다시 보내도 한 번만 바뀌고 값도 한 번만 든다.
func TestSwapPetGenderToOnce(t *testing.T) {
	a := newDBApp(t)
	ctx := context.Background()
	owner, caretaker := newTestCouple(t, a)
	grantTestPoints(t, a, caretaker.ID, 3*petGenderSwapPrice)
	if rec := call(a.HandlePickPetGender, caretaker, `{"gender":"female"}`); rec.Code != http.StatusOK {
		t.Fatalf("%d %s", rec.Code, rec.Body)
	}
	for _, tt := range []struct {
		body string
		code int
	}{{`{"to":"male"}`, http.StatusOK}, {`{"to":"male"}`, http.StatusConflict}, {`{"to":"robot"}`, http.StatusBadRequest}} {
		if rec := call(a.HandleSwapPetGender, caretaker, tt.body); rec.Code != tt.code {
			t.Fatalf("%s: %d %s", tt.body, rec.Code, rec.Body)
		}
	}
	var gender string
	var swaps int
	if err := a.DB.QueryRow(ctx, `select pet_gender, (select count(*) from pet_gender_swaps where user_id = $1) from users where id = $1`, owner.ID).Scan(&gender, &swaps); err != nil {
		t.Fatal(err)
	}
	if gender != "male" || swaps != 1 {
		t.Fatalf("성별 %q, 교환권을 산 횟수 %d", gender, swaps)
	}
}

func TestThankMakeoverOnce(t *testing.T) {
	a := newDBApp(t)
	owner, caretaker := newTestCouple(t, a)
	ownItem(t, a, owner, owner, "top:trench", "hat:ribbon")
	thank := func() int { return call(a.HandleThankPetMakeover, owner, "").Code }
	if code := thank(); code != http.StatusNoContent || len(inboxOf(t, a, caretaker.ID)) != 0 {
		t.Fatalf("꾸며 준 것이 없는데 고맙다고 알렸습니다: %d", code)
	}
	put := func(look string) {
		t.Helper()
		if rec := call(a.HandlePutPartnerCharacter, caretaker, `{"character":`+look+`}`); rec.Code != http.StatusOK {
			t.Fatalf("%d %s", rec.Code, rec.Body)
		}
	}
	put(testTrenchLook)
	setQuiet(t, a, owner, true)
	if code := thank(); code != http.StatusConflict || makeoverTextOf(t, a, owner) == "" {
		t.Fatalf("살금살금 모드에서는 고맙다고 할 수 없고 남아 있어야 합니다: %d", code)
	}
	setQuiet(t, a, owner, false)
	var wg sync.WaitGroup
	for range 8 {
		wg.Go(func() { thank() })
	}
	wg.Wait()
	want := []testNote{{core.PushPet, owner.Nickname + "님이 꾸며 줘서 고맙대요", "/gifts/pet"}}
	if notes := inboxOf(t, a, caretaker.ID); !slices.Equal(notes, want) || makeoverTextOf(t, a, owner) != "" {
		t.Fatalf("고맙다는 소식 = %+v", notes)
	}
	// 다시 꾸며 주면 새로 고맙다고 할 수 있고, 앞에서 고맙다고 한 것은 다시 말하지 않는다.
	put(testBareLook)
	if text := makeoverTextOf(t, a, owner); text != "새로 꾸며 줬어요" {
		t.Fatalf("다시 꾸며 준 뒤 %q", text)
	}
	if code := thank(); code != http.StatusNoContent {
		t.Fatalf("두 번째로 꾸며 준 것에 고맙다고 하지 못했습니다: %d", code)
	}
}
