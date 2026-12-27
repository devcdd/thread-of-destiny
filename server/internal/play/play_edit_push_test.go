package play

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

func TestPlayPushTellsEdits(t *testing.T) {
	a := newDBApp(t)
	me, partner := newTestCouple(t, a)
	send := func(h httpx.Handler, id, body string) PlayItem {
		t.Helper()
		r := httptest.NewRequest(http.MethodPut, "/", strings.NewReader(body))
		r.SetPathValue("id", id)
		rec := httptest.NewRecorder()
		h.ServeHTTP(rec, r.WithContext(context.WithValue(r.Context(), core.CtxKey{}, me)))
		var item PlayItem
		if err := json.Unmarshal(rec.Body.Bytes(), &item); err != nil || rec.Code >= 300 {
			t.Fatalf("%d %s", rec.Code, rec.Body)
		}
		return item
	}
	want := func(why string, notes ...string) {
		t.Helper()
		flushPushes(a, me)
		var got []string
		if err := a.DB.QueryRow(context.Background(), `with gone as (delete from inbox_items where user_id = $1 returning title || ': ' || body as note)
			select coalesce(array_agg(note), '{}') from gone`, partner.ID).Scan(&got); err != nil {
			t.Fatal(err)
		}
		if !slices.Equal(got, notes) {
			t.Fatalf("%s: %q", why, got)
		}
	}
	id := send(a.HandleCreatePlay, "", `{"title":"호프","category":"movie","memo":""}`).ID
	send(a.HandleUpdatePlay, id, `{"title":"호프","category":"movie","memo":"심야로"}`)
	want("추가하고 바로 고친 것은 추가한 것만 알린다", me.Nickname+"님이 놀도감에 볼 영화를 추가했어요: 호프")

	send(a.HandleUpdatePlay, id, `{"title":"호프","category":"movie","memo":"심야로"}`)
	want("그대로 저장하면 알리지 않는다")

	send(a.HandleUpdatePlay, id, `{"title":"호프","category":"movie","memo":"조조로","seenOn":"2026-05-06"}`)
	want("고치면서 본 날을 처음 적으면 체크한 것만 알린다", me.Nickname+"님이 놀도감에 본 영화를 체크했어요: 호프")

	send(a.HandleUpdatePlay, id, `{"title":"호프","category":"movie","memo":"조조로","seenOn":"2026-05-07","seenTime":"19:00"}`)
	want("바뀐 항목을 알린다", me.Nickname+"님이 놀도감 영화를 수정했어요: 호프 (본 날)")

	if _, err := a.DB.Exec(context.Background(), `update play_items set photo_id = gen_random_uuid(), photo_width = 1, photo_height = 1 where id::text = $1`, id); err != nil {
		t.Fatal(err)
	}
	send(a.HandleDeletePlayPoster, id, "")
	want("포스터를 빼도 알린다", me.Nickname+"님이 놀도감 영화를 수정했어요: 호프 (포스터)")

	send(a.HandleSetPlaySeen, id, `{"seen":false}`)
	want("체크를 풀면 알린다", me.Nickname+"님이 놀도감에서 본 것의 체크를 풀었어요: 호프")

	r := httptest.NewRequest(http.MethodDelete, "/", nil)
	r.SetPathValue("id", id)
	httpx.Handler(a.HandleDeletePlay).ServeHTTP(httptest.NewRecorder(), r.WithContext(context.WithValue(r.Context(), core.CtxKey{}, me)))
	want("지우면 알린다", me.Nickname+"님이 놀도감에서 영화를 지웠어요: 호프")
}
