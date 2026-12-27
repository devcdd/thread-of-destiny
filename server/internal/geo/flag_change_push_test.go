package geo

import (
	"context"
	"net/http"
	"slices"
	"testing"
)

func TestFlagPushTellsChanges(t *testing.T) {
	a := newDBApp(t)
	me, partner := newTestCouple(t, a)
	want := func(why string, notes ...string) {
		t.Helper()
		if flags := a.flagPushes.Take(me.ID); flags != nil {
			a.sendFlagPush(flags)
		}
		a.Notifying.Wait()
		var got []string
		if err := a.DB.QueryRow(context.Background(), `with gone as (delete from inbox_items where user_id = $1 returning title || ': ' || body as note)
			select coalesce(array_agg(note order by note), '{}') from gone`, partner.ID).Scan(&got); err != nil {
			t.Fatal(err)
		}
		if !slices.Equal(got, notes) {
			t.Fatalf("%s: %q", why, got)
		}
	}
	send := func(method, id, body string) mapState {
		t.Helper()
		code, state := flagRequest(t, a, me, method, id, body)
		if code != http.StatusOK {
			t.Fatalf("%s %s: %d", method, body, code)
		}
		return state
	}
	const plant = `{"name":"한강","lat":37.52,"lng":126.93}`
	id := send(http.MethodPost, "", plant).Flags[0].ID
	send("MEMO", id, `{"memo":"돗자리"}`)
	want("꽂고 바로 고친 것은 꽂은 것만 알린다", me.Nickname+"님이 지도에 깃발을 꽂았어요: 한강")

	send(http.MethodPut, id, `{"color":"#c4697c"}`)
	send("MARKS", id, `{"marks":["star"]}`)
	send("MEMO", id, `{"memo":"돗자리"}`)
	want("색과 표시, 그대로인 메모는 알리지 않는다")

	send(http.MethodPatch, id, `{"name":"여의도"}`)
	send(http.MethodPatch, id, `{"name":"한강"}`)
	want("고쳤다가 되돌리면 알리지 않는다")

	send(http.MethodPatch, id, `{"name":"여의도"}`)
	send("MEMO", id, `{"memo":""}`)
	want("바뀐 항목을 알린다", me.Nickname+"님이 지도의 깃발을 수정했어요: 여의도 (이름, 메모)")

	send(http.MethodDelete, id, "")
	send(http.MethodPost, "", `{"name":"여의도","lat":37.52,"lng":126.93}`)
	want("뽑았다가 바로 다시 꽂으면 알리지 않는다")

	send(http.MethodPatch, id, `{"name":"밤섬"}`)
	send(http.MethodDelete, id, "")
	want("고치고 뽑으면 상대가 알던 이름으로 뽑은 것만 알린다", me.Nickname+"님이 지도에서 깃발을 뽑았어요: 여의도")
}
