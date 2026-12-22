package core

import (
	"slices"
	"sync"
	"testing"
	"time"
)

func TestBatcherWaitsUntilQuiet(t *testing.T) {
	b := &Batcher[string]{quiet: 40 * time.Millisecond, maxWait: time.Second}
	var mu sync.Mutex
	var sent [][]string
	send := func(items []string) {
		mu.Lock()
		defer mu.Unlock()
		sent = append(sent, items)
	}
	now := time.Now()
	b.Add("u1", "a", now, send)
	time.Sleep(15 * time.Millisecond)
	b.Add("u1", "b", now.Add(15*time.Millisecond), send)
	b.Add("u2", "c", now, send)
	time.Sleep(120 * time.Millisecond)
	mu.Lock()
	defer mu.Unlock()
	if len(sent) != 2 {
		t.Fatalf("key마다 한 번씩 보내야 한다: %v", sent)
	}
	if !slices.ContainsFunc(sent, func(items []string) bool { return slices.Equal(items, []string{"a", "b"}) }) {
		t.Fatalf("조용해질 때까지 들어온 것을 모아 보내야 한다: %v", sent)
	}
}

func TestBatcherMaxWait(t *testing.T) {
	b := &Batcher[string]{quiet: time.Second, maxWait: 30 * time.Millisecond}
	done := make(chan []string, 1)
	send := func(items []string) { done <- items }
	first := time.Now()
	b.Add("u1", "a", first, send)
	// 처음 것에서 최대 대기 시간이 지난 뒤에 들어오면 조용한 때를 기다리지 않고 바로 보낸다.
	b.Add("u1", "b", first.Add(time.Minute), send)
	select {
	case items := <-done:
		if !slices.Equal(items, []string{"a", "b"}) {
			t.Fatalf("items = %v", items)
		}
	case <-time.After(500 * time.Millisecond):
		t.Fatal("처음 것에서 최대 대기 시간이 지나면 보내야 한다")
	}
}

func TestBatcherTake(t *testing.T) {
	b := &Batcher[string]{quiet: 20 * time.Millisecond, maxWait: time.Second}
	sent := make(chan []string, 1)
	b.Add("u1", "a", time.Now(), func(items []string) { sent <- items })
	if got := b.Take("u1"); !slices.Equal(got, []string{"a"}) {
		t.Fatalf("모아 둔 것을 꺼내야 한다: %v", got)
	}
	if got := b.Take("u1"); got != nil {
		t.Fatalf("꺼낸 뒤에는 비어 있어야 한다: %v", got)
	}
	select {
	case items := <-sent:
		t.Fatalf("꺼낸 것은 보내지 않는다: %v", items)
	case <-time.After(80 * time.Millisecond):
	}
}
