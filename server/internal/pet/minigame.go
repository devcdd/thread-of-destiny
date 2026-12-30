package pet

import (
	"encoding/json"
	"log"
	"math/rand/v2"
	"net/http"
	"sync"
	"time"

	"thread-of-destiny/server/internal/core"
	"thread-of-destiny/server/internal/httpx"
)

// 미니게임은 만나기에서 같은 장소에 있는 두 사람이 번갈아 하는 놀이다. 한 사람이 하자고 하고 상대가 받으면 시작한다.
// 캐릭터의 자리와 달리 한 번이라도 어긋나면 두 화면의 판이 달라져서, 판은 서버에 하나만 두고 차례와 승패도 여기서 정한다.
// 만나기처럼 메모리에만 둔다. 서버를 다시 켜면 하던 판은 없어진다.

const (
	// 하자고 한 뒤 이만큼 대답이 없으면 거둔다.
	minigameInviteLife = time.Minute
	// 앱을 잠깐 나갔다 와도 이어서 하게, 만나기에서 나가도 이만큼은 판을 남겨 둔다.
	minigameLife = 30 * time.Minute
)

const (
	minigameInvited = "invited"
	minigamePlaying = "playing"
	minigameOver    = "over"
)

// 판이 없어진 까닭. 없앤 사람이 아닌 상대 화면에만 알린다.
const (
	minigameDeclined = "declined"
	minigameQuit     = "quit"
	minigameExpired  = "expired"
	minigameLeft     = "left"
)

var errMinigameOver = httpx.Error(http.StatusConflict, "이미 끝난 게임이에요")

type minigame struct {
	id   int64
	kind string
	// 아직 받지 않았으면 nil이다.
	board *minigameBoard
	// 1번과 2번. 받기 전에는 하자고 한 사람이 1번이다.
	players [2]string
}

// minigameTable은 커플 하나의 게임 자리다.
type minigameTable struct {
	game *minigame
	// 바뀔 때마다 커진다. 스트림과 요청의 답이 뒤섞여 와도 화면이 새것을 고른다.
	rev int64
	at  time.Time
	// 지난 판에서 먼저 한 사람. 다음 판은 다른 사람이 먼저 한다.
	first string
	wins  map[string]int
	why   string
	whyBy string
}

type minigameRoom struct {
	mu      sync.Mutex
	couples map[string]*minigameTable
}

// minigameView는 한 사람이 보는 게임 자리다.
type minigameView struct {
	Rev  int64          `json:"rev"`
	Game *minigameState `json:"game"`
	Why  string         `json:"why,omitempty"`
}

type minigameState struct {
	ID     int64  `json:"id"`
	Kind   string `json:"kind"`
	Status string `json:"status"`
	// 보는 사람의 번호. 받기 전에는 1이면 내가 하자고 한 것이다.
	Me     int   `json:"me"`
	Turn   int   `json:"turn"`
	Cells  []int `json:"cells"`
	Faces  []int `json:"faces,omitempty"`
	Open   []int `json:"open,omitempty"`
	Last   int   `json:"last"`
	Line   []int `json:"line,omitempty"`
	Winner int   `json:"winner"`
	// 이번에 만나서 내가 이긴 수와 상대가 이긴 수
	Wins [2]int `json:"wins"`
}

func (t *minigameTable) touch(now time.Time) {
	// 서버를 다시 켜도 전에 보낸 번호보다 커지게 시각에서 시작한다.
	t.rev = max(t.rev+1, now.UnixMilli())
	t.at = now
}

func (t *minigameTable) status() string {
	switch {
	case t.game == nil:
		return ""
	case t.game.board == nil:
		return minigameInvited
	case t.game.board.over:
		return minigameOver
	}
	return minigamePlaying
}

func (t *minigameTable) clear(now time.Time, why, by string) {
	t.game, t.why, t.whyBy = nil, why, by
	t.touch(now)
}

func (t *minigameTable) partnerOf(userID string) string {
	if t.game == nil {
		return ""
	}
	if t.game.players[0] == userID {
		return t.game.players[1]
	}
	return t.game.players[0]
}

func (t *minigameTable) viewOf(userID string) minigameView {
	view := minigameView{Rev: t.rev}
	if t.game == nil {
		if t.whyBy != userID {
			view.Why = t.why
		}
		return view
	}
	g := t.game
	partner := t.partnerOf(userID)
	state := &minigameState{ID: g.id, Kind: g.kind, Status: t.status(), Me: 1, Cells: []int{}, Last: -1, Wins: [2]int{t.wins[userID], t.wins[partner]}}
	if g.players[1] == userID {
		state.Me = 2
	}
	if b := g.board; b != nil {
		state.Turn, state.Cells, state.Faces, state.Open, state.Last, state.Line, state.Winner = b.turn, append([]int{}, b.cells...), b.shownFaces(), append([]int(nil), b.open...), b.last, b.line, b.winner
	}
	view.Game = state
	return view
}

// tableOf는 coupleID의 자리를 돌려준다. 오래 둔 것은 여기서 치운다. m.mu를 잡고 부른다.
func (m *minigameRoom) tableOf(coupleID string, now time.Time) *minigameTable {
	t := m.couples[coupleID]
	if t == nil {
		return nil
	}
	if now.Sub(t.at) > minigameLife {
		delete(m.couples, coupleID)
		return nil
	}
	if t.status() == minigameInvited && now.Sub(t.at) > minigameInviteLife {
		// 하자는 말을 받고도 대답하지 않은 사람에게는 까닭을 알리지 않는다.
		t.clear(now, minigameExpired, t.game.players[1])
	}
	return t
}

// viewOf는 userID가 지금 보는 게임 자리다. 자리가 없으면 화면이 가진 옛 판을 치우게 지금보다 조금 앞선 번호를 준다.
func (m *minigameRoom) viewOf(coupleID, userID string, now time.Time) minigameView {
	m.mu.Lock()
	defer m.mu.Unlock()
	if t := m.tableOf(coupleID, now); t != nil {
		return t.viewOf(userID)
	}
	return minigameView{Rev: now.UnixMilli() - 1}
}

// minigameMove는 화면이 보낸 일 하나다. At은 둘 자리다.
type minigameMove struct {
	Do   string `json:"do"`
	Kind string `json:"kind"`
	At   int    `json:"at"`
}

// do는 userID가 한 일을 판에 적고, 두 사람이 볼 것을 돌려준다. together는 두 사람이 같은 장소에 있는지다.
func (m *minigameRoom) do(coupleID, userID, partnerID string, together bool, move minigameMove, now time.Time) (mine, theirs minigameView, err error) {
	m.mu.Lock()
	defer m.mu.Unlock()
	t := m.tableOf(coupleID, now)
	if t == nil {
		t = &minigameTable{wins: map[string]int{}}
	}
	if t.game != nil {
		partnerID = t.partnerOf(userID)
	}
	if err := t.do(userID, partnerID, together, move, now); err != nil {
		return minigameView{}, minigameView{}, err
	}
	t.touch(now)
	if m.couples == nil {
		m.couples = map[string]*minigameTable{}
	}
	m.couples[coupleID] = t
	return t.viewOf(userID), t.viewOf(partnerID), nil
}

func (t *minigameTable) do(userID, partnerID string, together bool, move minigameMove, now time.Time) error {
	status := t.status()
	switch move.Do {
	case "invite":
		if !isMinigame(move.Kind) {
			return httpx.Error(http.StatusBadRequest, "모르는 게임이에요")
		}
		// 둘이 동시에 같은 게임을 하자고 하면 받은 것으로 본다.
		if status == minigameInvited && t.game.players[0] != userID && t.game.kind == move.Kind {
			return t.start()
		}
		if status == minigameInvited || status == minigamePlaying {
			return httpx.Error(http.StatusConflict, "하던 게임을 먼저 끝내 주세요")
		}
		if !together {
			return httpx.Error(http.StatusConflict, "둘이 같은 곳에 있을 때 할 수 있어요")
		}
		t.game = &minigame{id: max(t.rev+1, now.UnixMilli()), kind: move.Kind, players: [2]string{userID, partnerID}}
		return nil
	case "accept":
		if status != minigameInvited || t.game.players[0] == userID {
			return httpx.Error(http.StatusConflict, "하자고 한 게임이 없어요")
		}
		return t.start()
	case "move":
		if status != minigamePlaying {
			return errMinigameOver
		}
		who := 1
		if t.game.players[1] == userID {
			who = 2
		}
		if err := t.game.board.play(who, move.At); err != nil {
			return err
		}
		if winner := t.game.board.winner; winner != 0 {
			t.wins[t.game.players[winner-1]]++
		}
		return nil
	case "quit":
		switch {
		case status == "":
			return nil
		case status == minigamePlaying:
			t.clear(now, minigameQuit, userID)
		case status == minigameInvited && t.game.players[0] != userID:
			t.clear(now, minigameDeclined, userID)
		default:
			t.clear(now, "", userID)
		}
		return nil
	}
	return httpx.Error(http.StatusBadRequest, "모르는 동작이에요")
}

func (t *minigameTable) start() error {
	g := t.game
	if t.first == "" && rand.IntN(2) == 0 || t.first == g.players[0] {
		g.players[0], g.players[1] = g.players[1], g.players[0]
	}
	t.first = g.players[0]
	g.board = newBoard(g.kind, rand.Shuffle)
	return nil
}

// leave는 userID가 만나기에서 나갔을 때 주고받던 초대를 거둔다. 하던 판은 돌아와서 이어 하게 남긴다. 거뒀으면 상대가 볼 것을 돌려준다.
func (m *minigameRoom) leave(coupleID, userID string, now time.Time) (minigameView, bool) {
	m.mu.Lock()
	defer m.mu.Unlock()
	t := m.tableOf(coupleID, now)
	if t == nil || t.status() != minigameInvited {
		return minigameView{}, false
	}
	partner := t.partnerOf(userID)
	t.clear(now, minigameLeft, userID)
	return t.viewOf(partner), true
}

// sweep은 오래 손대지 않은 자리를 치운다.
func (m *minigameRoom) sweep(now time.Time) {
	m.mu.Lock()
	defer m.mu.Unlock()
	for coupleID, t := range m.couples {
		if now.Sub(t.at) > minigameLife {
			delete(m.couples, coupleID)
		}
	}
}

// POST /api/pet/meet/game — 미니게임을 하자고 하거나 받고, 둘 자리를 정하고, 그만한다. 바뀐 판을 돌려주고 상대 화면에는 스트림의 meet 줄로 보낸다.
func (a *Service) HandleMinigame(w http.ResponseWriter, r *http.Request) error {
	var move minigameMove
	if err := httpx.ReadJSON(r, &move, 1<<10); err != nil {
		return err
	}
	u := core.CurrentUser(r)
	now := a.Now()
	partnerID, together := a.meet.together(*u.CoupleID, u.ID, now)
	mine, theirs, err := a.minigames.do(*u.CoupleID, u.ID, partnerID, together, move, now)
	if err != nil {
		return err
	}
	a.sendMinigame(*u.CoupleID, u.ID, theirs)
	return httpx.WriteJSON(w, http.StatusOK, mine)
}

func (a *Service) sendMinigame(coupleID, fromUserID string, view minigameView) {
	data, err := json.Marshal(map[string]any{"game": view})
	if err != nil {
		log.Printf("minigame: %v", err)
		return
	}
	a.Changes.SendMeet(coupleID, fromUserID, data)
}
