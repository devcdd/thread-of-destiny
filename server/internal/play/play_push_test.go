package play

import (
	"testing"

	"thread-of-destiny/server/internal/core"
)

func TestPlayPushNote(t *testing.T) {
	from := core.User{Nickname: "도윤"}
	unseen := core.PushedItem{ID: "unseen", Name: "호프", Category: "movie", New: true}
	seen := core.PushedItem{ID: "seen", Name: "시카고", Category: "show", New: true, Done: true}
	checked := core.PushedItem{ID: "checked", Name: "위키드", Category: "show", Done: true}
	for _, c := range []struct {
		items       []core.PushedItem
		title, body string
	}{
		{[]core.PushedItem{unseen}, "도윤님이 놀도감에 볼 영화를 추가했어요", "호프"},
		{[]core.PushedItem{seen}, "도윤님이 놀도감에 본 공연을 추가했어요", "시카고"},
		{[]core.PushedItem{unseen, unseen}, "도윤님이 놀도감에 볼 것 2개를 추가했어요", "호프 외 1개"},
		{[]core.PushedItem{seen, seen, seen}, "도윤님이 놀도감에 본 것 3개를 추가했어요", "시카고 외 2개"},
		{[]core.PushedItem{unseen, seen}, "도윤님이 놀도감에 2개를 추가했어요", "시카고 외 1개"},
		{[]core.PushedItem{checked}, "도윤님이 놀도감에 본 공연을 체크했어요", "위키드"},
		{[]core.PushedItem{checked, checked}, "도윤님이 놀도감에 본 것 2개를 체크했어요", "위키드 외 1개"},
		{[]core.PushedItem{unseen, checked, unseen}, "도윤님이 놀도감에 볼 것 2개를 추가하고 본 것 1개를 체크했어요", "호프 외 2개"},
	} {
		note := playPushNote(from, c.items)
		if note.Kind != core.PushPlay || note.Title != c.title || note.Body != c.body || note.Path != "/gifts/plays?item="+c.items[len(c.items)-1].ID {
			t.Errorf("note = %+v, want %q %q", note, c.title, c.body)
		}
	}
}
