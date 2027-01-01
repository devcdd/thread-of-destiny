package pet

import (
	"context"
	"fmt"
	"math/rand/v2"
	"net/http"
	"testing"
	"time"
)

// 난수를 고정한다. 0이면 상대의 줄을 못 보고 지나치고, 1에 가까우면 늘 본다.
func always(v float64) func() float64 { return func() float64 { return v } }

const (
	blinking = 0.0
	watching = 0.99
)

// boardWith는 1번과 2번의 돌을 놓아 둔 판이다. 2번이 둘 차례다.
func boardWith(kind string, first, second []int) *minigameBoard {
	b := newBoard(kind, unshuffled)
	for _, at := range first {
		b.cells[at] = 1
	}
	for _, at := range second {
		b.cells[at] = 2
	}
	b.turn = 2
	return b
}

func TestBotTakesTheWinBeforeBlocking(t *testing.T) {
	omok := boardWith(gameOmok, []int{0, 1, 2, 3}, []int{100, 101, 102, 103})
	four := boardWith(gameFour, []int{35, 28, 21}, []int{36, 37, 38})
	for _, roll := range []float64{blinking, 0.5, watching} {
		if at := botMove(omok, nil, always(roll)); at != 99 && at != 104 {
			t.Fatalf("이길 수를 두고 %d에 뒀습니다", at)
		}
		if at := botMove(four, nil, always(roll)); at != 4 {
			t.Fatalf("이길 수를 두고 %d번 줄에 떨어뜨렸습니다", at)
		}
	}
}

func TestBotBlocksUnlessItBlinks(t *testing.T) {
	// 왼쪽 벽에 붙은 네 개라서 막을 자리가 4 하나다.
	omok := boardWith(gameOmok, []int{0, 1, 2, 3}, []int{110, 125, 140})
	four := boardWith(gameFour, []int{35, 28, 21}, []int{38, 39})
	if at := botMove(omok, nil, always(watching)); at != 4 {
		t.Fatalf("막지 않고 %d에 뒀습니다", at)
	}
	if at := botMove(four, nil, always(watching)); at != 0 {
		t.Fatalf("막지 않고 %d번 줄에 떨어뜨렸습니다", at)
	}
	if at := botMove(omok, nil, always(blinking)); at == 4 {
		t.Fatal("못 보고 지나칠 때도 막았습니다")
	}
	if at := botMove(four, nil, always(blinking)); at == 0 {
		t.Fatal("못 보고 지나칠 때도 막았습니다")
	}
	r := rand.New(rand.NewPCG(1, 1))
	blocked := 0
	for range 1000 {
		if botMove(omok, nil, r.Float64) == 4 {
			blocked++
		}
	}
	if blocked < 800 || blocked > 900 {
		t.Fatalf("1000번 가운데 %d번 막았습니다", blocked)
	}
}

func TestBotDoesNotHandOverTheSpotAbove(t *testing.T) {
	// 3번 줄에 떨어뜨리면 그 위의 31이 비어서, 상대가 28, 29, 30에 이어 이긴다.
	b := boardWith(gameFour, []int{28, 29, 30, 36}, []int{35, 37, 39})
	r := rand.New(rand.NewPCG(2, 2))
	for range 300 {
		if at := botMove(b, nil, r.Float64); at == 3 {
			t.Fatal("상대가 이길 자리를 받쳐 줬습니다")
		}
	}
}

func TestBotUsesOnlyCardsItRemembers(t *testing.T) {
	// 섞지 않으면 카드 i와 i+10이 짝이다.
	b := newBoard(gameCards, unshuffled)
	seen := map[int]bool{3: true, 13: true, 5: true}
	first := botMove(b, seen, always(watching))
	if first != 3 {
		t.Fatalf("아는 짝을 두고 %d를 뒤집었습니다", first)
	}
	playAll(t, b, first)
	if at := botMove(b, seen, always(watching)); at != 13 {
		t.Fatalf("짝을 알면서 %d를 뒤집었습니다", at)
	}

	r := rand.New(rand.NewPCG(3, 3))
	lucky := 0
	for range 1000 {
		b := newBoard(gameCards, unshuffled)
		playAll(t, b, 0)
		at := botMove(b, map[int]bool{5: true}, r.Float64)
		if at == 5 {
			t.Fatal("짝이 아닌 줄 아는 카드를 뒤집었습니다")
		}
		if at == 10 {
			lucky++
		}
	}
	// 외우지 않은 열여덟 장 가운데 하나를 찍는 것과 같아야 한다.
	if lucky > 100 {
		t.Fatalf("보지 않은 짝을 1000번 가운데 %d번 맞혔습니다", lucky)
	}
}

// randomMove는 둘 수 있는 자리 가운데 아무 데나 고른다.
func randomMove(b *minigameBoard, r *rand.Rand) int {
	if isPickGame(b.kind) {
		return r.IntN(pickOptions(b.kind))
	}
	spots := emptyCells(b.cells)
	if b.kind == gameFour {
		spots = fourLandings(b.cells)
	}
	at := pickOne(spots, r.Float64)
	if b.kind == gameFour {
		return at % fourCols
	}
	if b.kind == gameCards && len(b.open) == 1 && b.open[0] == at {
		return randomMove(b, r)
	}
	return at
}

func TestBotFinishesEveryGameAndBeatsRandomMoves(t *testing.T) {
	const games = 400
	r := rand.New(rand.NewPCG(4, 4))
	for _, kind := range []string{gameCards, gameOmok, gameFour} {
		won := 0
		for i := range games {
			b, seen, bot := newBoard(kind, r.Shuffle), map[int]bool{}, 1+i%2
			for range 2000 {
				if b.over {
					break
				}
				at := randomMove(b, r)
				if b.turn == bot {
					at = botMove(b, seen, r.Float64)
				}
				if err := b.play(b.turn, at); err != nil {
					t.Fatalf("%s %d번째 판, %d: %v", kind, i, at, err)
				}
				botGlance(seen, at, r.Float64)
			}
			if !b.over {
				t.Fatalf("%s %d번째 판이 끝나지 않습니다", kind, i)
			}
			if b.winner == bot {
				won++
			}
		}
		t.Logf("%s: 아무 데나 두는 상대에게 %d판 가운데 %d판 이김", kind, games, won)
		if won < games*95/100 {
			t.Fatalf("%s: 아무 데나 두는 상대에게 %d판만 이겼습니다", kind, won)
		}
	}
}

// 오목과 사목은 판이 가득 찰 때까지 둬도 둘 자리를 고른다.
func TestBotFillsTheBoard(t *testing.T) {
	r := rand.New(rand.NewPCG(5, 5))
	for _, kind := range []string{gameOmok, gameFour} {
		b := newBoard(kind, unshuffled)
		for left := len(b.cells); left > 0; left-- {
			if err := b.play(b.turn, botMove(b, nil, r.Float64)); err != nil {
				t.Fatalf("%s, %d칸 남음: %v", kind, left, err)
			}
			// 이긴 줄이 나와도 계속 두게 지운다.
			b.over, b.winner, b.line, b.turn = false, 0, nil, 1+left%2
		}
	}
}

// playSolo는 me가 혼자 하는 판을 아무 데나 두면서 끝까지 한다.
func (a *minigameApp) playSolo(kind string) minigameView {
	a.t.Helper()
	r := rand.New(rand.NewPCG(6, 6))
	view := a.play(a.me, fmt.Sprintf(`{"do":"solo","kind":%q}`, kind))
	for range 1000 {
		if view.Game == nil || view.Game.Status != minigamePlaying {
			return view
		}
		before := view.Rev
		if view.Game.Turn == view.Game.Me {
			view = a.play(a.me, fmt.Sprintf(`{"do":"move","at":%d}`, randomMove(a.minigames.solos[a.me.ID].game.board, r)))
		} else {
			view = a.play(a.me, `{"do":"bot"}`)
		}
		if view.Rev <= before {
			a.t.Fatalf("판이 바뀌었는데 번호가 %d에서 %d가 됐습니다", before, view.Rev)
		}
	}
	a.t.Fatal("혼자 하는 판이 끝나지 않습니다")
	return view
}

func TestSoloStartsAloneAndStaysPrivate(t *testing.T) {
	a := newMinigameApp(t)
	send(a.HandleLeaveMeet, http.MethodDelete, a.you, "")
	yours := a.Changes.Subscribe(*a.you.CoupleID, "your-phone", a.you.ID, false)
	a.refuse(a.me, `{"do":"solo","kind":"chess"}`, http.StatusBadRequest)
	games := []string{gameCards, gameOmok, gameFour, gameRps, gameSame}
	for _, kind := range games {
		view := a.playSolo(kind)
		if !view.Game.Solo || view.Game.Kind != kind || view.Game.Status != minigameOver {
			t.Fatalf("%+v", view.Game)
		}
	}
	select {
	case data := <-yours.Meet:
		t.Fatalf("혼자 하는 판이 상대에게 갔습니다: %s", data)
	default:
	}
	if got := a.beat(a.you, "park"); got.Game != nil {
		t.Fatalf("혼자 하는 판이 상대에게 보입니다: %+v", got.Game)
	}
	if got := a.beat(a.me, "park").Game; got == nil || got.Wins[0]+got.Wins[1] > len(games)-1 || got.Wins[0]+got.Wins[1] == 0 {
		t.Fatalf("이긴 수를 잘못 셌습니다: %+v", got)
	}
}

func TestSoloKeepsTheRulesOfTheTable(t *testing.T) {
	a := newMinigameApp(t)
	send(a.HandleLeaveMeet, http.MethodDelete, a.you, "")
	view := a.play(a.me, `{"do":"solo","kind":"omok"}`)
	first := view.Game.Me
	a.refuse(a.me, `{"do":"solo","kind":"cards"}`, http.StatusConflict)
	if view.Game.Me == 2 {
		a.refuse(a.me, `{"do":"move","at":0}`, http.StatusConflict)
		view = a.play(a.me, `{"do":"bot"}`)
	}
	if got := a.play(a.me, `{"do":"bot"}`); got.Rev != view.Rev || got.Game.Turn != got.Game.Me {
		t.Fatalf("내 차례에 상대 캐릭터가 뒀습니다: %+v", got)
	}

	send(a.HandleLeaveMeet, http.MethodDelete, a.me, "")
	*a.now = a.now.Add(10 * time.Minute)
	if err := a.SweepMeets(context.Background()); err != nil {
		t.Fatal(err)
	}
	if got := a.beat(a.me, "myHome"); got.Game == nil || got.Game.ID != view.Game.ID || got.Game.Status != minigamePlaying {
		t.Fatalf("돌아오면 하던 판을 이어서 해야 합니다: %+v", got.Game)
	}

	if got := a.play(a.me, `{"do":"quit"}`); got.Game != nil || got.Why != "" || got.Rev <= view.Rev {
		t.Fatalf("그만뒀는데 판이 남았습니다: %+v", got)
	}
	if got := a.play(a.me, `{"do":"bot"}`); got.Game != nil {
		t.Fatalf("판이 없는데 상대 캐릭터가 뒀습니다: %+v", got.Game)
	}
	if again := a.play(a.me, `{"do":"solo","kind":"omok"}`); again.Game.Me == first {
		t.Fatal("다음 판은 다른 쪽이 먼저 해야 합니다")
	}

	*a.now = a.now.Add(minigameLife + time.Second)
	if err := a.SweepMeets(context.Background()); err != nil {
		t.Fatal(err)
	}
	if len(a.minigames.solos) != 0 {
		t.Fatal("오래된 혼자 하는 판이 메모리에 남았습니다")
	}
}

func TestRealPartnerComesBeforeSolo(t *testing.T) {
	a := newMinigameApp(t)
	a.board(gameOmok)
	a.refuse(a.me, `{"do":"solo","kind":"cards"}`, http.StatusConflict)
	a.play(a.you, `{"do":"quit"}`)

	solo := a.play(a.me, `{"do":"solo","kind":"cards"}`)
	if solo.Game == nil || !solo.Game.Solo {
		t.Fatalf("%+v", solo)
	}
	a.beat(a.you, "beach")
	a.refuse(a.you, `{"do":"invite","kind":"four"}`, http.StatusConflict)
	if got := a.beat(a.me, "park"); got.Game == nil || !got.Game.Solo {
		t.Fatalf("하자고 하지 못했는데 혼자 하던 판이 없어졌습니다: %+v", got.Game)
	}

	a.beat(a.you, "park")
	mine := a.Changes.Subscribe(*a.me.CoupleID, "my-phone", a.me.ID, false)
	a.play(a.you, `{"do":"invite","kind":"four"}`)
	select {
	case <-mine.Meet:
	default:
		t.Fatal("하자고 한 것이 화면에 가지 않았습니다")
	}
	invited := a.beat(a.me, "park")
	if invited.Game.Solo || invited.Game.Status != minigameInvited || invited.Game.Me != 2 || invited.Rev <= solo.Rev {
		t.Fatalf("혼자 하던 판을 치우고 초대를 보여 줘야 합니다: %+v", invited)
	}
	a.refuse(a.me, `{"do":"solo","kind":"cards"}`, http.StatusConflict)
	if got := a.play(a.me, `{"do":"bot"}`); got.Rev != invited.Rev || got.Game.Status != minigameInvited {
		t.Fatalf("초대받은 동안 상대 캐릭터가 뒀습니다: %+v", got.Game)
	}
	if declined := a.play(a.me, `{"do":"quit"}`); declined.Game != nil || declined.Rev <= invited.Rev {
		t.Fatalf("거절한 뒤에 치운 판이 다시 보입니다: %+v", declined)
	}
}

// 둘이 하던 판이 끝나 있어도 혼자 할 수 있고, 그동안 상대는 끝난 판을 그대로 본다.
func TestSoloAfterSharedGameIsOver(t *testing.T) {
	a := newMinigameApp(t)
	b := a.board(gameFour)
	b.over, b.winner = true, 1
	solo := a.play(a.me, `{"do":"solo","kind":"omok"}`)
	if !solo.Game.Solo || solo.Game.Status != minigamePlaying {
		t.Fatalf("%+v", solo.Game)
	}
	if got := a.beat(a.you, "park").Game; got.Solo || got.Status != minigameOver {
		t.Fatalf("%+v", got)
	}
	a.play(a.you, `{"do":"invite","kind":"four"}`)
	if got := a.beat(a.me, "park"); got.Game.Solo || got.Game.Status != minigameInvited || got.Rev <= solo.Rev {
		t.Fatalf("%+v", got)
	}
}
