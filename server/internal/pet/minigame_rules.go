package pet

import (
	"net/http"
	"slices"

	"thread-of-destiny/server/internal/httpx"
)

// 미니게임의 이름. 화면의 apps/web/src/features/pet/meet/minigame.ts와 같다.
const (
	gameCards = "cards"
	gameOmok  = "omok"
	gameFour  = "four"
	// 아래 둘은 번갈아 두지 않고 둘이 동시에 고른다(isPickGame).
	gameRps  = "rps"
	gameSame = "same"
)

const (
	cardCount = 20
	// 화면이 가진 카드 그림의 수(minigame.ts의 CARD_FACES). 판마다 이 가운데 열 가지를 뽑는다.
	cardFaces = 16

	omokSize = 15
	omokRun  = 5

	fourCols = 7
	fourRows = 6
	fourRun  = 4

	// 비긴 판까지 평균 여섯 번 남짓 내서 30초 안팎에 끝난다.
	rpsWins = 3
	// 이심전심 한 판에 내는 문제의 수
	sameRounds = 5
)

// minigameBoard는 게임 하나의 판이다. 두 사람은 1과 2로 부르고, 1이 먼저 한다.
type minigameBoard struct {
	kind string
	turn int
	// 칸마다 둔 사람. 카드는 가져간 사람이고, 비어 있거나 아직 덮여 있으면 0이다.
	cells []int
	// 카드마다 그림 번호
	faces []int
	// 이번 차례에 뒤집은 카드. 두 장이 되면 다음에 뒤집을 때까지 그대로 두고, 덮는 것은 화면이 한다.
	open []int
	// 마지막으로 둔 자리. 아직 두지 않았으면 -1이다.
	last int
	over bool
	// 이긴 사람. 비겼으면 0이다.
	winner int
	// 이긴 줄
	line []int
	// 동시에 고르는 게임에서 1번과 2번이 이번에 고른 것. 아직이면 -1이다. 둘 다 고르면 rounds로 옮긴다.
	picks [2]int
	// 둘 다 골라서 공개된 것
	rounds []minigameRound
	// 이심전심의 문제마다 두 보기
	questions [][2]string
}

// minigameRound는 둘이 동시에 골라서 공개된 한 번이다.
type minigameRound struct {
	Picks [2]int `json:"picks"`
	// 이번에 이긴 사람. 비겼거나 겨루지 않는 이심전심이면 0이다.
	Winner int `json:"winner"`
}

var noPicks = [2]int{-1, -1}

func isMinigame(kind string) bool {
	return kind == gameCards || kind == gameOmok || kind == gameFour || isPickGame(kind)
}

// isPickGame은 차례 없이 둘이 동시에 고르고 함께 공개하는 게임인지다.
func isPickGame(kind string) bool {
	return kind == gameRps || kind == gameSame
}

// pickOptions는 동시에 고르는 게임에서 고를 수 있는 것의 수다. 가위바위보는 가위, 바위, 보를 0, 1, 2로 적는다.
func pickOptions(kind string) int {
	if kind == gameRps {
		return 3
	}
	return 2
}

// newBoard는 빈 판을 만든다. shuffle은 rand.Shuffle과 같은 모양이고, 테스트에서 카드 순서를 정할 때 바꾼다.
func newBoard(kind string, shuffle func(n int, swap func(i, j int))) *minigameBoard {
	b := &minigameBoard{kind: kind, turn: 1, last: -1, picks: noPicks}
	switch kind {
	case gameOmok:
		b.cells = make([]int, omokSize*omokSize)
	case gameFour:
		b.cells = make([]int, fourCols*fourRows)
	case gameCards:
		b.cells = make([]int, cardCount)
		deck := make([]int, cardFaces)
		for i := range deck {
			deck[i] = i
		}
		shuffle(len(deck), func(i, j int) { deck[i], deck[j] = deck[j], deck[i] })
		pairs := deck[:cardCount/2]
		b.faces = append(slices.Clone(pairs), pairs...)
		shuffle(len(b.faces), func(i, j int) { b.faces[i], b.faces[j] = b.faces[j], b.faces[i] })
	}
	return b
}

// awaits는 who가 두거나 고를 차례인지다. 동시에 고르는 게임에서는 둘 다 그럴 수 있다.
func (b *minigameBoard) awaits(who int) bool {
	if isPickGame(b.kind) {
		return b.picks[who-1] < 0
	}
	return b.turn == who
}

// turnFor는 who의 화면에 알려 줄 차례다. 동시에 고르는 게임에서는 내가 아직 고르지 않았으면 내 차례고, 골랐으면 상대 차례다.
func (b *minigameBoard) turnFor(who int) int {
	switch {
	case !isPickGame(b.kind):
		return b.turn
	case b.awaits(who):
		return who
	}
	return 3 - who
}

// play는 who가 at에 둔다. at은 칸 번호이고, 사목은 떨어뜨릴 줄 번호, 동시에 고르는 게임은 고른 것의 번호다.
func (b *minigameBoard) play(who, at int) error {
	if b.over {
		return errMinigameOver
	}
	if isPickGame(b.kind) {
		return b.pick(who, at)
	}
	if b.turn != who {
		return httpx.Error(http.StatusConflict, "아직 내 차례가 아니에요")
	}
	switch b.kind {
	case gameCards:
		return b.flip(at)
	case gameFour:
		return b.drop(at)
	}
	if at < 0 || at >= len(b.cells) || b.cells[at] != 0 {
		return httpx.Error(http.StatusConflict, "거기에는 둘 수 없어요")
	}
	b.put(at, omokSize, omokRun)
	return nil
}

func (b *minigameBoard) drop(col int) error {
	if col < 0 || col >= fourCols || b.cells[col] != 0 {
		return httpx.Error(http.StatusConflict, "그 줄은 꽉 찼어요")
	}
	at := col
	for at+fourCols < len(b.cells) && b.cells[at+fourCols] == 0 {
		at += fourCols
	}
	b.put(at, fourCols, fourRun)
	return nil
}

func (b *minigameBoard) put(at, cols, run int) {
	b.cells[at] = b.turn
	b.last = at
	if line := lineThrough(b.cells, cols, at, run); line != nil {
		b.over, b.winner, b.line = true, b.turn, line
		return
	}
	if !slices.Contains(b.cells, 0) {
		b.over = true
		return
	}
	b.turn = 3 - b.turn
}

func (b *minigameBoard) flip(at int) error {
	if len(b.open) == 2 {
		b.open = nil
	}
	if at < 0 || at >= len(b.cells) || b.cells[at] != 0 || slices.Contains(b.open, at) {
		return httpx.Error(http.StatusConflict, "이미 뒤집은 카드예요")
	}
	b.open = append(b.open, at)
	b.last = at
	if len(b.open) < 2 {
		return nil
	}
	if first := b.open[0]; b.faces[first] != b.faces[at] {
		b.turn = 3 - b.turn
		return nil
	}
	b.cells[b.open[0]], b.cells[at] = b.turn, b.turn
	if slices.Contains(b.cells, 0) {
		return nil
	}
	b.over = true
	if mine, theirs := b.cardsOf(1), b.cardsOf(2); mine != theirs {
		b.winner = 1
		if theirs > mine {
			b.winner = 2
		}
	}
	return nil
}

// pick은 who가 고른 것을 받아 두고, 둘 다 골랐으면 공개하고 다음으로 넘어간다.
func (b *minigameBoard) pick(who, at int) error {
	if !b.awaits(who) {
		return httpx.Error(http.StatusConflict, "이미 골랐어요")
	}
	if at < 0 || at >= pickOptions(b.kind) {
		return httpx.Error(http.StatusConflict, "고를 수 없는 것이에요")
	}
	b.picks[who-1] = at
	if b.awaits(3 - who) {
		return nil
	}
	round := minigameRound{Picks: b.picks}
	if b.kind == gameRps {
		round.Winner = rpsWinner(b.picks[0], b.picks[1])
	}
	b.rounds, b.picks = append(b.rounds, round), noPicks
	if b.kind == gameSame {
		b.over = len(b.rounds) == sameRounds
	} else if round.Winner != 0 && b.roundsWonBy(round.Winner) == rpsWins {
		b.over, b.winner = true, round.Winner
	}
	return nil
}

// rpsWinner는 이긴 사람이 1번인지 2번인지고, 비겼으면 0이다. 가위, 바위, 보의 차례로 바로 앞의 것을 이긴다.
func rpsWinner(first, second int) int {
	return (first - second + 3) % 3
}

func (b *minigameBoard) roundsWonBy(who int) int {
	count := 0
	for _, round := range b.rounds {
		if round.Winner == who {
			count++
		}
	}
	return count
}

// minigamePicks는 동시에 고르는 게임에서 한 사람이 보는 것이다.
type minigamePicks struct {
	// 이번에 1번과 2번이 골랐는지
	Ready [2]bool `json:"ready"`
	// 보는 사람이 이번에 고른 것. 아직이면 -1이다. 상대가 무엇을 골랐는지는 둘 다 골라 rounds에 들어간 뒤에만 보인다.
	Mine   int             `json:"mine"`
	Rounds []minigameRound `json:"rounds"`
	// 지금까지 나온 문제. 마지막이 지금 고를 문제다.
	Questions [][2]string `json:"questions,omitempty"`
}

func (b *minigameBoard) picksFor(who int) *minigamePicks {
	if !isPickGame(b.kind) {
		return nil
	}
	return &minigamePicks{
		Ready:     [2]bool{!b.awaits(1), !b.awaits(2)},
		Mine:      b.picks[who-1],
		Rounds:    append([]minigameRound{}, b.rounds...),
		Questions: b.questions[:min(len(b.rounds)+1, len(b.questions))],
	}
}

func (b *minigameBoard) cardsOf(who int) int {
	count := 0
	for _, cell := range b.cells {
		if cell == who {
			count++
		}
	}
	return count
}

// shownFaces는 뒤집혀 있는 카드의 그림만 알려 준다. 덮인 카드는 -1이라서 받은 답을 들여다봐도 알 수 없다.
func (b *minigameBoard) shownFaces() []int {
	if b.kind != gameCards {
		return nil
	}
	shown := make([]int, len(b.faces))
	for i, face := range b.faces {
		shown[i] = -1
		if b.cells[i] != 0 || slices.Contains(b.open, i) {
			shown[i] = face
		}
	}
	return shown
}

// 줄이 이어지는 네 방향. 가로, 세로, 내리막, 오르막이다.
var lineSteps = [][2]int{{1, 0}, {0, 1}, {1, 1}, {1, -1}}

// lineThrough는 at을 지나 같은 사람 것이 need개 이상 이어진 줄을 찾는다. 오목도 여섯 개 이상을 이긴 것으로 본다.
func lineThrough(cells []int, cols, at, need int) []int {
	rows, who := len(cells)/cols, cells[at]
	for _, step := range lineSteps {
		line := []int{at}
		for _, sign := range []int{1, -1} {
			dx, dy := step[0]*sign, step[1]*sign
			for x, y := at%cols+dx, at/cols+dy; x >= 0 && x < cols && y >= 0 && y < rows && cells[y*cols+x] == who; x, y = x+dx, y+dy {
				line = append(line, y*cols+x)
			}
		}
		if len(line) >= need {
			slices.Sort(line)
			return line
		}
	}
	return nil
}
