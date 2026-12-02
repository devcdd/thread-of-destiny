package main

import (
	"context"
	"errors"
	"log"
	"sync"
	"time"
)

// 접속일은 어드민의 일별 접속자 추이에만 쓰고 이만큼 지나면 지운다. 개인정보 처리방침에 같은 기간을 적어 두었다.
const activeDaysKept = 90

type activeMarks struct {
	mu   sync.Mutex
	day  string
	seen map[string]bool
}

// markActive는 오늘 접속한 사용자를 한 번만 적는다. 적지 못해도 요청은 그대로 처리한다.
func (a *app) markActive(ctx context.Context, userID string) {
	today := formatDay(dayOf(a.now()))
	m := &a.activeMarks
	m.mu.Lock()
	if m.day != today {
		m.day, m.seen = today, map[string]bool{}
	}
	if m.seen[userID] {
		m.mu.Unlock()
		return
	}
	m.seen[userID] = true
	m.mu.Unlock()
	if _, err := a.db.Exec(ctx, `insert into user_active_days (user_id, day) values ($1, $2) on conflict do nothing`, userID, today); err != nil {
		log.Printf("mark active: %v", err)
		m.mu.Lock()
		delete(m.seen, userID)
		m.mu.Unlock()
	}
}

func (a *app) pruneActiveDays(ctx context.Context) error {
	_, err := a.db.Exec(ctx, `delete from user_active_days where day < $1`, dayOf(a.now()).AddDate(0, 0, -activeDaysKept))
	return err
}

// pushStats는 서버를 켠 뒤 보낸 알림을 센다. 다시 켜면 처음부터 센다.
type pushStats struct {
	mu          sync.Mutex
	sent        int
	failed      int
	gone        int
	lastError   string
	lastErrorAt *time.Time
}

func (s *pushStats) record(err error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	switch {
	case err == nil:
		s.sent++
	case errors.Is(err, errDeviceGone):
		s.gone++
	default:
		s.failed++
		now := time.Now()
		s.lastError, s.lastErrorAt = err.Error(), &now
	}
}

type pushSnapshot struct {
	Sent int `json:"sent"`
	// 앱을 지웠거나 쓸 수 없게 된 기기라서 토큰을 지운 수
	Gone        int        `json:"gone"`
	Failed      int        `json:"failed"`
	LastError   string     `json:"lastError"`
	LastErrorAt *time.Time `json:"lastErrorAt"`
}

func (s *pushStats) snapshot() pushSnapshot {
	s.mu.Lock()
	defer s.mu.Unlock()
	return pushSnapshot{Sent: s.sent, Gone: s.gone, Failed: s.failed, LastError: s.lastError, LastErrorAt: s.lastErrorAt}
}
