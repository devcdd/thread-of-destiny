package schedule

import (
	"context"
	"net/http"
	"testing"
)

func TestScheduleOwner(t *testing.T) {
	a := newDBApp(t)
	me, partner := newTestCouple(t, a)
	stranger, _ := newTestCouple(t, a)
	if _, err := a.DB.Exec(context.Background(), `update users set nickname = '도윤' where id = $1`, partner.ID); err != nil {
		t.Fatal(err)
	}
	body := func(title, ownerID, more string) string {
		return `{"title":"` + title + `","startsOn":"2099-12-24","ownerId":"` + ownerID + `"` + more + `}`
	}
	isOwnedBy := func(s Schedule, ownerID string, registeredBy *string) bool {
		if registeredBy == nil {
			return s.AuthorID == ownerID && s.RegisteredBy == nil
		}
		return s.AuthorID == ownerID && s.RegisteredBy != nil && *s.RegisteredBy == *registeredBy
	}

	code, s := scheduleRequest(t, a, me, http.MethodPost, "", body("치과", partner.ID, ""))
	if code != http.StatusCreated || !isOwnedBy(s, partner.ID, &me.ID) {
		t.Fatalf("상대의 일정으로 등록하고 등록한 사람을 남겨야 한다: %d %+v", code, s)
	}
	if got := scheduleNotes(t, a, partner); len(got) != 1 || got[0] != "테스트님이 도윤님의 일정을 등록했어요: 12월 24일 치과" {
		t.Fatalf("누구의 일정을 등록했는지 알려야 한다: %v", got)
	}

	if _, s = scheduleRequest(t, a, me, http.MethodPut, s.ID, `{"title":"치과","startsOn":"2099-12-24","memo":"예약"}`); !isOwnedBy(s, partner.ID, &me.ID) {
		t.Fatalf("주인을 보내지 않는 예전 화면이 고쳐도 주인은 그대로여야 한다: %+v", s)
	}
	if _, s = scheduleRequest(t, a, me, http.MethodPut, s.ID, body("치과", me.ID, `,"together":true`)); !s.Together || !isOwnedBy(s, partner.ID, &me.ID) {
		t.Fatalf("함께하는 일정으로 바꿀 때는 주인과 등록한 사람을 건드리지 않아야 한다: %+v", s)
	}
	a.edits.Take(s.ID)
	if _, s = scheduleRequest(t, a, me, http.MethodPut, s.ID, body("치과", partner.ID, "")); s.Together || !isOwnedBy(s, partner.ID, &me.ID) {
		t.Fatalf("함께하는 일정을 상대의 일정으로 바꿀 수 있어야 한다: %+v", s)
	}
	a.sendScheduleEdit(a.edits.Take(s.ID))
	a.Notifying.Wait()
	if _, s = scheduleRequest(t, a, me, http.MethodPut, s.ID, body("치과", me.ID, "")); !isOwnedBy(s, me.ID, nil) {
		t.Fatalf("등록한 사람의 일정으로 돌리면 등록한 사람을 따로 남기지 않아야 한다: %+v", s)
	}
	a.sendScheduleEdit(a.edits.Take(s.ID))
	got := scheduleNotes(t, a, partner)
	if len(got) != 3 || got[1] != "테스트님이 도윤님의 일정으로 바꿨어요: 12월 24일 치과" || got[2] != "테스트님이 자기 일정으로 바꿨어요: 12월 24일 치과" {
		t.Fatalf("주인을 바꾸면 누구의 일정이 됐는지 알려야 한다: %v", got)
	}

	if code, _ := scheduleRequest(t, a, me, http.MethodPost, "", body("몰래", stranger.ID, "")); code != http.StatusBadRequest {
		t.Fatalf("다른 커플의 일정으로 등록하면 400이어야 한다: %d", code)
	}
	if code, _ := scheduleRequest(t, a, me, http.MethodPut, s.ID, body("치과", stranger.ID, "")); code != http.StatusBadRequest {
		t.Fatalf("다른 커플의 일정으로 바꾸면 400이어야 한다: %d", code)
	}
	if _, s = scheduleRequest(t, a, partner, http.MethodGet, s.ID, ""); s.AuthorID != me.ID {
		t.Fatalf("막힌 수정은 주인을 바꾸지 않아야 한다: %+v", s)
	}
}
