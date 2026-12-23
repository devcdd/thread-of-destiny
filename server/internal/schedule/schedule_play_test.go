package schedule

import (
	"context"
	"net/http"
	"testing"

	"thread-of-destiny/server/internal/core"
)

func TestSchedulePlay(t *testing.T) {
	a := newDBApp(t)
	me, partner := newTestCouple(t, a)
	stranger, _ := newTestCouple(t, a)
	newPlay := func(u core.User) (id string) {
		t.Helper()
		if err := a.DB.QueryRow(context.Background(), `insert into play_items (couple_id, author_id, title, category) values ($1, $2, '호프', 'movie') returning id::text`, u.CoupleID, u.ID).Scan(&id); err != nil {
			t.Fatal(err)
		}
		return id
	}
	play, others := newPlay(me), newPlay(stranger)

	code, linked := scheduleRequest(t, a, me, http.MethodPost, "", `{"title":"호프 보기","startsOn":"2026-12-24","playId":"`+play+`"}`)
	if code != http.StatusCreated || linked.PlayID == nil || *linked.PlayID != play {
		t.Fatalf("놀도감 작품을 잇지 못했다: %d %+v", code, linked)
	}
	if code, s := scheduleRequest(t, a, me, http.MethodPost, "", `{"title":"x","startsOn":"2026-12-24","playId":"`+others+`"}`); code != http.StatusCreated || s.PlayID != nil {
		t.Fatalf("다른 커플의 작품은 이으면 안 된다: %d %+v", code, s)
	}
	if code, s := scheduleRequest(t, a, partner, http.MethodPut, linked.ID, `{"title":"호프","startsOn":"2026-12-25"}`); code != http.StatusOK || s.PlayID == nil || *s.PlayID != play {
		t.Fatalf("playId를 안 보내면 이은 것을 그대로 둬야 한다: %d %+v", code, s)
	}
	if code, s := scheduleRequest(t, a, partner, http.MethodPut, linked.ID, `{"title":"호프","startsOn":"2026-12-25","playId":""}`); code != http.StatusOK || s.PlayID != nil {
		t.Fatalf("빈 글자를 보내면 이은 것을 풀어야 한다: %d %+v", code, s)
	}
	if code, s := scheduleRequest(t, a, me, http.MethodPut, linked.ID, `{"title":"호프","startsOn":"2026-12-25","playId":"`+play+`"}`); code != http.StatusOK || s.PlayID == nil {
		t.Fatalf("고칠 때 다시 잇지 못했다: %d %+v", code, s)
	}
	if _, err := a.DB.Exec(context.Background(), `update schedules set from_dex = true where id::text = $1`, linked.ID); err != nil {
		t.Fatal(err)
	}
	if code, s := scheduleRequest(t, a, me, http.MethodGet, linked.ID, ""); code != http.StatusOK || !s.FromSeen {
		t.Fatalf("본 날로 생긴 일정인지 알려야 한다: %d %+v", code, s)
	}
	if code, s := scheduleRequest(t, a, me, http.MethodPut, linked.ID, `{"title":"호프","startsOn":"2026-12-25"}`); code != http.StatusOK || s.FromSeen {
		t.Fatalf("사람이 고친 일정은 본 날을 더 따라가지 않아야 한다: %d %+v", code, s)
	}
	if _, err := a.DB.Exec(context.Background(), `delete from play_items where id::text = $1`, play); err != nil {
		t.Fatal(err)
	}
	if code, s := scheduleRequest(t, a, me, http.MethodGet, linked.ID, ""); code != http.StatusOK || s.PlayID != nil {
		t.Fatalf("작품을 지우면 일정은 남고 이은 것만 풀려야 한다: %d %+v", code, s)
	}
}
