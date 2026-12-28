package pet

import (
	"context"
	"net/http"
	"slices"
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

// raise는 users의 캐릭터를 상대가 키우고 있는 것으로 만든다.
func raise(t *testing.T, a *Service, users ...core.User) {
	t.Helper()
	for _, u := range users {
		if _, err := a.DB.Exec(context.Background(), `update users set pet_gender = 'male' where id = $1`, u.ID); err != nil {
			t.Fatal(err)
		}
	}
}

func askedToday(t *testing.T, a *Service, u core.User) bool {
	t.Helper()
	return decodeOK[struct{ Mine struct{ Asked bool } }](t, call(a.HandleGetPet, u, "")).Mine.Asked
}

func TestAskPetOnceADay(t *testing.T) {
	a := newDBApp(t)
	me, partner := newTestCouple(t, a)
	raise(t, a, me, partner)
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

func TestAskToRaise(t *testing.T) {
	a := newDBApp(t)
	me, partner := newTestCouple(t, a)
	now := time.Date(2026, 12, 5, 12, 0, 0, 0, core.KST)
	a.Now = func() time.Time { return now }
	ask := func(want int) {
		t.Helper()
		if rec := call(a.HandleAskPet, me, ""); rec.Code != want {
			t.Fatalf("부르기 응답 %d %s, 기대 %d", rec.Code, rec.Body, want)
		}
		a.Notifying.Wait() // 소식이 부른 차례대로 남아야 한다
	}
	pick := func(u core.User) (picked int) {
		t.Helper()
		var wg sync.WaitGroup
		codes := make([]int, 4)
		for i := range codes {
			wg.Go(func() { codes[i] = call(a.HandlePickPetGender, u, `{"gender":"female"}`).Code })
		}
		wg.Wait()
		for _, code := range codes {
			if code == http.StatusOK {
				picked++
			}
		}
		return picked
	}

	// 둘 다 시작하지 않았을 때
	ask(http.StatusNoContent)
	ask(http.StatusConflict)
	if !askedToday(t, a, me) {
		t.Fatal("키워 달라고 한 것도 오늘 부른 것으로 보여야 합니다")
	}
	// 나만 시작했을 때. 동시에 골라도 한 번만 알린다.
	if picked := pick(me); picked != 1 {
		t.Fatalf("성별을 %d번 골랐습니다", picked)
	}
	a.Notifying.Wait() // 뒤에서 도는 알림도 a.Now를 읽는다
	now = now.Add(24 * time.Hour)
	ask(http.StatusNoContent)
	// 상대도 시작하면 같은 날이라도 놀아 달라고 부를 수 있다.
	if picked := pick(partner); picked != 1 {
		t.Fatalf("성별을 %d번 골랐습니다", picked)
	}
	if askedToday(t, a, me) {
		t.Fatal("키워 달라고 한 것이 놀아 달라고 할 차례를 썼습니다")
	}
	ask(http.StatusNoContent)

	name := me.Nickname
	if notes, want := inboxOf(t, a, partner.ID), []testNote{
		{core.PushPet, name + "님이 연인 키우기를 같이 하고 싶대요. " + name + "님 캐릭터를 키워 주세요", "/gifts/pet"},
		{core.PushPet, name + "님이 내 캐릭터를 키우기 시작했어요. " + name + "님 캐릭터도 키워 주세요", "/gifts/pet"},
		{core.PushPet, name + "님이 내 캐릭터를 키우고 있어요. " + name + "님 캐릭터도 키워 주세요", "/gifts/pet"},
		{core.PushPet, name + "님이 같이 놀고 싶대요", "/gifts/pet"},
	}; !slices.Equal(notes, want) {
		t.Fatalf("상대가 받은 소식 %+v", notes)
	}
	if notes, want := inboxOf(t, a, me.ID), []testNote{{core.PushPet, partner.Nickname + "님이 내 캐릭터를 키우기 시작했어요", "/gifts/pet?view=mine"}}; !slices.Equal(notes, want) {
		t.Fatalf("내가 받은 소식 %+v", notes)
	}
}
