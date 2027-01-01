package pet

import (
	"bytes"
	"context"
	"encoding/json"
	"log"
	"maps"
	"net/http"
	"slices"
	"sync"
	"time"

	"thread-of-destiny/server/internal/core"
	"thread-of-destiny/server/internal/httpx"
)

// 만나기는 두 사람이 각자 자기 캐릭터를 직접 움직이며 같은 장소에서 노는 화면이다.
// 화면이 올린 자리와 한 일은 저장하지 않고 상대 화면으로 넘기기만 한다. 사람마다 마지막 자리만 메모리에 두고,
// 서버가 한 대라 그것으로 충분하다. 서버를 다시 켜면 화면이 다음 자리를 올릴 때 다시 채워진다.

const (
	// 화면은 서 있어도 2.5초마다 자리를 올린다(apps/web의 meetSync.ts). 이만큼 안 오면 화면을 닫았거나 끊긴 것으로 본다.
	meetStale = 12 * time.Second
	// MeetSweepTick마다 끊긴 사람을 지워서 연인 키우기 화면의 "와 있어요" 표시가 남지 않게 한다.
	MeetSweepTick = 10 * time.Second
	// 나간 화면이 앞서 보낸 요청은 이 안에 닿는다고 보고, 그동안 그 화면의 자리를 받지 않는다.
	meetClosedKeep = time.Minute
	meetMaxEvents  = 16
	// 화면이 정하는 값(uuid)의 길이
	meetMaxScreen = 36
	// 장소 그림의 폭보다 넉넉한 범위. 벗어난 자리는 화면이 만든 값이 아니다.
	meetMaxCoord = 10000
)

// 장소 이름은 apps/web의 features/pet/meet/venues.ts와 같다. myHome과 partnerHome은 보내는 사람 기준이라 상대에게 넘길 때 뒤집는다.
var meetVenues = []string{"myHome", "partnerHome", "ourRoom", "village", "park", "beach", "market", "fair", "blossom", "farm", "forest", "camp", "lake", "lookout", "snow", "spa", "harbor", "river", "falls"}

func flipVenue(venue string) string {
	switch venue {
	case "myHome":
		return "partnerHome"
	case "partnerHome":
		return "myHome"
	}
	return venue
}

// meetState는 캐릭터가 지금 있는 자리다. S는 앉아 있는 자리의 이름이고 Slot은 그 자리의 몇 번째 칸인지다.
// H는 잡은 손을 바꾼 차례로, 두 화면이 견줘서 손을 잡고 있는지 맞춘다.
type meetState struct {
	V    string  `json:"v"`
	X    float64 `json:"x"`
	G    float64 `json:"g"`
	S    string  `json:"s,omitempty"`
	Slot int     `json:"slot,omitempty"`
	H    int     `json:"h,omitempty"`
}

// meetSender는 자리를 올린 화면이다. C는 화면이 만나기에 들어올 때마다 새로 정하는 값이고 N은 올릴 때마다 늘어나는 번호다.
// 요청이 보낸 차례대로 닿지 않아도 이것으로 가린다. 예전 화면은 보내지 않아서 비어 있다.
type meetSender struct {
	C string `json:"c"`
	N int64  `json:"n"`
}

// meetBeat는 상대 화면에 넘기는 소식 하나다. E는 그사이 한 일로, 서버는 뜻을 보지 않고 받는 화면이 가려 읽는다.
type meetBeat struct {
	meetState
	E []json.RawMessage `json:"e,omitempty"`
}

type meetPresence struct {
	state meetState
	from  meetSender
	at    time.Time
}

// meetRoom은 지금 만나기에 들어와 있는 사람들의 마지막 자리다.
type meetRoom struct {
	mu      sync.Mutex
	couples map[string]map[string]meetPresence
	// 나간 화면과 나간 때
	closed map[meetScreen]time.Time
}

type meetScreen struct{ userID, c string }

// enter는 userID의 자리를 적고, 새로 들어왔거나 장소를 옮겼으면 moved가 true다. partner는 상대의 자리다.
// 이미 나간 화면의 것이거나 더 나중 것을 받은 뒤에 늦게 닿았으면 적지 않고 isLate가 true다.
func (m *meetRoom) enter(coupleID, userID string, state meetState, from meetSender, now time.Time) (moved, isLate bool, partner *meetState) {
	m.mu.Lock()
	defer m.mu.Unlock()
	if from.C != "" {
		_, isClosed := m.closed[meetScreen{userID, from.C}]
		if last := m.couples[coupleID][userID].from; isClosed || last.C == from.C && from.N <= last.N {
			return false, true, partnerIn(m.couples[coupleID], userID, now)
		}
	}
	if m.couples == nil {
		m.couples = map[string]map[string]meetPresence{}
	}
	room := m.couples[coupleID]
	if room == nil {
		room = map[string]meetPresence{}
		m.couples[coupleID] = room
	}
	before, had := room[userID]
	moved = !had || now.Sub(before.at) > meetStale || before.state.V != state.V
	room[userID] = meetPresence{state: state, from: from, at: now}
	return moved, false, partnerIn(room, userID, now)
}

// partnerIn은 room에서 userID가 아닌 사람의 자리다. m.mu를 잡고 부른다.
func partnerIn(room map[string]meetPresence, userID string, now time.Time) *meetState {
	for id, p := range room {
		if id != userID && now.Sub(p.at) <= meetStale {
			state := p.state
			return &state
		}
	}
	return nil
}

func (m *meetRoom) partnerOf(coupleID, userID string, now time.Time) *meetState {
	m.mu.Lock()
	defer m.mu.Unlock()
	return partnerIn(m.couples[coupleID], userID, now)
}

// together는 userID의 상대와, 둘이 지금 같은 장소에 있는지를 돌려준다.
func (m *meetRoom) together(coupleID, userID string, now time.Time) (partnerID string, together bool) {
	m.mu.Lock()
	defer m.mu.Unlock()
	room := m.couples[coupleID]
	mine, ok := room[userID]
	for id, p := range room {
		if id != userID && now.Sub(p.at) <= meetStale {
			return id, ok && now.Sub(mine.at) <= meetStale && flipVenue(p.state.V) == mine.state.V
		}
	}
	return "", false
}

// leave는 화면 c가 나간 것을 적고, userID가 그 화면으로 들어와 있었으면 지우고 true를 돌려준다. 그사이 새로 연 화면으로 들어와 있으면 그대로 둔다.
func (m *meetRoom) leave(coupleID, userID, c string, now time.Time) bool {
	m.mu.Lock()
	defer m.mu.Unlock()
	if c != "" {
		if m.closed == nil {
			m.closed = map[meetScreen]time.Time{}
		}
		m.closed[meetScreen{userID, c}] = now
	}
	room := m.couples[coupleID]
	p, ok := room[userID]
	if !ok || c != "" && p.from.C != c {
		return false
	}
	delete(room, userID)
	if len(room) == 0 {
		delete(m.couples, coupleID)
	}
	return true
}

type meetLeft struct{ coupleID, userID string }

// sweep은 오래 자리를 올리지 않은 사람을 지우고 누구였는지 돌려준다.
func (m *meetRoom) sweep(now time.Time) []meetLeft {
	m.mu.Lock()
	defer m.mu.Unlock()
	maps.DeleteFunc(m.closed, func(_ meetScreen, at time.Time) bool { return now.Sub(at) > meetClosedKeep })
	var left []meetLeft
	for coupleID, room := range m.couples {
		for userID, p := range room {
			if now.Sub(p.at) > meetStale {
				delete(room, userID)
				left = append(left, meetLeft{coupleID, userID})
			}
		}
		if len(room) == 0 {
			delete(m.couples, coupleID)
		}
	}
	return left
}

// seenBy는 state를 상대가 보는 장소 이름으로 바꾼다.
func (s meetState) seenBy() meetState {
	s.V = flipVenue(s.V)
	return s
}

// POST /api/pet/meet — 만나기에서 내 캐릭터의 자리와 그사이 한 일을 올린다. 걷는 동안에는 초당 네댓 번 온다.
// 상대 화면에는 변경 스트림의 meet 줄로 바로 넘긴다. 스트림이 붙지 않은 화면도 따라가게 상대의 마지막 자리를 돌려준다.
// 만나기에 들어오거나 장소를 옮길 때만 번호를 올려서, 연인 키우기 화면이 상대가 어디 와 있는지 다시 받는다.
func (a *Service) HandleMeetBeat(w http.ResponseWriter, r *http.Request) error {
	var body struct {
		meetBeat
		meetSender
	}
	if err := httpx.ReadJSON(r, &body, 4<<10); err != nil {
		return err
	}
	inRange := func(v float64) bool { return v >= -meetMaxCoord && v <= meetMaxCoord }
	if !slices.Contains(meetVenues, body.V) || !inRange(body.X) || !inRange(body.G) || len(body.S) > 24 || body.Slot < 0 || body.Slot > 8 || body.H < 0 || len(body.C) > meetMaxScreen || body.N < 0 || len(body.E) > meetMaxEvents {
		return httpx.Error(http.StatusBadRequest, "만나기 자리가 올바르지 않아요")
	}
	for i, event := range body.E {
		// 스트림은 한 줄에 소식 하나라서 줄바꿈이 섞이지 않게 다시 쓴다.
		var compact bytes.Buffer
		if len(event) == 0 || event[0] != '{' || json.Compact(&compact, event) != nil {
			return httpx.Error(http.StatusBadRequest, "만나기 소식이 올바르지 않아요")
		}
		body.E[i] = compact.Bytes()
	}
	u := core.CurrentUser(r)
	now := a.Now()
	moved, isLate, partner := a.meet.enter(*u.CoupleID, u.ID, body.meetState, body.meetSender, now)
	if !isLate {
		a.sendMeet(*u.CoupleID, u.ID, &meetBeat{meetState: body.seenBy(), E: body.E})
	}
	if moved {
		a.Changes.Bump(*u.CoupleID, core.ClientIDOf(r), now, core.AreaPet)
		a.countVisit(r.Context(), u.ID, body.V)
	}
	var seen *meetState
	if partner != nil {
		flipped := partner.seenBy()
		seen = &flipped
	}
	// 미니게임의 판도 같이 돌려줘서, 스트림에서 소식을 놓쳤거나 화면을 새로 연 사람이 다음 박자에 따라잡게 한다.
	return httpx.WriteJSON(w, http.StatusOK, map[string]any{"partner": seen, "game": a.minigames.viewOf(*u.CoupleID, u.ID, now)})
}

// sendMeet는 상대 화면에 만나기 소식을 보낸다. beat가 nil이면 나갔다고 알린다.
func (a *Service) sendMeet(coupleID, fromUserID string, beat *meetBeat) {
	data, err := json.Marshal(beat)
	if err != nil {
		log.Printf("meet: %v", err)
		return
	}
	a.Changes.SendMeet(coupleID, fromUserID, data)
}

// DELETE /api/pet/meet?c= — 만나기에서 나간다. c는 자리를 올릴 때 보낸 화면의 값이고, 없으면 어느 화면으로 들어와 있든 내보낸다.
func (a *Service) HandleLeaveMeet(w http.ResponseWriter, r *http.Request) error {
	c := r.URL.Query().Get("c")
	if len(c) > meetMaxScreen {
		return httpx.Error(http.StatusBadRequest, "만나기 화면이 올바르지 않아요")
	}
	u := core.CurrentUser(r)
	if a.meet.leave(*u.CoupleID, u.ID, c, a.Now()) {
		a.sendMeet(*u.CoupleID, u.ID, nil)
		a.dropInvite(*u.CoupleID, u.ID)
		a.Changes.Bump(*u.CoupleID, core.ClientIDOf(r), a.Now(), core.AreaPet)
	}
	return httpx.NoContent(w)
}

// SweepMeets는 화면을 닫는다고 알리지 못하고 끊긴 사람을 만나기에서 내보낸다.
func (a *Service) SweepMeets(context.Context) error {
	now := a.Now()
	for _, left := range a.meet.sweep(now) {
		a.sendMeet(left.coupleID, left.userID, nil)
		a.dropInvite(left.coupleID, left.userID)
		a.Changes.Bump(left.coupleID, "", now, core.AreaPet)
	}
	a.minigames.sweep(now)
	return nil
}

// dropInvite는 userID가 나가서 답을 주고받을 수 없게 된 미니게임 초대를 거둔다.
func (a *Service) dropInvite(coupleID, userID string) {
	if view, ok := a.minigames.leave(coupleID, userID, a.Now()); ok {
		a.sendMinigame(coupleID, userID, view, nil)
	}
}

// meetPartnerAt은 u의 상대가 지금 만나기에 와 있으면 그 장소를 u가 보는 이름으로 돌려준다.
func (a *Service) meetPartnerAt(u core.User) *string {
	partner := a.meet.partnerOf(*u.CoupleID, u.ID, a.Now())
	if partner == nil {
		return nil
	}
	at := flipVenue(partner.V)
	return &at
}

// 부르는 사람이 있는 장소를 받는 사람이 읽는 말로 쓴다.
var meetCallBodies = map[string]string{
	"myHome":      "님이 집으로 놀러 오래요",
	"partnerHome": "님이 내 집에 놀러 와 있어요",
	"ourRoom":     "님이 우리 방에서 기다려요",
	"village":     "님이 동네에서 기다려요",
	"park":        "님이 공원에서 기다려요",
	"beach":       "님이 바닷가에서 기다려요",
	"market":      "님이 시장에서 기다려요",
	"fair":        "님이 놀이공원에서 기다려요",
	"blossom":     "님이 벚꽃길에서 기다려요",
	"farm":        "님이 목장에서 기다려요",
	"forest":      "님이 숲속에서 기다려요",
	"camp":        "님이 캠핑장에서 기다려요",
	"lake":        "님이 호숫가에서 기다려요",
	"lookout":     "님이 전망대에서 기다려요",
	"snow":        "님이 눈밭에서 기다려요",
	"spa":         "님이 온천에서 기다려요",
	"harbor":      "님이 항구에서 기다려요",
	"river":       "님이 강변에서 기다려요",
	"falls":       "님이 폭포에서 기다려요",
}

// POST /api/pet/meet/call — 상대를 만나기로 부른다. 상대가 이미 와 있으면 알리지 않는다.
func (a *Service) HandleCallMeet(w http.ResponseWriter, r *http.Request) error {
	var body struct {
		Venue string `json:"venue"`
	}
	if err := httpx.ReadJSON(r, &body, 1<<10); err != nil {
		return err
	}
	text, ok := meetCallBodies[body.Venue]
	if !ok {
		return httpx.Error(http.StatusBadRequest, "모르는 장소예요")
	}
	u := core.CurrentUser(r)
	if a.IsQuiet(r.Context(), u) {
		return httpx.Error(http.StatusConflict, "살금살금 모드를 끄면 부를 수 있어요")
	}
	now := a.Now()
	if a.meet.partnerOf(*u.CoupleID, u.ID, now) != nil {
		return httpx.NoContent(w)
	}
	if wait, ok := a.MeetCallLimiter.Allow(u.ID, now); !ok {
		return httpx.TooManyRequests(wait, "방금 불렀어요. 조금 뒤에 다시 불러 주세요")
	}
	a.NotifyPartner(u, core.PushNote{Kind: core.PushPet, Body: u.Nickname + text, Path: "/gifts/pet/meet?at=" + flipVenue(body.Venue), Thread: "pet"})
	return httpx.NoContent(w)
}
