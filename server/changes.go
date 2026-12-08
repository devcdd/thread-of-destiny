package main

import (
	"context"
	"log"
	"net/http"
	"sync"
	"time"
)

// 변경 번호. 커플마다 영역별로 바뀐 횟수를 세어 두고, 화면은 GET /api/changes 하나만 자주 물어서 번호가 달라진 영역만 다시 받는다.
// 서버가 한 대라 메모리에만 둔다. 서버를 다시 켜면 0부터 세므로, 화면은 boot가 달라지면 모두 다시 받는다.
// 영역 이름은 화면의 apps/web/src/changes.ts와 같다.
const (
	areaMe        = "me"
	areaDiary     = "diary"
	areaSchedules = "schedules"
	areaDecide    = "decide"
	areaGifts     = "gifts"
	areaPet       = "pet"
	areaPoke      = "poke"
	areaMap       = "map"
	areaInbox     = "inbox"
	areaBucket    = "bucket"
	areaFood      = "food"
)

var changeAreas = []string{areaMe, areaDiary, areaSchedules, areaDecide, areaGifts, areaPet, areaPoke, areaMap, areaInbox, areaBucket, areaFood}

// 화면 하나가 쓴 횟수를 기억해 두는 시간과 커플마다 기억하는 화면 수.
// 기억에서 빠진 화면은 자기가 쓴 만큼을 남이 바꾼 것으로 보고 한 번 다시 받을 뿐이다.
const (
	changeClientTTL = 24 * time.Hour
	changeClientMax = 32
)

// 화면이 X-Client-Id로 보내는 이름의 최대 길이
const clientIDMaxLen = 64

type changeLog struct {
	mu      sync.Mutex
	couples map[string]*coupleChanges
}

type coupleChanges struct {
	total map[string]int64
	// 화면마다 자기가 올린 번호. 자기가 쓴 것은 이미 화면에 반영돼 있어서 그 화면에 알려 줄 번호에서 뺀다.
	own map[string]*clientChanges
}

type clientChanges struct {
	revs map[string]int64
	at   time.Time
}

// bump는 coupleID의 areas가 바뀌었다고 적는다. clientID가 비어 있으면 누가 썼는지 따지지 않고 모든 화면에 알린다.
func (c *changeLog) bump(coupleID, clientID string, now time.Time, areas ...string) {
	c.mu.Lock()
	defer c.mu.Unlock()
	if c.couples == nil {
		c.couples = map[string]*coupleChanges{}
	}
	couple := c.couples[coupleID]
	if couple == nil {
		couple = &coupleChanges{total: map[string]int64{}, own: map[string]*clientChanges{}}
		c.couples[coupleID] = couple
	}
	for _, area := range areas {
		couple.total[area]++
	}
	if clientID == "" {
		return
	}
	client := couple.own[clientID]
	if client == nil {
		couple.forget(now)
		client = &clientChanges{revs: map[string]int64{}}
		couple.own[clientID] = client
	}
	client.at = now
	for _, area := range areas {
		client.revs[area]++
	}
}

// forget은 오래 쓰지 않은 화면을 지우고, 그래도 꽉 찼으면 가장 오래된 화면 하나를 더 지운다.
func (c *coupleChanges) forget(now time.Time) {
	oldest := ""
	for id, client := range c.own {
		if now.Sub(client.at) > changeClientTTL {
			delete(c.own, id)
			continue
		}
		if oldest == "" || client.at.Before(c.own[oldest].at) {
			oldest = id
		}
	}
	if len(c.own) >= changeClientMax {
		delete(c.own, oldest)
	}
}

// revsFor는 clientID 화면이 아닌 곳에서 바뀐 횟수를 영역별로 돌려준다. 모든 영역이 들어 있다.
func (c *changeLog) revsFor(coupleID, clientID string, now time.Time) map[string]int64 {
	revs := make(map[string]int64, len(changeAreas))
	c.mu.Lock()
	defer c.mu.Unlock()
	couple := c.couples[coupleID]
	for _, area := range changeAreas {
		revs[area] = 0
		if couple != nil {
			revs[area] = couple.total[area]
		}
	}
	if couple == nil {
		return revs
	}
	if client := couple.own[clientID]; client != nil {
		// 계속 물어 오는 화면은 지우지 않는다.
		client.at = now
		for area, own := range client.revs {
			revs[area] -= own
		}
	}
	return revs
}

func clientIDOf(r *http.Request) string {
	id := r.Header.Get("X-Client-Id")
	if len(id) > clientIDMaxLen {
		return ""
	}
	return id
}

// touches는 h가 성공하면 요청한 사람의 커플에서 areas가 바뀌었다고 적는다.
// 번호를 본 화면이 커밋 전 데이터를 받아 가지 않게, h가 답을 다 쓴 뒤에 적는다.
func (a *app) touches(h http.HandlerFunc, areas ...string) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		rec := &statusRecorder{ResponseWriter: w}
		h(rec, r)
		u := currentUser(r)
		if u.CoupleID == nil || rec.status >= http.StatusMultipleChoices {
			return
		}
		a.changes.bump(*u.CoupleID, clientIDOf(r), a.now(), areas...)
	}
}

// touchUser는 어드민이나 서버가 userID의 데이터를 바꿨을 때 그 사람의 커플에 알린다. 실패해도 요청은 그대로 둔다.
func (a *app) touchUser(ctx context.Context, userID string, areas ...string) {
	var coupleID *string
	if err := a.db.QueryRow(ctx, `select couple_id::text from users where id::text = $1`, userID).Scan(&coupleID); err != nil {
		log.Printf("touch user: %v", err)
		return
	}
	if coupleID != nil {
		a.changes.bump(*coupleID, "", a.now(), areas...)
	}
}

// GET /api/changes — 이 화면 말고 다른 곳에서 우리 커플의 무엇이 바뀌었는지 영역별 번호로 알려 준다.
// 화면은 지난번에 받은 번호와 다른 영역만 다시 받는다.
func (a *app) handleChanges(w http.ResponseWriter, r *http.Request) {
	u := currentUser(r)
	writeJSON(w, http.StatusOK, map[string]any{
		"boot": a.startedAt.UnixMilli(),
		"revs": a.changes.revsFor(*u.CoupleID, clientIDOf(r), a.now()),
	})
}
