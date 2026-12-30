package pet

import (
	"context"
	"encoding/json"
	"fmt"
	"net/http"
	"slices"
	"testing"
	"time"

	"thread-of-destiny/server/internal/core"
)

// 섞지 않으면 카드 i와 i+10이 짝이다.
func unshuffled(int, func(i, j int)) {}

func playAll(t *testing.T, b *minigameBoard, moves ...int) {
	t.Helper()
	for i, at := range moves {
		if err := b.play(b.turn, at); err != nil {
			t.Fatalf("%d번째 %d: %v", i, at, err)
		}
	}
}

func TestOmokWinsWithFiveInEveryDirection(t *testing.T) {
	for name, step := range map[string]int{"가로": 1, "세로": omokSize, "내리막": omokSize + 1, "오르막": omokSize - 1} {
		b := newBoard(gameOmok, unshuffled)
		start := 2*omokSize + 6
		for i := range omokRun {
			// 상대는 이어지지 않게 맨 아랫줄에 한 칸씩 띄워 둔다.
			playAll(t, b, start+i*step)
			if i < omokRun-1 {
				playAll(t, b, 14*omokSize+i*2)
			}
		}
		want := []int{}
		for i := range omokRun {
			want = append(want, start+i*step)
		}
		slices.Sort(want)
		if !b.over || b.winner != 1 || !slices.Equal(b.line, want) {
			t.Fatalf("%s: over=%v winner=%d line=%v", name, b.over, b.winner, b.line)
		}
		if err := b.play(2, 0); err != errMinigameOver {
			t.Fatalf("끝난 판에 뒀습니다: %v", err)
		}
	}
}

func TestOmokDoesNotWrapAroundTheEdge(t *testing.T) {
	cells := make([]int, omokSize*omokSize)
	for _, at := range []int{12, 13, 14, 15, 16} {
		cells[at] = 1
	}
	if line := lineThrough(cells, omokSize, 14, omokRun); line != nil {
		t.Fatalf("오른쪽 끝과 다음 줄을 이었습니다: %v", line)
	}
	for at := range 6 {
		cells[at] = 2
	}
	if line := lineThrough(cells, omokSize, 3, omokRun); len(line) != 6 {
		t.Fatalf("여섯 개도 이긴 것으로 봐야 합니다: %v", line)
	}
}

func TestBoardRejectsWrongTurnAndTakenSpot(t *testing.T) {
	b := newBoard(gameOmok, unshuffled)
	if err := b.play(2, 0); err == nil {
		t.Fatal("차례가 아닌 사람이 뒀습니다")
	}
	playAll(t, b, 7)
	for _, at := range []int{7, -1, omokSize * omokSize} {
		if err := b.play(2, at); err == nil {
			t.Fatalf("%d에 뒀습니다", at)
		}
	}
	if b.turn != 2 {
		t.Fatal("두지 못했는데 차례가 넘어갔습니다")
	}
}

func TestFourDropsToTheBottom(t *testing.T) {
	b := newBoard(gameFour, unshuffled)
	playAll(t, b, 3, 3, 4, 4, 5, 5)
	if b.cells[5*fourCols+3] != 1 || b.cells[4*fourCols+3] != 2 {
		t.Fatalf("아래부터 쌓이지 않았습니다: %v", b.cells)
	}
	playAll(t, b, 6)
	if !b.over || b.winner != 1 || !slices.Equal(b.line, []int{38, 39, 40, 41}) {
		t.Fatalf("over=%v winner=%d line=%v", b.over, b.winner, b.line)
	}

	full := newBoard(gameFour, unshuffled)
	playAll(t, full, 0, 0, 0, 0, 0, 0)
	if err := full.play(full.turn, 0); err == nil {
		t.Fatal("꽉 찬 줄에 떨어뜨렸습니다")
	}
}

func TestFourDrawsWhenFull(t *testing.T) {
	b := newBoard(gameFour, unshuffled)
	for _, col := range []int{0, 1, 0, 1, 1, 0, 1, 0, 0, 1, 0, 1, 2, 3, 2, 3, 3, 2, 3, 2, 2, 3, 2, 3, 4, 5, 4, 5, 5, 4, 5, 4, 4, 5, 4, 5, 6, 6, 6, 6, 6, 6} {
		playAll(t, b, col)
	}
	if !b.over || b.winner != 0 || b.line != nil {
		t.Fatalf("비겨야 합니다: over=%v winner=%d line=%v", b.over, b.winner, b.line)
	}
}

func TestCardsKeepTurnOnMatchAndHideFaces(t *testing.T) {
	b := newBoard(gameCards, unshuffled)
	playAll(t, b, 0, 10)
	if b.turn != 1 || b.cells[0] != 1 || b.cells[10] != 1 {
		t.Fatalf("맞히면 가져가고 한 번 더 해야 합니다: turn=%d cells=%v", b.turn, b.cells)
	}
	playAll(t, b, 1)
	if err := b.play(1, 1); err == nil {
		t.Fatal("같은 카드를 두 번 뒤집었습니다")
	}
	if err := b.play(1, 0); err == nil {
		t.Fatal("가져간 카드를 뒤집었습니다")
	}
	playAll(t, b, 2)
	if b.turn != 2 {
		t.Fatal("틀리면 차례가 넘어가야 합니다")
	}
	shown := b.shownFaces()
	for i, face := range shown {
		if isShown := slices.Contains([]int{0, 10, 1, 2}, i); isShown != (face >= 0) {
			t.Fatalf("%d번 카드의 그림이 %d로 보입니다", i, face)
		}
	}
	playAll(t, b, 1)
	if got := b.shownFaces(); got[2] != -1 || got[1] != 1 {
		t.Fatalf("다음 카드를 뒤집으면 틀린 카드는 덮어야 합니다: %v", got)
	}
}

func TestCardsEndByCount(t *testing.T) {
	b := newBoard(gameCards, unshuffled)
	// 1번이 네 쌍을 가져가고 틀린 뒤, 2번이 나머지를 모두 가져간다.
	playAll(t, b, 0, 10, 1, 11, 2, 12, 3, 13, 4, 15)
	for i := 4; i < 10; i++ {
		playAll(t, b, i, i+10)
	}
	if !b.over || b.winner != 2 || b.cardsOf(1) != 8 || b.cardsOf(2) != 12 {
		t.Fatalf("over=%v winner=%d %d:%d", b.over, b.winner, b.cardsOf(1), b.cardsOf(2))
	}
}

func TestShuffledCardsArePairs(t *testing.T) {
	a := newMinigameApp(t)
	count := map[int]int{}
	for i := range cardCount {
		count[a.board(gameCards).faces[i]]++
	}
	if len(count) != cardCount/2 {
		t.Fatalf("그림이 %d가지입니다", len(count))
	}
	for face, n := range count {
		if n != 2 || face < 0 || face >= cardFaces {
			t.Fatalf("그림 %d가 %d장입니다", face, n)
		}
	}
}

// minigameApp은 두 사람이 공원에 같이 있는 만나기다.
type minigameApp struct {
	*Service
	t       *testing.T
	now     *time.Time
	me, you core.User
}

func newMinigameApp(t *testing.T) *minigameApp {
	now := time.Date(2026, 12, 30, 12, 0, 0, 0, time.UTC)
	me, you := meetUsers()
	a := &minigameApp{Service: newMeetApp(&now), t: t, now: &now, me: me, you: you}
	a.beat(me, "park")
	a.beat(you, "park")
	return a
}

func (a *minigameApp) beat(u core.User, venue string) minigameView {
	a.t.Helper()
	return decodeOK[struct {
		Game minigameView `json:"game"`
	}](a.t, send(a.HandleMeetBeat, http.MethodPost, u, fmt.Sprintf(`{"v":%q,"x":10,"g":700}`, venue))).Game
}

func (a *minigameApp) play(u core.User, body string) minigameView {
	a.t.Helper()
	return decodeOK[minigameView](a.t, send(a.HandleMinigame, http.MethodPost, u, body))
}

func (a *minigameApp) refuse(u core.User, body string, want int) {
	a.t.Helper()
	if rec := send(a.HandleMinigame, http.MethodPost, u, body); rec.Code != want {
		a.t.Fatalf("%s: %d %s", body, rec.Code, rec.Body)
	}
}

// board는 kind를 시작한 판이다.
func (a *minigameApp) board(kind string) *minigameBoard {
	a.t.Helper()
	if t := a.minigames.couples[*a.me.CoupleID]; t == nil || t.game == nil {
		a.play(a.me, fmt.Sprintf(`{"do":"invite","kind":%q}`, kind))
		a.play(a.you, `{"do":"accept"}`)
	}
	return a.minigames.couples[*a.me.CoupleID].game.board
}

func TestMinigameInviteAcceptAndMoveReachPartner(t *testing.T) {
	a := newMinigameApp(t)
	yours := a.Changes.Subscribe(*a.you.CoupleID, "your-phone", a.you.ID, false)
	next := func() minigameView {
		t.Helper()
		select {
		case data := <-yours.Meet:
			var got struct {
				Game minigameView `json:"game"`
			}
			if err := json.Unmarshal(data, &got); err != nil {
				t.Fatal(err)
			}
			return got.Game
		default:
			t.Fatal("상대 화면에 판이 가지 않았습니다")
			return minigameView{}
		}
	}

	mine := a.play(a.me, `{"do":"invite","kind":"omok"}`)
	if mine.Game.Status != minigameInvited || mine.Game.Me != 1 {
		t.Fatalf("%+v", mine.Game)
	}
	if got := next(); got.Game.Status != minigameInvited || got.Game.Me != 2 || got.Rev != mine.Rev {
		t.Fatalf("%+v", got.Game)
	}
	a.refuse(a.me, `{"do":"accept"}`, http.StatusConflict)
	a.refuse(a.you, `{"do":"invite","kind":"cards"}`, http.StatusConflict)

	yoursView := a.play(a.you, `{"do":"accept"}`)
	mine = a.beat(a.me, "park")
	next()
	if mine.Game.Status != minigamePlaying || mine.Game.Me+yoursView.Game.Me != 3 || mine.Game.Turn != 1 {
		t.Fatalf("내 판 %+v, 상대 판 %+v", mine.Game, yoursView.Game)
	}

	first, second := a.me, a.you
	if mine.Game.Me == 2 {
		first, second = a.you, a.me
	}
	a.refuse(second, `{"do":"move","at":0}`, http.StatusConflict)
	moved := a.play(first, `{"do":"move","at":112}`)
	if moved.Game.Cells[112] != 1 || moved.Game.Turn != 2 || moved.Game.Last != 112 || moved.Rev <= mine.Rev {
		t.Fatalf("%+v", moved.Game)
	}
	if got := a.beat(second, "park"); got.Game.Cells[112] != 1 {
		t.Fatal("상대가 다음 박자에 따라잡지 못합니다")
	}
}

func TestMinigameNeedsBothInOnePlace(t *testing.T) {
	a := newMinigameApp(t)
	a.beat(a.you, "beach")
	a.refuse(a.me, `{"do":"invite","kind":"omok"}`, http.StatusConflict)
	// 내 집에 있는 나와 상대 집(나에게는 내 집)에 온 상대는 같은 곳에 있다.
	a.beat(a.me, "myHome")
	a.beat(a.you, "partnerHome")
	a.play(a.me, `{"do":"invite","kind":"omok"}`)
	a.refuse(a.me, `{"do":"invite","kind":"chess"}`, http.StatusBadRequest)
	a.refuse(a.me, `{"do":"dance"}`, http.StatusBadRequest)
}

func TestMinigameSameInviteFromBothStarts(t *testing.T) {
	a := newMinigameApp(t)
	a.play(a.me, `{"do":"invite","kind":"four"}`)
	if got := a.play(a.you, `{"do":"invite","kind":"four"}`); got.Game.Status != minigamePlaying {
		t.Fatalf("둘이 같은 게임을 골랐으면 시작해야 합니다: %+v", got.Game)
	}
}

func TestMinigameEndsTellOnlyTheOther(t *testing.T) {
	a := newMinigameApp(t)
	check := func(name string, u core.User, want string) {
		t.Helper()
		if got := a.beat(u, "park"); got.Game != nil || got.Why != want {
			t.Fatalf("%s: game=%+v why=%q", name, got.Game, got.Why)
		}
	}
	a.play(a.me, `{"do":"invite","kind":"omok"}`)
	a.play(a.you, `{"do":"quit"}`)
	check("거절당한 사람", a.me, minigameDeclined)
	check("거절한 사람", a.you, "")

	a.play(a.me, `{"do":"invite","kind":"omok"}`)
	a.play(a.me, `{"do":"quit"}`)
	check("초대를 거둔 상대", a.you, "")

	a.board(gameOmok)
	a.play(a.you, `{"do":"quit"}`)
	check("그만둔 상대", a.me, minigameQuit)

	a.play(a.me, `{"do":"invite","kind":"omok"}`)
	*a.now = a.now.Add(minigameInviteLife + time.Second)
	check("대답을 기다린 사람", a.me, minigameExpired)
	check("대답하지 않은 사람", a.you, "")
	a.refuse(a.you, `{"do":"accept"}`, http.StatusConflict)
}

func TestMinigameSurvivesLeavingButInviteDoesNot(t *testing.T) {
	a := newMinigameApp(t)
	a.play(a.me, `{"do":"invite","kind":"omok"}`)
	send(a.HandleLeaveMeet, http.MethodDelete, a.me, "")
	if got := a.beat(a.you, "park"); got.Game != nil || got.Why != minigameLeft {
		t.Fatalf("나간 사람의 초대가 남았습니다: %+v %q", got.Game, got.Why)
	}

	a.beat(a.me, "park")
	a.board(gameOmok)
	send(a.HandleLeaveMeet, http.MethodDelete, a.me, "")
	*a.now = a.now.Add(10 * time.Minute)
	if err := a.SweepMeets(context.Background()); err != nil {
		t.Fatal(err)
	}
	if got := a.beat(a.me, "park"); got.Game == nil || got.Game.Status != minigamePlaying {
		t.Fatalf("돌아오면 하던 판을 이어서 해야 합니다: %+v", got.Game)
	}
	before := a.beat(a.you, "park").Rev
	*a.now = a.now.Add(minigameLife + time.Second)
	if err := a.SweepMeets(context.Background()); err != nil {
		t.Fatal(err)
	}
	if len(a.minigames.couples) != 0 {
		t.Fatal("오래된 판이 메모리에 남았습니다")
	}
	if got := a.beat(a.you, "park"); got.Game != nil || got.Rev <= before {
		t.Fatalf("없어진 판을 화면이 치울 수 있어야 합니다: %+v", got)
	}
}

func TestMinigameCountsWinsAndSwapsFirst(t *testing.T) {
	a := newMinigameApp(t)
	firstOf := func() core.User {
		if a.beat(a.me, "park").Game.Me == 1 {
			return a.me
		}
		return a.you
	}
	a.board(gameFour)
	first := firstOf()
	second := a.you
	if first.ID == a.you.ID {
		second = a.me
	}
	for i := range 7 {
		if i%2 == 0 {
			a.play(first, `{"do":"move","at":0}`)
		} else {
			a.play(second, `{"do":"move","at":1}`)
		}
	}
	if got := a.beat(first, "park").Game; got.Status != minigameOver || got.Winner != 1 || got.Wins != [2]int{1, 0} {
		t.Fatalf("%+v", got)
	}
	if got := a.beat(second, "park").Game; got.Wins != [2]int{0, 1} {
		t.Fatalf("%+v", got.Wins)
	}
	a.refuse(second, `{"do":"move","at":2}`, http.StatusConflict)
	a.play(first, `{"do":"invite","kind":"four"}`)
	a.play(second, `{"do":"accept"}`)
	if firstOf().ID != second.ID {
		t.Fatal("다음 판은 다른 사람이 먼저 해야 합니다")
	}
}
