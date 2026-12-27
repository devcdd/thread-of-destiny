package geo

import (
	"context"
	"net/http"
	"slices"
	"testing"

	"thread-of-destiny/server/internal/core"
)

func TestFlagPushNote(t *testing.T) {
	from := core.User{Nickname: "연두"}
	if _, ok := flagPushNote(from, nil, ""); ok {
		t.Fatal("다 뽑은 깃발은 알리지 않는다")
	}
	note, _ := flagPushNote(from, []string{"을지면옥"}, "id1")
	if note.Kind != core.PushFlag || note.Title != "연두님이 지도에 깃발을 꽂았어요" || note.Body != "을지면옥" || note.Path != "/settings/map?flag=id1" {
		t.Fatalf("note = %+v", note)
	}
	note, _ = flagPushNote(from, []string{"을지면옥", "서울숲", "한강"}, "id3")
	if note.Body != "한강 외 2곳" {
		t.Fatalf("여러 곳이면 마지막 깃발 외 몇 곳으로 적는다: %q", note.Body)
	}
	if !slices.Contains(core.PushKinds, core.PushFlag) {
		t.Fatal("pushKinds에 flag가 없습니다")
	}
}

func TestSendFlagPushSkipsPulledFlags(t *testing.T) {
	a := newDBApp(t)
	me, partner := newTestCouple(t, a)
	_, state := flagRequest(t, a, me, http.MethodPost, "", `{"name":"잘못 꽂은 곳","lat":37.5,"lng":127}`)
	pulled := state.Flags[0].ID
	_, state = flagRequest(t, a, me, http.MethodPost, "", `{"name":"한강","lat":37.52,"lng":126.93}`)
	planted := state.Flags[1].ID
	flagRequest(t, a, me, http.MethodDelete, pulled, "")

	a.sendFlagPush([]flagPush{{from: me, id: pulled}, {from: me, id: planted}})
	a.Notifying.Wait()
	var body, path string
	if err := a.DB.QueryRow(context.Background(), `select body, path from inbox_items where user_id = $1`, partner.ID).Scan(&body, &path); err != nil {
		t.Fatal(err)
	}
	if body != "한강" || path != "/settings/map?flag="+planted {
		t.Fatalf("보내기 전에 뽑은 깃발은 알림에서 빼야 한다: %q %q", body, path)
	}
}
