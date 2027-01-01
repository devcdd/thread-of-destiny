package core

import (
	"context"
	"encoding/json"
	"fmt"
	"log"
	"net/http"
	"slices"
	"sync"
	"time"

	"thread-of-destiny/server/internal/httpx"
)

// 변경 번호. 커플마다 영역별로 바뀐 횟수를 세어 두고, 화면은 번호가 달라진 영역만 다시 받는다.
// 화면은 GET /api/changes/stream을 열어 두고 번호가 바뀔 때마다 받는다. 스트림이 붙지 않는 동안에는 GET /api/changes를 자주 묻는다.
// 서버가 한 대라 메모리에만 둔다. 서버를 다시 켜면 0부터 세므로, 화면은 boot가 달라지면 모두 다시 받는다.
// 영역 이름은 화면의 apps/web/src/app/changes.ts와 같다.
const (
	AreaMe        = "me"
	AreaDiary     = "diary"
	AreaSchedules = "schedules"
	AreaDecide    = "decide"
	AreaGifts     = "gifts"
	AreaPet       = "pet"
	AreaPoke      = "poke"
	AreaMap       = "map"
	AreaInbox     = "inbox"
	AreaBucket    = "bucket"
	AreaFood      = "food"
	AreaPlay      = "play"
	AreaBalance   = "balance"
	AreaBooth     = "booth"
	AreaChat      = "chat"
	AreaDeco      = "deco"
	AreaMeetTalk  = "meetTalk"
	AreaRoom      = "room"
	AreaMeetFind  = "meetFind"
	AreaPetTask   = "petTask"
	AreaKeepsake  = "meetKeepsake"
	AreaPetBadge  = "petBadge"
	AreaGarden    = "meetGarden"
	AreaMeetPhoto = "meetPhoto"
)

var changeAreas = []string{AreaMe, AreaDiary, AreaSchedules, AreaDecide, AreaGifts, AreaPet, AreaPoke, AreaMap, AreaInbox, AreaBucket, AreaFood, AreaPlay, AreaBalance, AreaBooth, AreaChat, AreaDeco, AreaMeetTalk, AreaRoom, AreaMeetFind, AreaPetTask, AreaKeepsake, AreaPetBadge, AreaGarden, AreaMeetPhoto}

// 화면 하나가 쓴 횟수를 기억해 두는 시간과 커플마다 기억하는 화면 수.
// 기억에서 빠진 화면은 자기가 쓴 만큼을 남이 바꾼 것으로 보고 한 번 다시 받을 뿐이다.
const (
	changeClientTTL = 24 * time.Hour
	changeClientMax = 32
)

// 화면이 X-Client-Id로 보내는 이름의 최대 길이
const clientIDMaxLen = 64

const (
	// 화면은 이 줄이 끊기면 연결이 죽었다고 본다(changes.ts). 와이파이가 바뀌어 조용히 죽은 연결 때문에 채팅이 늦지 않게 자주 보낸다. nginx도 120초 동안 조용한 연결을 끊는다.
	changeStreamPing = 10 * time.Second
	// 스트림은 열 때만 로그인을 확인해서, 탈퇴하거나 연결이 끊긴 사람이 계속 붙어 있지 않게 이만큼 지나면 닫는다. 화면이 바로 다시 연다.
	changeStreamLife = 15 * time.Minute
	// 받는 쪽이 멈춘 연결에 쓰다가 핸들러가 붙잡히지 않게 한다.
	changeStreamWriteTimeout = 10 * time.Second
)

type changeLog struct {
	mu      sync.Mutex
	couples map[string]*coupleChanges
}

type coupleChanges struct {
	total map[string]int64
	// 화면마다 자기가 올린 번호. 자기가 쓴 것은 이미 화면에 반영돼 있어서 그 화면에 알려 줄 번호에서 뺀다.
	own map[string]*clientChanges
	// 스트림을 열어 둔 화면
	subs map[*changeSub]struct{}
}

type changeSub struct {
	clientID string
	userID   string
	// 업무모드로 채팅을 열어 둔 화면
	working bool
	// 보는 사람이 있다고 화면이 마지막으로 알린 때. 처음에는 스트림을 연 때다.
	seenAt time.Time
	// 번호가 바뀌었다는 신호. 밀린 신호는 하나로 합친다.
	wake chan struct{}
	// 상대가 보낸 실시간 위치(JSON, 멈췄으면 null). 밀리면 마지막 것만 둔다.
	Live chan []byte
	// 상대가 만나기에서 보낸 자리와 한 일(JSON, 나갔으면 null). 한 일은 하나씩 의미가 있어서 밀리면 오래된 것부터 버린다.
	Meet chan []byte
}

// 받는 화면이 멈췄을 때 쌓아 두는 만나기 소식 수. 걷는 동안 초당 네댓 번 오니 몇 초 치다.
const meetBacklog = 32

type clientChanges struct {
	revs map[string]int64
	at   time.Time
}

// Bump는 coupleID의 areas가 바뀌었다고 적는다. clientID가 비어 있으면 누가 썼는지 따지지 않고 모든 화면에 알린다.
func (c *changeLog) Bump(coupleID, clientID string, now time.Time, areas ...string) {
	c.mu.Lock()
	defer c.mu.Unlock()
	couple := c.coupleOf(coupleID)
	for _, area := range areas {
		couple.total[area]++
	}
	for sub := range couple.subs {
		// 쓴 화면은 자기 번호가 그대로라 깨우지 않는다.
		if clientID != "" && sub.clientID == clientID {
			continue
		}
		select {
		case sub.wake <- struct{}{}:
		default:
		}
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

// coupleOf는 coupleID의 기록을 돌려주고 없으면 만든다. c.mu를 잡고 부른다.
func (c *changeLog) coupleOf(coupleID string) *coupleChanges {
	if c.couples == nil {
		c.couples = map[string]*coupleChanges{}
	}
	couple := c.couples[coupleID]
	if couple == nil {
		couple = &coupleChanges{total: map[string]int64{}, own: map[string]*clientChanges{}, subs: map[*changeSub]struct{}{}}
		c.couples[coupleID] = couple
	}
	return couple
}

// Subscribe는 coupleID의 번호가 바뀔 때마다 wake로 알려 줄 자리를 만든다. 커플의 스트림이 이미 꽉 찼으면 nil이다.
// sendLive는 fromUserID의 실시간 위치를 같은 커플의 다른 사람 화면에 바로 보낸다. 번호를 올리지 않아서 지도를 다시 받지 않는다.
func (c *changeLog) SendLive(coupleID, fromUserID string, data []byte) {
	c.mu.Lock()
	defer c.mu.Unlock()
	couple := c.couples[coupleID]
	if couple == nil {
		return
	}
	for sub := range couple.subs {
		if sub.userID == fromUserID {
			continue
		}
		select {
		case <-sub.Live:
		default:
		}
		sub.Live <- data
	}
}

// SendMeet는 fromUserID가 만나기에서 보낸 소식을 같은 커플의 다른 사람 화면에 바로 보낸다. 번호를 올리지 않는다.
func (c *changeLog) SendMeet(coupleID, fromUserID string, data []byte) {
	c.mu.Lock()
	defer c.mu.Unlock()
	couple := c.couples[coupleID]
	if couple == nil {
		return
	}
	for sub := range couple.subs {
		if sub.userID == fromUserID {
			continue
		}
		if len(sub.Meet) == cap(sub.Meet) {
			select {
			case <-sub.Meet:
			default:
			}
		}
		select {
		case sub.Meet <- data:
		default:
		}
	}
}

func (c *changeLog) Subscribe(coupleID, clientID, userID string, working bool) *changeSub {
	c.mu.Lock()
	defer c.mu.Unlock()
	couple := c.coupleOf(coupleID)
	if len(couple.subs) >= changeClientMax {
		return nil
	}
	sub := &changeSub{clientID: clientID, userID: userID, working: working, seenAt: time.Now(), wake: make(chan struct{}, 1), Live: make(chan []byte, 1), Meet: make(chan []byte, meetBacklog)}
	couple.subs[sub] = struct{}{}
	return sub
}

func (c *changeLog) unsubscribe(coupleID string, sub *changeSub) {
	c.mu.Lock()
	defer c.mu.Unlock()
	if couple := c.couples[coupleID]; couple != nil {
		delete(couple.subs, sub)
	}
}

// IsWatching은 userID의 상대가 지금 앱을 열어 두고 있는지다.
func (c *changeLog) IsWatching(coupleID, userID string) bool {
	c.mu.Lock()
	defer c.mu.Unlock()
	if couple := c.couples[coupleID]; couple != nil {
		for sub := range couple.subs {
			if sub.userID != userID {
				return true
			}
		}
	}
	return false
}

// WorkingUsers는 지금 업무모드로 채팅을 열어 둔 사람들이다. 푸시를 고르는 쿼리에 그대로 넘겨서, 아무도 없어도 null이 아니라 빈 배열이 되게 한다.
func (c *changeLog) WorkingUsers() []string {
	c.mu.Lock()
	defer c.mu.Unlock()
	userIDs := []string{}
	for _, couple := range c.couples {
		for sub := range couple.subs {
			if sub.working && !slices.Contains(userIDs, sub.userID) {
				userIDs = append(userIDs, sub.userID)
			}
		}
	}
	return userIDs
}

// IsPartnerWorking은 userID의 상대가 지금 업무모드로 채팅을 열어 두고 있는지다.
func (c *changeLog) IsPartnerWorking(coupleID, userID string) bool {
	c.mu.Lock()
	defer c.mu.Unlock()
	if couple := c.couples[coupleID]; couple != nil {
		for sub := range couple.subs {
			if sub.working && sub.userID != userID {
				return true
			}
		}
	}
	return false
}

// SeeWork는 clientID 화면이 업무모드로 살아 있다고 적는다. 동기화를 끈 화면은 메시지를 받아도 읽지 않아서, 읽음 대신 이것으로 연결만 남은 화면과 가린다.
func (c *changeLog) SeeWork(coupleID, clientID string) {
	c.mu.Lock()
	defer c.mu.Unlock()
	if couple := c.couples[coupleID]; couple != nil && clientID != "" {
		for sub := range couple.subs {
			if sub.working && sub.clientID == clientID {
				sub.seenAt = time.Now()
			}
		}
	}
}

// EndPartnerWork는 userID의 상대가 업무모드로 연 화면 가운데 since 뒤로 살아 있다고 알리지 않은 것을 보통 화면으로 돌린다. 보는 사람 없이 연결만 남은 화면이 푸시를 계속 막지 않게 한다.
func (c *changeLog) EndPartnerWork(coupleID, userID string, since time.Time) {
	c.mu.Lock()
	defer c.mu.Unlock()
	if couple := c.couples[coupleID]; couple != nil {
		for sub := range couple.subs {
			if sub.userID != userID && sub.seenAt.Before(since) {
				sub.working = false
			}
		}
	}
}

// StreamSnapshot은 지금 열려 있는 스트림 수와 그 스트림을 연 커플 수다. 어드민의 서버 상태에 보인다.
type StreamSnapshot struct {
	Streams int `json:"streams"`
	Couples int `json:"couples"`
}

// Streams는 exceptClientID 화면을 빼고 센다. 묻는 화면의 스트림이 붙기 전인지 뒤인지에 따라 수가 달라지지 않게 하려는 것이다.
func (c *changeLog) Streams(exceptClientID string) StreamSnapshot {
	c.mu.Lock()
	defer c.mu.Unlock()
	var s StreamSnapshot
	for _, couple := range c.couples {
		open := 0
		for sub := range couple.subs {
			if exceptClientID == "" || sub.clientID != exceptClientID {
				open++
			}
		}
		if open > 0 {
			s.Streams += open
			s.Couples++
		}
	}
	return s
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

func ClientIDOf(r *http.Request) string {
	id := r.Header.Get("X-Client-Id")
	if len(id) > clientIDMaxLen {
		return ""
	}
	return id
}

// Touches는 h가 성공하면 요청한 사람의 커플에서 areas가 바뀌었다고 적는다.
// 번호를 본 화면이 커밋 전 데이터를 받아 가지 않게, h가 답을 다 쓴 뒤에 적는다.
func (a *App) Touches(h httpx.Handler, areas ...string) httpx.Handler {
	return func(w http.ResponseWriter, r *http.Request) error {
		rec := &httpx.StatusRecorder{ResponseWriter: w}
		if err := h(rec, r); err != nil {
			return err
		}
		if u := CurrentUser(r); u.CoupleID != nil && rec.Status < http.StatusMultipleChoices {
			a.Changes.Bump(*u.CoupleID, ClientIDOf(r), a.Now(), areas...)
		}
		return nil
	}
}

// TouchUser는 어드민이나 서버가 userID의 데이터를 바꿨을 때 그 사람의 커플에 알린다. 실패해도 요청은 그대로 둔다.
func (a *App) TouchUser(ctx context.Context, userID string, areas ...string) {
	var coupleID *string
	if err := a.DB.QueryRow(ctx, `select couple_id::text from users where id::text = $1`, userID).Scan(&coupleID); err != nil {
		log.Printf("touch user: %v", err)
		return
	}
	if coupleID != nil {
		a.Changes.Bump(*coupleID, "", a.Now(), areas...)
	}
}

// GET /api/changes — 이 화면 말고 다른 곳에서 우리 커플의 무엇이 바뀌었는지 영역별 번호로 알려 준다.
// 화면은 지난번에 받은 번호와 다른 영역만 다시 받는다. 업무모드에서 동기화를 끈 화면은 새 메시지가 온 것을 알 때마다 ?work=1로 불러 살아 있다고 알린다.
func (a *App) HandleChanges(w http.ResponseWriter, r *http.Request) error {
	u := CurrentUser(r)
	if r.URL.Query().Get("work") == "1" {
		a.Changes.SeeWork(*u.CoupleID, ClientIDOf(r))
	}
	return httpx.WriteJSON(w, http.StatusOK, a.changesFor(*u.CoupleID, ClientIDOf(r)))
}

func (a *App) changesFor(coupleID, clientID string) map[string]any {
	return map[string]any{
		"boot": a.StartedAt.UnixMilli(),
		"revs": a.Changes.revsFor(coupleID, clientID, a.Now()),
	}
}

// GET /api/changes/stream — GET /api/changes와 같은 번호를 SSE로 흘려보낸다. 열자마자 한 번, 그 뒤로는 다른 곳에서 바뀔 때마다 보낸다.
// 매번 번호 전체를 보내서, 화면은 끊겼다 다시 붙어도 놓친 변경을 첫 줄에서 알아챈다.
// 업무모드로 채팅을 보는 화면은 ?work=1로 열고, 그 스트림이 붙어 있는 동안 그 사람에게는 푸시를 보내지 않는다.
func (a *App) HandleChangesStream(w http.ResponseWriter, r *http.Request) error {
	u := CurrentUser(r)
	coupleID, clientID := *u.CoupleID, ClientIDOf(r)
	// 번호를 읽기 전에 자리를 잡아야 그 사이의 변경을 놓치지 않는다.
	sub := a.Changes.Subscribe(coupleID, clientID, u.ID, r.URL.Query().Get("work") == "1")
	if sub == nil {
		return httpx.Error(http.StatusTooManyRequests, "화면을 너무 많이 열어 두었어요")
	}
	defer a.Changes.unsubscribe(coupleID, sub)

	rc := http.NewResponseController(w)
	write := func(format string, args ...any) error {
		if err := rc.SetWriteDeadline(time.Now().Add(changeStreamWriteTimeout)); err != nil {
			return err
		}
		if _, err := fmt.Fprintf(w, format, args...); err != nil {
			return err
		}
		return rc.Flush()
	}
	send := func() error {
		data, err := json.Marshal(a.changesFor(coupleID, clientID))
		if err != nil {
			return err
		}
		return write("data: %s\n\n", data)
	}

	h := w.Header()
	h.Set("Content-Type", "text/event-stream")
	h.Set("Cache-Control", "no-store")
	// nginx가 줄을 모아 두지 않고 바로 넘기게 한다.
	h.Set("X-Accel-Buffering", "no")
	if send() != nil {
		return nil
	}

	ping := time.NewTicker(changeStreamPing)
	defer ping.Stop()
	end := time.NewTimer(changeStreamLife)
	defer end.Stop()
	for {
		var err error
		select {
		case <-r.Context().Done():
			return nil
		case <-a.Stopping:
			return nil
		case <-end.C:
			return nil
		case <-sub.wake:
			err = send()
		case data := <-sub.Live:
			// data 줄만 읽는 예전 화면이 번호로 잘못 읽지 않게 live라는 다른 줄에 싣는다(apps/web/src/app/changes.ts의 sseReader).
			err = write("live: %s\n\n", data)
		case data := <-sub.Meet:
			err = write("meet: %s\n\n", data)
		case <-ping.C:
			err = write(": ping\n\n")
		}
		if err != nil {
			return nil
		}
	}
}
