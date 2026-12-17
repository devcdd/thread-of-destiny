package geo

import (
	"slices"
	"sync"
	"testing"
	"time"

	"thread-of-destiny/server/internal/core"
)

func TestFlagPushesBatchUntilQuiet(t *testing.T) {
	p := &flagPushes{quiet: 40 * time.Millisecond, maxWait: time.Second}
	var mu sync.Mutex
	var sent [][]string
	send := func(_ core.User, ids []string) {
		mu.Lock()
		defer mu.Unlock()
		sent = append(sent, ids)
	}
	me := core.User{ID: "u1", Nickname: "나"}
	now := time.Now()
	p.add(me, "a", now, send)
	time.Sleep(15 * time.Millisecond)
	p.add(me, "b", now.Add(15*time.Millisecond), send)
	p.add(core.User{ID: "u2"}, "c", now, send)
	time.Sleep(120 * time.Millisecond)
	mu.Lock()
	defer mu.Unlock()
	if len(sent) != 2 {
		t.Fatalf("사람마다 한 번씩 보내야 한다: %v", sent)
	}
	if !slices.ContainsFunc(sent, func(ids []string) bool { return slices.Equal(ids, []string{"a", "b"}) }) {
		t.Fatalf("조용해질 때까지 꽂은 깃발을 모아 보내야 한다: %v", sent)
	}
}

func TestFlagPushesMaxWait(t *testing.T) {
	p := &flagPushes{quiet: time.Second, maxWait: 30 * time.Millisecond}
	done := make(chan []string, 1)
	first := time.Now()
	p.add(core.User{ID: "u1"}, "a", first, func(_ core.User, ids []string) { done <- ids })
	// 첫 깃발에서 최대 대기 시간이 지난 뒤에 꽂으면 조용한 때를 기다리지 않고 바로 보낸다.
	p.add(core.User{ID: "u1"}, "b", first.Add(time.Minute), func(_ core.User, ids []string) { done <- ids })
	select {
	case ids := <-done:
		if !slices.Equal(ids, []string{"a", "b"}) {
			t.Fatalf("ids = %v", ids)
		}
	case <-time.After(500 * time.Millisecond):
		t.Fatal("첫 깃발에서 최대 대기 시간이 지나면 보내야 한다")
	}
}

func TestFlagPushNote(t *testing.T) {
	from := core.User{Nickname: "연두"}
	if _, ok := flagPushNote(from, nil, ""); ok {
		t.Fatal("다 뽑은 깃발은 알리지 않는다")
	}
	note, _ := flagPushNote(from, []string{"을지면옥"}, "id1")
	if note.Kind != core.PushFlag || note.Title != "연두님이 지도에 깃발을 꽂았어요" || note.Body != "을지면옥" || note.Path != "/settings/map?flag=id1" {
		t.Fatalf("note = %+v", note)
	}
	note, _ = flagPushNote(from, []string{"을지면옥", "서울숲", "한강"}, "id3")
	if note.Body != "한강 외 2곳" {
		t.Fatalf("여러 곳이면 마지막 깃발 외 몇 곳으로 적는다: %q", note.Body)
	}
	if !slices.Contains(core.PushKinds, core.PushFlag) {
		t.Fatal("pushKinds에 flag가 없습니다")
	}
}
