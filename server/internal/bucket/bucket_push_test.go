package bucket

import (
	"context"
	"net/http"
	"slices"
	"testing"

	"thread-of-destiny/server/internal/core"
)

// 내가 담은 것을 알림이 나가기 전에 상대가 이뤄도, 내가 이룬 것으로 알리지 않는다.
func TestBucketPushTellsWhoDidIt(t *testing.T) {
	a := newDBApp(t)
	me, partner := newTestCouple(t, a)
	_, item := bucketRequest(t, a, me, http.MethodPost, "", `{"title":"한라산 오르기","categories":["do"]}`)
	if code, _ := bucketRequest(t, a, partner, http.MethodPatch, item.ID, `{"done":true}`); code != http.StatusOK {
		t.Fatalf("체크: %d", code)
	}
	flushPushes(a, me)
	flushPushes(a, partner)
	for _, c := range []struct {
		to    core.User
		title string
	}{{partner, me.Nickname + "님의 새 버킷리스트"}, {me, partner.Nickname + "님이 버킷리스트를 이뤘어요"}} {
		var titles []string
		if err := a.DB.QueryRow(context.Background(), `select array_agg(title) from inbox_items where user_id = $1`, c.to.ID).Scan(&titles); err != nil {
			t.Fatal(err)
		}
		if !slices.Equal(titles, []string{c.title}) {
			t.Errorf("titles = %q, want %q", titles, c.title)
		}
	}
}

func TestBucketPushNote(t *testing.T) {
	from := core.User{Nickname: "도윤"}
	open := core.PushedItem{ID: "open", Name: "한라산 오르기"}
	done := core.PushedItem{ID: "done", Name: "라멘 먹기", Done: true}
	for _, c := range []struct {
		items       []core.PushedItem
		title, body string
	}{
		{[]core.PushedItem{open}, "도윤님의 새 버킷리스트", "한라산 오르기"},
		{[]core.PushedItem{done}, "도윤님이 버킷리스트를 이뤘어요", "라멘 먹기"},
		{[]core.PushedItem{open, open, open}, "도윤님이 버킷리스트에 3개를 담았어요", "한라산 오르기 외 2개"},
		{[]core.PushedItem{done, done}, "도윤님이 버킷리스트 2개를 이뤘어요", "라멘 먹기 외 1개"},
		{[]core.PushedItem{done, open, open}, "도윤님이 버킷리스트에 2개를 담고 1개를 이뤘어요", "한라산 오르기 외 2개"},
	} {
		note := bucketPushNote(from, c.items)
		if note.Kind != core.PushBucket || note.Title != c.title || note.Body != c.body || note.Path != "/gifts/bucket?item="+c.items[len(c.items)-1].ID {
			t.Errorf("note = %+v, want %q %q", note, c.title, c.body)
		}
	}
}
