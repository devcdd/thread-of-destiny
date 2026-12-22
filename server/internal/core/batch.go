package core

import (
	"sync"
	"time"
)

const (
	// 이만큼 더 들어오지 않으면 그동안 모은 것을 보낸다.
	batchQuiet = time.Minute
	// 계속 들어와도 처음 것에서 이만큼 지나면 보낸다.
	batchMaxWait = 5 * time.Minute
)

type batch[T any] struct {
	items []T
	first time.Time
	timer *time.Timer
}

// Batcher는 같은 key로 연달아 들어온 것을 모았다가 한 번에 넘긴다. 상대에게 알림이 여러 번 가지 않게 하는 데 쓴다.
// 메모리에만 두어서 서버가 다시 켜지면 모아 둔 것은 보내지 못하고 사라진다.
type Batcher[T any] struct {
	mu      sync.Mutex
	pending map[string]*batch[T]
	// 테스트가 기다리는 시간을 줄이려고 바꾼다. 0이면 위 상수를 쓴다.
	quiet, maxWait time.Duration
}

// Add는 item을 key로 모으고, 조용한 때가 오면 send로 들어온 순서대로 넘긴다.
func (b *Batcher[T]) Add(key string, item T, now time.Time, send func(items []T)) {
	quiet, maxWait := b.quiet, b.maxWait
	if quiet == 0 {
		quiet, maxWait = batchQuiet, batchMaxWait
	}
	b.mu.Lock()
	defer b.mu.Unlock()
	if b.pending == nil {
		b.pending = map[string]*batch[T]{}
	}
	current := b.pending[key]
	if current == nil {
		current = &batch[T]{first: now}
		b.pending[key] = current
	} else {
		current.timer.Stop()
	}
	current.items = append(current.items, item)
	wait := min(quiet, current.first.Add(maxWait).Sub(now))
	current.timer = time.AfterFunc(max(wait, 0), func() {
		b.mu.Lock()
		// 타이머를 멈추기 직전에 이미 울렸으면 새 묶음이 자리를 차지하고 있어서 그대로 둔다.
		if b.pending[key] != current {
			b.mu.Unlock()
			return
		}
		delete(b.pending, key)
		items := current.items
		b.mu.Unlock()
		send(items)
	})
}

// Take는 key로 모아 둔 것을 꺼내고 보내지 않게 한다. 모아 둔 것이 없으면 nil이다.
func (b *Batcher[T]) Take(key string) []T {
	b.mu.Lock()
	defer b.mu.Unlock()
	current := b.pending[key]
	if current == nil {
		return nil
	}
	current.timer.Stop()
	delete(b.pending, key)
	return current.items
}
