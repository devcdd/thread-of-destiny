package account

import (
	"encoding/json"
	"net/http"
	"slices"
	"testing"

	"thread-of-destiny/server/internal/core"
)

// flushDateEdits는 모아 둔 날짜 소식을 기다리지 않고 바로 남긴다.
func flushDateEdits(a *Service, users ...core.User) {
	for _, from := range users {
		for _, birthdayOf := range []string{"", users[0].ID, users[1].ID} {
			if edits := a.dateEdits.Take(dateEdit{from: from, birthdayOf: birthdayOf}.key()); edits != nil {
				a.sendDateEdits(edits)
			}
		}
	}
	a.Notifying.Wait()
}

// dateNotesOf는 u의 받은 소식을 온 순서대로 돌려준다.
func dateNotesOf(t *testing.T, a *Service, u core.User) []string {
	t.Helper()
	var res struct {
		Items []struct{ Kind, Title, Body string }
	}
	rec := call(a.HandleGetInbox, u, http.MethodGet, "")
	if err := json.Unmarshal(rec.Body.Bytes(), &res); err != nil {
		t.Fatalf("받은 소식 = %d %s", rec.Code, rec.Body)
	}
	notes := []string{}
	for _, item := range slices.Backward(res.Items) {
		if item.Kind != core.PushCouple || item.Title != "" {
			t.Errorf("날짜 소식이 아니다: %+v", item)
		}
		notes = append(notes, item.Body)
	}
	return notes
}

func TestDateEditsLeaveInboxNote(t *testing.T) {
	a := newDBApp(t)
	me, partner := newTestCouple(t, a)
	mustExec(t, a, `update users set nickname = '서연' where id::text = $1`, me.ID)
	mustExec(t, a, `update users set nickname = '도윤' where id::text = $1`, partner.ID)
	mustExec(t, a, `update couples set started_on = '2025-03-04' where id = $1`, *me.CoupleID)
	me.Nickname, partner.Nickname = "서연", "도윤"
	startOn := func(u core.User, day string) {
		t.Helper()
		if rec := call(a.HandleUpdateStartedOn, u, http.MethodPut, `{"startedOn":"`+day+`"}`); rec.Code != http.StatusNoContent {
			t.Fatalf("사귄 날 바꾸기 = %d %s", rec.Code, rec.Body)
		}
	}
	bornOn := func(u, owner core.User, day string) {
		t.Helper()
		if rec := call(a.HandlePutBirthday, u, http.MethodPut, `{"userId":"`+owner.ID+`","birthday":"`+day+`"}`); rec.Code != http.StatusNoContent {
			t.Fatalf("생일 바꾸기 = %d %s", rec.Code, rec.Body)
		}
	}
	want := func(step string, u core.User, notes ...string) {
		t.Helper()
		flushDateEdits(a, me, partner)
		if got := dateNotesOf(t, a, u); !slices.Equal(got, notes) {
			t.Fatalf("%s: 받은 소식 = %q, want %q", step, got, notes)
		}
		mustExec(t, a, `delete from inbox_items`)
	}

	startOn(me, "2025-03-04")
	want("같은 날로 저장", partner)

	startOn(me, "2025-03-05")
	startOn(me, "2025-03-02")
	want("잇달아 바꿈", partner, "서연님이 사귄 날을 2025년 3월 2일로 바꿨어요")

	startOn(me, "2025-03-05")
	startOn(me, "2025-03-02")
	want("바꿨다가 되돌림", partner)

	startOn(me, "2025-03-05")
	startOn(partner, "2025-03-01")
	flushDateEdits(a, me, partner)
	if got := dateNotesOf(t, a, partner); len(got) != 0 {
		t.Errorf("상대가 이미 다시 바꿨는데 예전 날짜를 알렸다: %q", got)
	}
	want("상대가 다시 바꿈", me, "도윤님이 사귄 날을 2025년 3월 1일로 바꿨어요")

	bornOn(me, me, "1998-05-06")
	want("내 생일 등록", partner, "서연님이 생일을 1998년 5월 6일로 등록했어요")
	bornOn(me, partner, "1997-01-02")
	want("상대 생일 등록", partner, "서연님이 도윤님 생일을 1997년 1월 2일로 등록했어요")
	bornOn(partner, partner, "1997-01-03")
	want("생일 바꿈", me, "도윤님이 생일을 1997년 1월 3일로 바꿨어요")
	bornOn(me, partner, "")
	want("상대 생일 지움", partner, "서연님이 도윤님 생일을 지웠어요")
	bornOn(me, me, "")
	bornOn(me, me, "1998-05-06")
	want("지웠다가 되돌림", partner)

	mustExec(t, a, `update users set quiet_mode = true where id::text = $1`, me.ID)
	startOn(me, "2025-03-02")
	mustExec(t, a, `update users set quiet_mode = false where id::text = $1`, me.ID)
	want("살금살금 모드로 바꾸고 모드를 끔", partner)
}

func TestPutBirthdayOnlyInCouple(t *testing.T) {
	a := newDBApp(t)
	me, _ := newTestCouple(t, a)
	other, _ := newTestCouple(t, a)
	if rec := call(a.HandlePutBirthday, me, http.MethodPut, `{"userId":"`+other.ID+`","birthday":"1998-05-06"}`); rec.Code != http.StatusNotFound {
		t.Errorf("다른 커플의 생일 바꾸기 = %d %s", rec.Code, rec.Body)
	}
	if n := countRows(t, a, `select count(*) from users where birthday is not null`); n != 0 {
		t.Errorf("다른 커플의 생일이 바뀌었다")
	}
}
