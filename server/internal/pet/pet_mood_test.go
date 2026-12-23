package pet

import (
	"net/http"
	"slices"
	"sync"
	"testing"
	"time"

	"thread-of-destiny/server/internal/core"
)

func moodsOf(t *testing.T, a *Service, u core.User) (partners, mine *petMood) {
	t.Helper()
	got := decodeOK[struct {
		Mood *petMood
		Mine struct{ Mood *petMood }
	}](t, call(a.HandleGetPet, u, ""))
	return got.Mood, got.Mine.Mood
}

func TestReplyPetMoodOncePerMood(t *testing.T) {
	a := newDBApp(t)
	owner, partner := newTestCouple(t, a)
	now := time.Date(2026, 12, 5, 12, 0, 0, 0, core.KST)
	a.Now = func() time.Time { return now }
	pick := func(mood string) {
		t.Helper()
		if rec := call(a.HandlePetMood, owner, `{"mood":"`+mood+`"}`); rec.Code != http.StatusOK {
			t.Fatalf("%d %s", rec.Code, rec.Body)
		}
	}
	reply := func(mood, answer string) int {
		return call(a.HandleReplyPetMood, partner, `{"mood":"`+mood+`","reply":"`+answer+`"}`).Code
	}

	if code := reply("rage", "hug"); code != http.StatusConflict {
		t.Fatalf("고른 상태가 없는데 답했습니다: %d", code)
	}
	pick("rage")
	if code := reply("rage", "poke"); code != http.StatusBadRequest {
		t.Fatalf("모르는 답을 받았습니다: %d", code)
	}
	if code := reply("happy", "same"); code != http.StatusConflict {
		t.Fatalf("그새 바뀐 상태에 답했습니다: %d", code)
	}
	var wg sync.WaitGroup
	for range 8 {
		wg.Go(func() {
			if code := reply("rage", "hug"); code != http.StatusNoContent {
				t.Errorf("답하지 못했습니다: %d", code)
			}
		})
	}
	wg.Wait()
	a.Notifying.Wait() // 뒤에서 도는 알림도 a.Now를 읽는다
	now = now.Add(time.Minute)
	reply("rage", "ask")
	want := []testNote{
		{core.PushPet, partner.Nickname + "님이 '분노' 상태를 보고 꼭 안아 줬어요", "/gifts/pet?view=mine"},
		{core.PushPet, partner.Nickname + "님이 '분노' 상태를 보고 '무슨 일이야?'라고 물었어요", "/gifts/pet?view=mine"},
	}
	if notes := inboxOf(t, a, owner.ID); !slices.Equal(notes, want) {
		t.Fatalf("답한 소식 = %+v", notes)
	}
	sent, _ := moodsOf(t, a, partner)
	_, received := moodsOf(t, a, owner)
	if !slices.Equal(sent.Replies, []string{"hug", "ask"}) || !slices.Equal(received.Replies, sent.Replies) {
		t.Fatalf("보낸 답 %v, 받은 답 %v", sent.Replies, received.Replies)
	}

	// 새 상태에는 다시 답할 수 있다. 살금살금 모드면 알리지 않고 답만 남는다.
	pick("happy")
	if _, received := moodsOf(t, a, owner); len(received.Replies) != 0 {
		t.Fatalf("지난 상태의 답이 남았습니다: %v", received.Replies)
	}
	setQuiet(t, a, partner, true)
	reply("happy", "hug")
	if _, received := moodsOf(t, a, owner); !slices.Equal(received.Replies, []string{"hug"}) || len(inboxOf(t, a, owner.ID)) != len(want) {
		t.Fatalf("살금살금 모드의 답 %v, 소식 %+v", received.Replies, inboxOf(t, a, owner.ID))
	}
	now = now.Add(petMoodTTL)
	if code := reply("happy", "same"); code != http.StatusConflict {
		t.Fatalf("사라진 상태에 답했습니다: %d", code)
	}
}
