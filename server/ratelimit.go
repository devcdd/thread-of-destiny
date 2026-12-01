package main

import (
	"net/http"
	"strconv"
	"sync"
	"time"
)

// rateLimiter는 키(보통 사용자 id)마다 window 안에 limit번까지만 허락한다. 서버 한 대에서만 도는 메모리 제한이라
// 다시 켜면 처음부터 센다. nginx의 IP 제한과 달리 같은 사람이 여러 기기나 IP로 두드려도 막는다.
type rateLimiter struct {
	limit  int
	window time.Duration

	mu   sync.Mutex
	hits map[string][]time.Time
}

func newRateLimiter(limit int, window time.Duration) *rateLimiter {
	return &rateLimiter{limit: limit, window: window, hits: map[string][]time.Time{}}
}

// allow는 이번 요청을 셀 수 있으면 세고 true를, 넘쳤으면 다음에 될 때까지 남은 시간과 false를 돌려준다.
// nil이면 막지 않는다. 테스트가 만드는 app에는 제한기가 없다.
func (l *rateLimiter) allow(key string, now time.Time) (time.Duration, bool) {
	if l == nil {
		return 0, true
	}
	l.mu.Lock()
	defer l.mu.Unlock()
	cutoff := now.Add(-l.window)
	recent := l.hits[key]
	for len(recent) > 0 && !recent[0].After(cutoff) {
		recent = recent[1:]
	}
	if len(recent) >= l.limit {
		l.hits[key] = recent
		return recent[0].Sub(cutoff), false
	}
	l.hits[key] = append(recent, now)
	// 한 번 두드리고 사라진 키가 쌓이지 않게 가끔 비운다.
	if len(l.hits) > 1000 {
		for k, list := range l.hits {
			if len(list) == 0 || !list[len(list)-1].After(cutoff) {
				delete(l.hits, k)
			}
		}
	}
	return 0, true
}

// tooManyRequests는 Retry-After(초)를 붙여 429로 답한다.
func tooManyRequests(w http.ResponseWriter, wait time.Duration, message string) {
	w.Header().Set("Retry-After", strconv.Itoa(max(1, int((wait+time.Second-1)/time.Second))))
	writeError(w, http.StatusTooManyRequests, message)
}
