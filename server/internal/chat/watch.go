package chat

import (
	"net/http"
	"sync"
	"time"

	"thread-of-destiny/server/internal/core"
	"thread-of-destiny/server/internal/httpx"
)

// 보고 있다는 말이 이만큼 끊기면 떠난 것으로 본다. 화면이 알리는 주기보다 길어서 한 번 놓쳐도 이어진다.
const watchLife = 30 * time.Second

// watchers는 앱 밖에서 채팅을 보고 있다고 알린 사람과 마지막으로 알린 때다. API key로는 변경 스트림을 열 수 없어서 Changes가 이 화면을 모른다.
type watchers struct {
	mu     sync.Mutex
	seenAt map[string]map[string]time.Time
}

func (w *watchers) see(coupleID, userID string) {
	w.mu.Lock()
	defer w.mu.Unlock()
	if w.seenAt == nil {
		w.seenAt = map[string]map[string]time.Time{}
	}
	if w.seenAt[coupleID] == nil {
		w.seenAt[coupleID] = map[string]time.Time{}
	}
	w.seenAt[coupleID][userID] = time.Now()
}

func (w *watchers) leave(coupleID, userID string) {
	w.mu.Lock()
	defer w.mu.Unlock()
	delete(w.seenAt[coupleID], userID)
	if len(w.seenAt[coupleID]) == 0 {
		delete(w.seenAt, coupleID)
	}
}

// isPartnerWatching은 userID의 상대가 앱 밖에서 지금 채팅을 보고 있는지다.
func (w *watchers) isPartnerWatching(coupleID, userID string) bool {
	w.mu.Lock()
	defer w.mu.Unlock()
	for id, at := range w.seenAt[coupleID] {
		if id != userID && time.Since(at) < watchLife {
			return true
		}
	}
	return false
}

// POST /api/chat/watch — 앱 밖에서 채팅을 보고 있다고 알린다. 보는 동안 주기마다 다시 부른다.
// 그동안 상대가 보낸 말은 바로 푸시하지 않고, 읽기를 기다렸다가 읽지 않았을 때만 알린다. 채팅이 아닌 푸시는 그대로 간다.
func (a *Service) HandleWatch(w http.ResponseWriter, r *http.Request) error {
	u := core.CurrentUser(r)
	a.watching.see(*u.CoupleID, u.ID)
	return httpx.NoContent(w)
}

// DELETE /api/chat/watch — 채팅에서 눈을 뗐다고 알린다. 알리지 않고 떠난 화면은 watchLife가 지나면 잊는다.
func (a *Service) HandleUnwatch(w http.ResponseWriter, r *http.Request) error {
	u := core.CurrentUser(r)
	a.watching.leave(*u.CoupleID, u.ID)
	return httpx.NoContent(w)
}
