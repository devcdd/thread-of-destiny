package pet

import (
	"context"
	"fmt"
	"net/http"
	"net/http/httptest"
	"slices"
	"sync"
	"testing"

	"thread-of-destiny/server/internal/core"
	"thread-of-destiny/server/internal/httpx"
)

func getRoom(t *testing.T, a *Service, u core.User) sharedRoom {
	t.Helper()
	r := httptest.NewRequest(http.MethodGet, "/", nil)
	r = r.WithContext(context.WithValue(r.Context(), core.CtxKey{}, u))
	rec := httptest.NewRecorder()
	httpx.Handler(a.HandleGetSharedRoom).ServeHTTP(rec, r)
	return decodeOK[sharedRoom](t, rec)
}

func own(t *testing.T, a *Service, u core.User, items ...string) {
	t.Helper()
	for _, item := range items {
		if _, err := a.DB.Exec(context.Background(), `insert into character_items (user_id, bought_by, item, price) values ($1, $1, $2, 1)`, u.ID, item); err != nil {
			t.Fatal(err)
		}
	}
}

func putItem(n int, name string, x, y int) string {
	return fmt.Sprintf(`{"id":%q,"name":%q,"x":%d,"y":%d,"flip":false}`, talkID(n), name, x, y)
}

func editRoom(t *testing.T, a *Service, u core.User, body string) sharedRoom {
	t.Helper()
	return decodeOK[sharedRoom](t, call(a.HandleEditSharedRoom, u, body))
}

func refused(t *testing.T, a *Service, u core.User, code int, body string) {
	t.Helper()
	if rec := call(a.HandleEditSharedRoom, u, body); rec.Code != code {
		t.Fatalf("%s: %d %s, %d이어야 합니다", body, rec.Code, rec.Body, code)
	}
}

func TestSharedRoomOpensWithStarters(t *testing.T) {
	a := newDBApp(t)
	me, you := newTestCouple(t, a)
	var wg sync.WaitGroup
	for _, u := range []core.User{me, you, me, you} {
		wg.Go(func() { getRoom(t, a, u) })
	}
	wg.Wait()
	mine, yours := getRoom(t, a, me), getRoom(t, a, you)
	if len(mine.Items) != len(sharedRoomStarters) || !slices.Equal(mine.Items, yours.Items) {
		t.Fatalf("둘이 같은 기본 가구를 봐야 합니다: %+v, %+v", mine.Items, yours.Items)
	}
	if mine.Wall != "cream" || mine.Pattern != "none" || mine.Floor != "wood" || mine.Curtain != "pink" || mine.Stock["sofa"] != 1 || !slices.Contains(mine.Looks, "wall:cream") || slices.Contains(mine.Looks, "hat:none") {
		t.Fatalf("처음 방이 다릅니다: %+v", mine)
	}
	// 다 치운 방은 다시 열어도 비어 있다.
	var ids string
	for i, item := range mine.Items {
		if i > 0 {
			ids += ","
		}
		ids += fmt.Sprintf("%q", item.ID)
	}
	editRoom(t, a, me, `{"remove":[`+ids+`]}`)
	if got := getRoom(t, a, you); len(got.Items) != 0 {
		t.Fatalf("치운 가구가 남아 있습니다: %+v", got.Items)
	}
}

func TestSharedRoomCountsWhatBothOwn(t *testing.T) {
	a := newDBApp(t)
	me, you := newTestCouple(t, a)
	own(t, a, me, "home:cat", "home:tea", "wall:pink", "top:hoodie")
	own(t, a, you, "home:cat", "curtain:sky")
	got := editRoom(t, a, me, `{"put":[`+putItem(1, "cat", 10, 300)+","+putItem(2, "cat", 90, 300)+`]}`)
	if got.Stock["cat"] != 2 || got.Stock["tea"] != 1 || got.Stock["hoodie"] != 0 {
		t.Fatalf("둘이 가진 것을 합쳐 세야 합니다: %v", got.Stock)
	}
	refused(t, a, you, http.StatusConflict, `{"put":[`+putItem(3, "cat", 0, 300)+`]}`)
	refused(t, a, you, http.StatusConflict, `{"put":[`+putItem(3, "piano", 0, 300)+`]}`)
	// 하나를 치우면서 다른 자리에 놓는 것은 한 번에 된다.
	got = editRoom(t, a, you, `{"remove":["`+talkID(1)+`"],"put":[`+putItem(3, "cat", 0, 300)+`]}`)
	if n := len(got.Items); n != len(sharedRoomStarters)+2 || got.Items[n-1].ID != talkID(3) {
		t.Fatalf("바꿔 놓은 고양이가 맨 위여야 합니다: %+v", got.Items)
	}

	got = editRoom(t, a, me, `{"look":{"wall":"pink","pattern":"none","floor":"wood","curtain":"sky"}}`)
	if got.Wall != "pink" || got.Curtain != "sky" {
		t.Fatalf("벽지와 커튼이 바뀌어야 합니다: %+v", got.sharedRoomLook)
	}
	refused(t, a, me, http.StatusConflict, `{"look":{"wall":"mint","pattern":"none","floor":"wood","curtain":"sky"}}`)
	if kept := getRoom(t, a, me); kept.Wall != "pink" {
		t.Fatalf("거절한 벽지가 남았습니다: %+v", kept.sharedRoomLook)
	}
}

func TestSharedRoomLooksChangeOneByOne(t *testing.T) {
	a := newDBApp(t)
	me, you := newTestCouple(t, a)
	own(t, a, me, "wall:pink")
	own(t, a, you, "floor:mint")
	editRoom(t, a, you, `{"look":{"floor":"mint"}}`)
	got := editRoom(t, a, me, `{"look":{"wall":"pink"}}`)
	if got.sharedRoomLook != (sharedRoomLook{"pink", "none", "mint", "pink"}) {
		t.Fatalf("내가 벽지를 바꿔도 상대가 깐 바닥이 남아야 합니다: %+v", got.sharedRoomLook)
	}
	refused(t, a, me, http.StatusConflict, `{"look":{"curtain":"sky"}}`)
	refused(t, a, me, http.StatusBadRequest, `{"look":{}}`)
	// 콜론으로 끝나는 이름도 빈 칸으로 넘기지 않고 산 것인지 본다.
	refused(t, a, me, http.StatusConflict, `{"look":{"wall":"x:","floor":"wood"}}`)
}

func TestSharedRoomMovesTheTouchedItemOnTop(t *testing.T) {
	a := newDBApp(t)
	me, you := newTestCouple(t, a)
	first := getRoom(t, a, me).Items[0]
	body := fmt.Sprintf(`{"put":[{"id":%q,"name":%q,"x":5,"y":-20,"flip":true}]}`, first.ID, first.Name)
	got := editRoom(t, a, you, body)
	last := got.Items[len(got.Items)-1]
	if len(got.Items) != len(sharedRoomStarters) || last != (sharedRoomItem{first.ID, first.Name, 5, -20, true}) {
		t.Fatalf("옮긴 가구가 맨 위에 한 번만 있어야 합니다: %+v", got.Items)
	}
	// 같은 id로 다른 가구를 보내면 바꾸지 않는다.
	refused(t, a, me, http.StatusConflict, fmt.Sprintf(`{"put":[{"id":%q,"name":"sofa","x":0,"y":300}]}`, first.ID))
	for _, body := range []string{
		`{}`,
		`{"put":[{"id":"x","name":"sofa","x":0,"y":0}]}`,
		`{"put":[` + putItem(1, "throne", 0, 0) + `]}`,
		`{"put":[` + putItem(1, "sofa", 99999, 0) + `]}`,
		`{"remove":["x"]}`,
	} {
		refused(t, a, me, http.StatusBadRequest, body)
	}
}

func TestSharedRoomIsPerCouple(t *testing.T) {
	a := newDBApp(t)
	me, _ := newTestCouple(t, a)
	other, _ := newTestCouple(t, a)
	first := getRoom(t, a, me).Items[0]
	refused(t, a, other, http.StatusConflict, fmt.Sprintf(`{"put":[{"id":%q,"name":%q,"x":5,"y":5}]}`, first.ID, first.Name))
	editRoom(t, a, other, fmt.Sprintf(`{"remove":[%q]}`, first.ID))
	if got := getRoom(t, a, me); got.Items[0] != first {
		t.Fatalf("다른 커플이 우리 방을 바꿨습니다: %+v", got.Items)
	}
}
