package pet

import (
	"context"
	"net/http"
	"sync"
	"testing"
	"time"

	"thread-of-destiny/server/internal/core"
)

type testNote struct{ Kind, Body, Path string }

// inboxOf는 userID가 받은 소식을 온 순서대로 읽는다.
func inboxOf(t *testing.T, a *Service, userID string) []testNote {
	t.Helper()
	a.Notifying.Wait()
	rows, err := a.DB.Query(context.Background(), `select kind, body, path from inbox_items where user_id = $1 order by created_at, id`, userID)
	if err != nil {
		t.Fatal(err)
	}
	defer rows.Close()
	var notes []testNote
	for rows.Next() {
		var n testNote
		if err := rows.Scan(&n.Kind, &n.Body, &n.Path); err != nil {
			t.Fatal(err)
		}
		notes = append(notes, n)
	}
	return notes
}

func setQuiet(t *testing.T, a *Service, u core.User, on bool) {
	t.Helper()
	if _, err := a.DB.Exec(context.Background(), `update users set quiet_mode = $2 where id = $1`, u.ID, on); err != nil {
		t.Fatal(err)
	}
}

func askedToday(t *testing.T, a *Service, u core.User) bool {
	t.Helper()
	return decodeOK[struct{ Mine struct{ Asked bool } }](t, call(a.HandleGetPet, u, "")).Mine.Asked
}

func TestAskPetOnceADay(t *testing.T) {
	a := newDBApp(t)
	me, partner := newTestCouple(t, a)
	// 한국 시간으로는 이튿날 0시 직전이다.
	now := time.Date(2026, 12, 5, 14, 59, 0, 0, time.UTC)
	a.Now = func() time.Time { return now }

	setQuiet(t, a, me, true)
	if rec := call(a.HandleAskPet, me, ""); rec.Code != http.StatusConflict {
		t.Fatalf("살금살금 모드에서는 부를 수 없어야 합니다: %d", rec.Code)
	}
	setQuiet(t, a, me, false)
	if askedToday(t, a, me) {
		t.Fatal("부르지 못했으면 오늘 차례가 남아 있어야 합니다")
	}

	// 두 기기에서 동시에 눌러도 한 번만 간다.
	codes := make([]int, 8)
	var wg sync.WaitGroup
	for i := range codes {
		wg.Go(func() { codes[i] = call(a.HandleAskPet, me, "").Code })
	}
	wg.Wait()
	sent := 0
	for _, code := range codes {
		if code == http.StatusNoContent {
			sent++
		} else if code != http.StatusConflict {
			t.Fatalf("응답 코드 %v", codes)
		}
	}
	want := testNote{core.PushPet, me.Nickname + "님이 같이 놀고 싶대요", "/gifts/pet"}
	if notes := inboxOf(t, a, partner.ID); sent != 1 || len(notes) != 1 || notes[0] != want {
		t.Fatalf("한 번만 가야 합니다: %v %v", codes, notes)
	}
	if !askedToday(t, a, me) || askedToday(t, a, partner) {
		t.Fatal("부른 사람만 오늘 차례를 썼어야 합니다")
	}

	now = now.Add(2 * time.Minute)
	if askedToday(t, a, me) {
		t.Fatal("한국 날짜가 바뀌면 다시 부를 수 있어야 합니다")
	}
	if rec := call(a.HandleAskPet, me, ""); rec.Code != http.StatusNoContent {
		t.Fatalf("%d %s", rec.Code, rec.Body)
	}
	if notes := inboxOf(t, a, partner.ID); len(notes) != 2 {
		t.Fatalf("이튿날에는 다시 가야 합니다: %v", notes)
	}
}
