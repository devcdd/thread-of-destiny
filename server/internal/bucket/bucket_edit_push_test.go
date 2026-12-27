package bucket

import (
	"context"
	"net/http"
	"slices"
	"testing"

	"thread-of-destiny/server/internal/core"
)

func TestBucketPushTellsEdits(t *testing.T) {
	a := newDBApp(t)
	me, partner := newTestCouple(t, a)
	notes := func() []string {
		t.Helper()
		flushPushes(a, partner)
		var got []string
		if err := a.DB.QueryRow(context.Background(), `select coalesce(array_agg(title || ': ' || body), '{}') from inbox_items where user_id = $1`, me.ID).Scan(&got); err != nil {
			t.Fatal(err)
		}
		return got
	}
	_, item := bucketRequest(t, a, me, http.MethodPost, "", `{"title":"한라산","categories":["do"]}`)
	put := func(body string) {
		t.Helper()
		if code, _ := bucketRequest(t, a, partner, http.MethodPut, item.ID, body); code != http.StatusOK {
			t.Fatalf("수정: %d", code)
		}
	}

	put(`{"title":"한라산","categories":["do"],"memo":"봄에"}`)
	put(`{"title":"한라산","categories":["do"],"memo":""}`)
	if got := notes(); len(got) != 0 {
		t.Fatalf("고쳤다가 되돌리면 알리지 않는다: %q", got)
	}
	put(`{"title":"한라산 오르기","categories":["do"],"memo":"봄에"}`)
	if got, want := notes(), []string{partner.Nickname + "님이 버킷리스트를 수정했어요: 한라산 오르기 (제목, 메모)"}; !slices.Equal(got, want) {
		t.Fatalf("notes = %q, want %q", got, want)
	}

	if _, err := a.DB.Exec(context.Background(), `delete from inbox_items`); err != nil {
		t.Fatal(err)
	}
	var fields string
	if err := a.DB.QueryRow(context.Background(), `select `+bucketFields+` from bucket_items b where b.id::text = $1`, item.ID).Scan(&fields); err != nil {
		t.Fatal(err)
	}
	if _, err := a.DB.Exec(context.Background(), `update bucket_items set photo_id = gen_random_uuid() where id::text = $1`, item.ID); err != nil {
		t.Fatal(err)
	}
	a.queuePush(context.Background(), partner, core.ItemPush{ID: item.ID, EditedFrom: fields})
	if got, want := notes(), []string{partner.Nickname + "님이 버킷리스트에 사진을 남겼어요: 한라산 오르기"}; !slices.Equal(got, want) {
		t.Fatalf("notes = %q, want %q", got, want)
	}

	undo := func() {
		t.Helper()
		if code, _ := bucketRequest(t, a, partner, http.MethodPatch, item.ID, `{"done":false}`); code != http.StatusOK {
			t.Fatalf("체크 풀기: %d", code)
		}
	}
	undo()
	if got := notes(); len(got) != 1 {
		t.Fatalf("이루지 않은 것을 풀면 알리지 않는다: %q", got)
	}
	if _, err := a.DB.Exec(context.Background(), `update bucket_items set done_at = now(), done_by = $2 where id::text = $1`, item.ID, me.ID); err != nil {
		t.Fatal(err)
	}
	undo()
	if got := notes(); !slices.Contains(got, partner.Nickname+"님이 이룬 버킷리스트의 체크를 풀었어요: 한라산 오르기") {
		t.Fatalf("체크를 풀면 알린다: %q", got)
	}
	bucketRequest(t, a, partner, http.MethodDelete, item.ID, "")
	if got := notes(); !slices.Contains(got, partner.Nickname+"님이 버킷리스트에서 1개를 지웠어요: 한라산 오르기") {
		t.Fatalf("지우면 알린다: %q", got)
	}
}
