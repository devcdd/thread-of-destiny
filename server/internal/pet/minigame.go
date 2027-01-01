package pet

import (
	"context"
	"encoding/json"
	"log"
	"math/rand/v2"
	"net/http"
	"slices"
	"sync"
	"time"

	"thread-of-destiny/server/internal/core"
	"thread-of-destiny/server/internal/httpx"
)

// 미니게임은 만나기에서 같은 장소에 있는 두 사람이 번갈아 두거나 동시에 고르는 놀이다. 한 사람이 하자고 하고 상대가 받으면 시작한다.
// 캐릭터의 자리와 달리 한 번이라도 어긋나면 두 화면의 판이 달라져서, 판은 서버에 하나만 두고 차례와 승패도 여기서 정한다.
// 만나기처럼 메모리에만 둔다. 서버를 다시 켜면 하던 판은 없어진다.
// 상대가 만나기에 없을 때는 상대 캐릭터와 혼자 할 수 있다. 상대 캐릭터의 수는 minigame_bot.go가 고르고, 언제 둘지는 화면이 정한다.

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

// 혼자 하는 판에서 상대 캐릭터를 부르는 이름. 사용자 id와 겹치지 않는다.
const minigameBot = "bot"

var errMinigameBusy = httpx.Error(http.StatusConflict, "하던 게임을 먼저 끝내 주세요")

type minigame struct {
	// 처음 놓일 때의 rev
	id   int64
	kind string
	// 아직 받지 않았으면 nil이다.
	board *minigameBoard
	// 1번과 2번. 받기 전에는 하자고 한 사람이 1번이다.
	players [2]string
	// 상대 캐릭터가 외워 둔 카드. 혼자 하는 판에만 있다.
	seen map[int]bool
}

// minigameTable은 게임 자리 하나다. 커플마다 하나, 상대 캐릭터와 혼자 하는 사람마다 하나 있다.
type minigameTable struct {
	game *minigame
	rev  int64
	at   time.Time
	// 지난 판에서 먼저 한 사람. 다음 판은 다른 사람이 먼저 한다.
	first string
	// 아직 내지 않은 이심전심의 문제. 이어서 여러 판을 해도 다 낼 때까지는 같은 문제가 나오지 않는다.
	questions [][2]string
	wins      map[string]int
	why       string
	whyBy     string
}

type minigameRoom struct {
	mu      sync.Mutex
	couples map[string]*minigameTable
	// 상대 캐릭터와 혼자 하는 자리. 상대 화면에는 보내지 않아서 사람마다 따로 둔다.
	solos map[string]*minigameTable
	// 자리가 바뀔 때마다 커진다. 스트림과 요청의 답이 뒤섞여 와도 화면이 새것을 고른다.
	// 한 사람이 보는 판이 커플의 자리와 혼자 하는 자리를 오가도 번호가 거꾸로 가지 않게 모든 자리가 같이 쓴다.
	rev int64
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
	// 상대 캐릭터와 혼자 하는 판인지
	Solo bool `json:"solo"`
	// 보는 사람의 번호. 받기 전에는 1이면 내가 하자고 한 것이다.
	Me int `json:"me"`
	// 지금 둘 사람. 동시에 고르는 게임에서는 내가 아직 고르지 않았으면 나고, 골랐으면 상대다.
	Turn   int   `json:"turn"`
	Cells  []int `json:"cells"`
	Faces  []int `json:"faces,omitempty"`
	Open   []int `json:"open,omitempty"`
	Last   int   `json:"last"`
	Line   []int `json:"line,omitempty"`
	Winner int   `json:"winner"`
	// 동시에 고르는 게임에만 있다.
	Picks *minigamePicks `json:"picks,omitempty"`
	// 이번에 만나서 내가 이긴 수와 상대가 이긴 수
	Wins [2]int `json:"wins"`
}

func newMinigameTable() *minigameTable {
	return &minigameTable{wins: map[string]int{}}
}

// touch는 t가 바뀌었다고 적는다. m.mu를 잡고 부른다.
func (m *minigameRoom) touch(t *minigameTable, now time.Time) {
	// 서버를 다시 켜도 전에 보낸 번호보다 커지게 시각에서 시작한다.
	m.rev = max(m.rev+1, now.UnixMilli())
	t.rev, t.at = m.rev, now
	if t.game != nil && t.game.id == 0 {
		t.game.id = t.rev
	}
}

func (t *minigameTable) status() string {
	switch {
	case t == nil || t.game == nil:
		return ""
	case t.game.board == nil:
		return minigameInvited
	case t.game.board.over:
		return minigameOver
	}
	return minigamePlaying
}

// finishers는 before였던 판이 방금 끝났으면 그 판을 한 사람들이다. 그만둔 판은 치워져서 끝난 것으로 보지 않는다.
func (t *minigameTable) finishers(before string) []string {
	if before != minigamePlaying || t.status() != minigameOver {
		return nil
	}
	return slices.DeleteFunc(slices.Clone(t.game.players[:]), func(id string) bool { return id == minigameBot })
}

// isLive는 하자고 했거나 하는 중인 판이 있는지다.
func (t *minigameTable) isLive() bool {
	status := t.status()
	return status == minigameInvited || status == minigamePlaying
}

func (t *minigameTable) isBotTurn() bool {
	return t.status() == minigamePlaying && t.game.board.awaits(slices.Index(t.game.players[:], minigameBot)+1)
}

func (t *minigameTable) clear(why, by string) {
	t.game, t.why, t.whyBy = nil, why, by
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
	state := &minigameState{ID: g.id, Kind: g.kind, Status: t.status(), Solo: partner == minigameBot, Me: 1, Cells: []int{}, Last: -1, Wins: [2]int{t.wins[userID], t.wins[partner]}}
	if g.players[1] == userID {
		state.Me = 2
	}
	if b := g.board; b != nil {
		state.Turn, state.Picks = b.turnFor(state.Me), b.picksFor(state.Me)
		state.Cells, state.Faces, state.Open, state.Last, state.Line, state.Winner = append([]int{}, b.cells...), b.shownFaces(), append([]int(nil), b.open...), b.last, b.line, b.winner
	}
	view.Game = state
	return view
}

// tableOf는 tables에서 key의 자리를 돌려준다. 오래 둔 것은 여기서 치운다. m.mu를 잡고 부른다.
func (m *minigameRoom) tableOf(tables map[string]*minigameTable, key string, now time.Time) *minigameTable {
	t := tables[key]
	if t == nil {
		return nil
	}
	if now.Sub(t.at) > minigameLife {
		delete(tables, key)
		return nil
	}
	if t.status() == minigameInvited && now.Sub(t.at) > minigameInviteLife {
		// 하자는 말을 받고도 대답하지 않은 사람에게는 까닭을 알리지 않는다.
		t.clear(minigameExpired, t.game.players[1])
		m.touch(t, now)
	}
	return t
}

// viewOf는 userID가 지금 보는 게임 자리다.
func (m *minigameRoom) viewOf(coupleID, userID string, now time.Time) minigameView {
	m.mu.Lock()
	defer m.mu.Unlock()
	return m.viewFor(coupleID, userID, now)
}

// viewFor는 userID의 두 자리 가운데 보여 줄 하나를 고른다. 진짜 상대와 하는 판이 있으면 그것이 먼저고, 없으면 혼자 하는 판이다.
// 자리가 없으면 화면이 가진 옛 판을 치우게 지금보다 조금 앞선 번호를 준다. m.mu를 잡고 부른다.
func (m *minigameRoom) viewFor(coupleID, userID string, now time.Time) minigameView {
	shared, solo := m.tableOf(m.couples, coupleID, now), m.tableOf(m.solos, userID, now)
	switch {
	case shared == nil && solo == nil:
		return minigameView{Rev: now.UnixMilli() - 1}
	case solo == nil:
		return shared.viewOf(userID)
	case shared == nil:
		return solo.viewOf(userID)
	}
	picked := shared
	if !shared.isLive() && (solo.game != nil || solo.rev > shared.rev) {
		picked = solo
	}
	view := picked.viewOf(userID)
	view.Rev = max(shared.rev, solo.rev)
	return view
}

// minigameMove는 화면이 보낸 일 하나다. At은 둘 자리다.
type minigameMove struct {
	Do   string `json:"do"`
	Kind string `json:"kind"`
	At   int    `json:"at"`
}

// do는 userID가 한 일을 판에 적고, 두 사람이 볼 것을 돌려준다. together는 두 사람이 같은 장소에 있는지다.
// 상대가 볼 것이 바뀌지 않았으면 theirs는 nil이다. 혼자 하는 판은 늘 그렇다. finished는 이 일로 끝난 판을 한 사람들이다.
func (m *minigameRoom) do(coupleID, userID, partnerID string, together bool, move minigameMove, now time.Time) (mine minigameView, theirs *minigameView, finished []string, err error) {
	m.mu.Lock()
	defer m.mu.Unlock()
	shared, solo := m.tableOf(m.couples, coupleID, now), m.tableOf(m.solos, userID, now)
	isSolo := move.Do == "solo" || move.Do == "bot" || solo.status() != "" && (move.Do == "move" || move.Do == "quit")
	switch {
	case move.Do == "solo" && shared.isLive():
		return minigameView{}, nil, nil, errMinigameBusy
	case isSolo && !shared.isLive():
		before := solo.status()
		if err := m.doSolo(userID, solo, move, now); err != nil {
			return minigameView{}, nil, nil, err
		}
		return m.viewFor(coupleID, userID, now), nil, solo.finishers(before), nil
	case move.Do == "bot" || move.Do == "quit" && shared.status() == "":
		return m.viewFor(coupleID, userID, now), nil, nil, nil
	}
	if shared == nil {
		shared = newMinigameTable()
	}
	if shared.game != nil {
		partnerID = shared.partnerOf(userID)
	}
	before := shared.status()
	if err := shared.do(userID, partnerID, together, move); err != nil {
		return minigameView{}, nil, nil, err
	}
	if move.Do == "invite" {
		// 진짜 상대가 늘 먼저라서, 둘 가운데 누가 혼자 하던 판이든 치우고 하자고 한 것을 보여 준다.
		for _, id := range []string{userID, partnerID} {
			if alone := m.solos[id]; alone.status() != "" {
				alone.clear("", "")
				m.touch(alone, now)
			}
		}
	}
	m.touch(shared, now)
	if m.couples == nil {
		m.couples = map[string]*minigameTable{}
	}
	m.couples[coupleID] = shared
	seen := m.viewFor(coupleID, partnerID, now)
	return m.viewFor(coupleID, userID, now), &seen, shared.finishers(before), nil
}

// doSolo는 userID가 혼자 하는 판 t에서 한 일이다. 아직 자리가 없으면 t는 nil이다. m.mu를 잡고 부른다.
func (m *minigameRoom) doSolo(userID string, t *minigameTable, move minigameMove, now time.Time) error {
	if move.Do == "bot" {
		// 화면을 둘 열었거나 답이 늦어서 겹쳐 온 것이다.
		if !t.isBotTurn() {
			return nil
		}
		if err := t.play(minigameBot, botMove(t.game.board, t.game.seen, rand.Float64)); err != nil {
			return err
		}
		m.touch(t, now)
		return nil
	}
	if t == nil {
		t = newMinigameTable()
	}
	if err := t.do(userID, minigameBot, false, move); err != nil {
		return err
	}
	m.touch(t, now)
	if m.solos == nil {
		m.solos = map[string]*minigameTable{}
	}
	m.solos[userID] = t
	return nil
}

func (t *minigameTable) do(userID, partnerID string, together bool, move minigameMove) error {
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
			return errMinigameBusy
		}
		if !together {
			return httpx.Error(http.StatusConflict, "둘이 같은 곳에 있을 때 할 수 있어요")
		}
		t.game = &minigame{kind: move.Kind, players: [2]string{userID, partnerID}}
		return nil
	case "solo":
		if !isMinigame(move.Kind) {
			return httpx.Error(http.StatusBadRequest, "모르는 게임이에요")
		}
		if status == minigamePlaying {
			return errMinigameBusy
		}
		t.game = &minigame{kind: move.Kind, players: [2]string{userID, minigameBot}, seen: map[int]bool{}}
		return t.start()
	case "accept":
		if status != minigameInvited || t.game.players[0] == userID {
			return httpx.Error(http.StatusConflict, "하자고 한 게임이 없어요")
		}
		return t.start()
	case "move":
		if status != minigamePlaying {
			return errMinigameOver
		}
		return t.play(userID, move.At)
	case "quit":
		switch {
		case status == "":
			return nil
		case status == minigamePlaying:
			t.clear(minigameQuit, userID)
		case status == minigameInvited && t.game.players[0] != userID:
			t.clear(minigameDeclined, userID)
		default:
			t.clear("", userID)
		}
		return nil
	}
	return httpx.Error(http.StatusBadRequest, "모르는 동작이에요")
}

// play는 하는 중인 판에서 player가 at에 둔다.
func (t *minigameTable) play(player string, at int) error {
	g := t.game
	who := 1
	if g.players[1] == player {
		who = 2
	}
	if err := g.board.play(who, at); err != nil {
		return err
	}
	if g.kind == gameCards && g.seen != nil {
		botGlance(g.seen, at, rand.Float64)
	}
	if winner := g.board.winner; winner != 0 {
		t.wins[g.players[winner-1]]++
	}
	return nil
}

func (t *minigameTable) start() error {
	g := t.game
	if isPickGame(g.kind) {
		// 먼저 하는 사람이 없는 게임이라 first를 바꾸지 않는다. 바꾸면 다음 오목을 지난번에 먼저 한 사람이 또 먼저 한다.
		g.board = newBoard(g.kind, rand.Shuffle)
		if g.kind == gameSame {
			g.board.questions = t.drawQuestions()
		}
		return nil
	}
	if t.first == "" && rand.IntN(2) == 0 || t.first == g.players[0] {
		g.players[0], g.players[1] = g.players[1], g.players[0]
	}
	t.first = g.players[0]
	g.board = newBoard(g.kind, rand.Shuffle)
	return nil
}

// drawQuestions는 이심전심 한 판에 낼 문제를 뽑는다.
func (t *minigameTable) drawQuestions() [][2]string {
	if len(t.questions) < sameRounds {
		t.questions = slices.Clone(sameQuestions)
		rand.Shuffle(len(t.questions), func(i, j int) { t.questions[i], t.questions[j] = t.questions[j], t.questions[i] })
	}
	drawn := t.questions[:sameRounds]
	t.questions = t.questions[sameRounds:]
	return drawn
}

// leave는 userID가 만나기에서 나갔을 때 주고받던 초대를 거둔다. 하던 판은 돌아와서 이어 하게 남긴다. 거뒀으면 상대가 볼 것을 돌려준다.
func (m *minigameRoom) leave(coupleID, userID string, now time.Time) (minigameView, bool) {
	m.mu.Lock()
	defer m.mu.Unlock()
	t := m.tableOf(m.couples, coupleID, now)
	if t.status() != minigameInvited {
		return minigameView{}, false
	}
	partner := t.partnerOf(userID)
	t.clear(minigameLeft, userID)
	m.touch(t, now)
	return m.viewFor(coupleID, partner, now), true
}

// sweep은 오래 손대지 않은 자리를 치운다.
func (m *minigameRoom) sweep(now time.Time) {
	m.mu.Lock()
	defer m.mu.Unlock()
	for _, tables := range []map[string]*minigameTable{m.couples, m.solos} {
		for key, t := range tables {
			if now.Sub(t.at) > minigameLife {
				delete(tables, key)
			}
		}
	}
}

// 끝난 판을 세는 데 이보다 오래 걸리면 그만둔다.
const minigameCountTimeout = 10 * time.Second

// countMinigame은 방금 끝난 판을 한 사람마다 배지의 진행도와 오늘의 할 일로 세고, 센 할 일을 u의 것과 상대의 것으로 돌려준다. game은 u가 보는 그 판이다.
// 끝난 판은 되돌릴 수 없어서 세지 못해도 오류를 돌려주지 않는다. 판을 쥔 잠금을 놓은 뒤에 부른다.
func (a *Service) countMinigame(r *http.Request, u core.User, game *minigameState, finished []string, now time.Time) (mine, theirs *taskNews) {
	// 마지막 수를 두자마자 화면을 닫아도 두 사람의 것을 끝까지 센다.
	ctx, cancel := context.WithTimeout(context.WithoutCancel(r.Context()), minigameCountTimeout)
	defer cancel()
	for _, id := range finished {
		player := core.User{ID: id, CoupleID: u.CoupleID}
		a.countGame(ctx, id, u.ID, game)
		news, err := a.countDeed(ctx, player, taskDeed{kind: taskMinigame, times: 1}, now)
		if err != nil {
			log.Printf("minigame task: %v", err)
			continue
		}
		a.bumpTask(r, player, news, now)
		if id == u.ID {
			mine = news
		} else {
			theirs = news
		}
	}
	return mine, theirs
}

// POST /api/pet/meet/game — 미니게임을 하자고 하거나 받고, 둘 자리를 정하고, 그만한다. 바뀐 판을 돌려주고 상대 화면에는 스트림의 meet 줄로 보낸다.
// solo로 상대 캐릭터와 혼자 하는 판을 시작하고, 상대 캐릭터의 차례에 bot을 보내면 한 수를 둔다. 이 일로 판이 끝났으면 오늘의 할 일로 센 것을 같이 보낸다.
func (a *Service) HandleMinigame(w http.ResponseWriter, r *http.Request) error {
	var move minigameMove
	if err := httpx.ReadJSON(r, &move, 1<<10); err != nil {
		return err
	}
	u := core.CurrentUser(r)
	now := a.Now()
	partnerID, together := a.meet.together(*u.CoupleID, u.ID, now)
	mine, theirs, finished, err := a.minigames.do(*u.CoupleID, u.ID, partnerID, together, move, now)
	if err != nil {
		return err
	}
	myTask, theirTask := a.countMinigame(r, u, mine.Game, finished, now)
	if theirs != nil {
		a.sendMinigame(*u.CoupleID, u.ID, *theirs, theirTask)
	}
	return httpx.WriteJSON(w, http.StatusOK, struct {
		minigameView
		Task *taskNews `json:"task,omitempty"`
	}{mine, myTask})
}

// sendMinigame은 상대 화면에 바뀐 판을 보낸다. task는 그 판으로 센 상대의 오늘의 할 일이고 없으면 nil이다.
func (a *Service) sendMinigame(coupleID, fromUserID string, view minigameView, task *taskNews) {
	data, err := json.Marshal(struct {
		Game minigameView `json:"game"`
		Task *taskNews    `json:"task,omitempty"`
	}{view, task})
	if err != nil {
		log.Printf("minigame: %v", err)
		return
	}
	a.Changes.SendMeet(coupleID, fromUserID, data)
}
