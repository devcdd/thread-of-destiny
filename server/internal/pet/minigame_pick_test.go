package pet

import (
	"fmt"
	"math/rand/v2"
	"net/http"
	"slices"
	"sync"
	"testing"
	"unicode/utf8"

	"thread-of-destiny/server/internal/core"
)

const (
	scissors = iota
	rock
	paper
)

// pickBoth는 1번과 2번이 고른다. 누가 먼저 고를지는 그때그때 다르다.
func pickBoth(t *testing.T, b *minigameBoard, first, second int) {
	t.Helper()
	for who, at := range map[int]int{1: first, 2: second} {
		if err := b.play(who, at); err != nil {
			t.Fatalf("%d번이 %d: %v", who, at, err)
		}
	}
}

func TestRpsWinner(t *testing.T) {
	for _, c := range []struct{ first, second, want int }{
		{rock, scissors, 1}, {paper, rock, 1}, {scissors, paper, 1},
		{scissors, rock, 2}, {rock, paper, 2}, {paper, scissors, 2},
		{scissors, scissors, 0}, {rock, rock, 0}, {paper, paper, 0},
	} {
		if got := rpsWinner(c.first, c.second); got != c.want {
			t.Fatalf("%d 대 %d: %d번이 이겼습니다", c.first, c.second, got)
		}
	}
}

func TestRpsReplaysDrawsUntilThreeWins(t *testing.T) {
	b := newBoard(gameRps, unshuffled)
	pickBoth(t, b, rock, rock)
	pickBoth(t, b, rock, scissors)
	pickBoth(t, b, paper, scissors)
	pickBoth(t, b, scissors, paper)
	if b.over || b.roundsWonBy(1) != 2 || b.roundsWonBy(2) != 1 {
		t.Fatalf("over=%v rounds=%+v", b.over, b.rounds)
	}
	pickBoth(t, b, paper, rock)
	if !b.over || b.winner != 1 || len(b.rounds) != 5 {
		t.Fatalf("over=%v winner=%d rounds=%+v", b.over, b.winner, b.rounds)
	}
	if err := b.play(2, rock); err != errMinigameOver {
		t.Fatalf("끝난 판에서 골랐습니다: %v", err)
	}
}

func TestSameEndsWithoutAWinner(t *testing.T) {
	b := newBoard(gameSame, unshuffled)
	for i := range sameRounds {
		if b.over {
			t.Fatalf("%d번째 문제 전에 끝났습니다", i+1)
		}
		pickBoth(t, b, i%2, 0)
	}
	if !b.over || b.winner != 0 || b.roundsWonBy(1)+b.roundsWonBy(2) != 0 {
		t.Fatalf("over=%v winner=%d rounds=%+v", b.over, b.winner, b.rounds)
	}
}

func TestPickTakesOneChoiceARound(t *testing.T) {
	for _, kind := range []string{gameRps, gameSame} {
		b := newBoard(kind, unshuffled)
		for _, at := range []int{-1, pickOptions(kind)} {
			if err := b.play(1, at); err == nil {
				t.Fatalf("%s: 없는 %d를 골랐습니다", kind, at)
			}
		}
		// 차례가 없어서 2번이 먼저 골라도 된다.
		if err := b.play(2, 1); err != nil {
			t.Fatal(err)
		}
		if err := b.play(2, 0); err == nil {
			t.Fatalf("%s: 고른 것을 바꿨습니다", kind)
		}
		if b.turnFor(1) != 1 || b.turnFor(2) != 1 || len(b.rounds) != 0 {
			t.Fatalf("%s: 2번은 1번을 기다려야 합니다: %+v", kind, b)
		}
		if err := b.play(1, 0); err != nil {
			t.Fatal(err)
		}
		if b.turnFor(1) != 1 || b.turnFor(2) != 2 || b.rounds[0].Picks != [2]int{0, 1} {
			t.Fatalf("%s: 공개한 뒤에는 둘 다 다시 골라야 합니다: %+v", kind, b)
		}
	}
}

// 먼저 고른 사람이 무엇을 골랐든 상대가 받는 소식과 박자의 답이 글자 하나까지 같아야, 들여다봐도 알 수 없다.
func TestPickStaysHiddenUntilBothPick(t *testing.T) {
	for _, kind := range []string{gameRps, gameSame} {
		for _, isInviter := range []bool{true, false} {
			var streamed, beaten string
			for at := range pickOptions(kind) {
				a := newMinigameApp(t)
				picker, waiter := a.you, a.me
				if isInviter {
					picker, waiter = a.me, a.you
				}
				if b := a.board(kind); kind == gameSame {
					b.questions = sameQuestions[:sameRounds]
				}
				phone := a.Changes.Subscribe(*waiter.CoupleID, "phone", waiter.ID, false)
				mine := a.play(picker, fmt.Sprintf(`{"do":"move","at":%d}`, at))
				if mine.Game.Picks.Mine != at || mine.Game.Turn == mine.Game.Me || len(mine.Game.Picks.Rounds) != 0 {
					t.Fatalf("%s: 고른 사람에게는 고른 것이 보여야 합니다: %+v", kind, mine.Game.Picks)
				}
				data := string(<-phone.Meet)
				beat := send(a.HandleMeetBeat, http.MethodPost, waiter, `{"v":"park","x":10,"g":700}`).Body.String()
				if at > 0 && (data != streamed || beat != beaten) {
					t.Fatalf("%s: 고른 것에 따라 상대가 받는 것이 다릅니다\n%s\n%s\n%s\n%s", kind, streamed, data, beaten, beat)
				}
				streamed, beaten = data, beat
				theirs := a.beat(waiter, "park").Game
				if !theirs.Picks.Ready[mine.Game.Me-1] || theirs.Picks.Mine != -1 || theirs.Turn != theirs.Me {
					t.Fatalf("%s: 상대가 골랐다는 것만 보여야 합니다: %+v", kind, theirs.Picks)
				}

				shown := a.play(waiter, `{"do":"move","at":0}`).Game.Picks
				if len(shown.Rounds) != 1 || shown.Rounds[0].Picks[mine.Game.Me-1] != at || shown.Ready != [2]bool{} {
					t.Fatalf("%s: 둘 다 고르면 함께 공개해야 합니다: %+v", kind, shown)
				}
			}
		}
	}
}

// 둘이 정말로 동시에 골라도 한 번에 하나씩 공개된다. 답을 쓰는 동안 판이 바뀌는 것은 -race가 잡는다.
func TestBothPickAtTheSameMoment(t *testing.T) {
	a := newMinigameApp(t)
	b := a.board(gameSame)
	for round := range sameRounds {
		var wg sync.WaitGroup
		for _, u := range []core.User{a.me, a.you} {
			wg.Go(func() {
				if rec := send(a.HandleMinigame, http.MethodPost, u, `{"do":"move","at":1}`); rec.Code != http.StatusOK {
					t.Errorf("%d번째 문제: %d %s", round+1, rec.Code, rec.Body)
				}
			})
			wg.Go(func() { send(a.HandleMeetBeat, http.MethodPost, u, `{"v":"park","x":10,"g":700}`) })
		}
		wg.Wait()
		if len(b.rounds) != round+1 {
			t.Fatalf("%d번째 문제까지 골랐는데 %d개를 공개했습니다", round+1, len(b.rounds))
		}
	}
	if !b.over {
		t.Fatal("다섯 문제를 했는데 끝나지 않았습니다")
	}
}

func TestSoloPickHidesWhatTheBotPicked(t *testing.T) {
	a := newMinigameApp(t)
	a.play(a.me, `{"do":"solo","kind":"rps"}`)
	got := a.play(a.me, `{"do":"bot"}`)
	if b := a.minigames.solos[a.me.ID].game.board; b.picks[1] < 0 {
		t.Fatal("상대 캐릭터가 고르지 않았습니다")
	}
	if got.Game.Picks.Ready != [2]bool{false, true} || got.Game.Picks.Mine != -1 || got.Game.Turn != got.Game.Me {
		t.Fatalf("상대 캐릭터가 골랐다는 것만 보여야 합니다: %+v", got.Game)
	}
	if again := a.play(a.me, `{"do":"bot"}`); again.Rev != got.Rev {
		t.Fatal("상대 캐릭터가 두 번 골랐습니다")
	}
	if shown := a.play(a.me, `{"do":"move","at":1}`).Game.Picks; len(shown.Rounds) != 1 {
		t.Fatalf("둘 다 골랐는데 공개하지 않았습니다: %+v", shown)
	}
}

func TestBotPicksWithoutLooking(t *testing.T) {
	for _, kind := range []string{gameRps, gameSame} {
		options := pickOptions(kind)
		r := rand.New(rand.NewPCG(7, 7))
		counts := make([]int, options)
		for range 3000 {
			roll := r.Float64()
			want := botMove(newBoard(kind, unshuffled), nil, always(roll))
			counts[want]++
			for at := range options {
				b := newBoard(kind, unshuffled)
				if err := b.play(1, at); err != nil {
					t.Fatal(err)
				}
				if got := botMove(b, nil, always(roll)); got != want {
					t.Fatalf("%s: 사람이 %d를 고르자 %d에서 %d로 바꿨습니다", kind, at, want, got)
				}
			}
		}
		if slices.Min(counts) < 3000/options*9/10 {
			t.Fatalf("%s: 고르게 고르지 않습니다: %v", kind, counts)
		}
	}
}

func TestSameQuestionsAreShortAndDistinct(t *testing.T) {
	if len(sameQuestions) < 40 {
		t.Fatalf("문제가 %d개뿐입니다", len(sameQuestions))
	}
	seen := map[[2]string]bool{}
	for _, q := range sameQuestions {
		if seen[q] || seen[[2]string{q[1], q[0]}] || q[0] == q[1] {
			t.Fatalf("되풀이되는 문제입니다: %v", q)
		}
		seen[q] = true
		for _, option := range q {
			if n := utf8.RuneCountInString(option); n == 0 || n > 7 {
				t.Fatalf("보기의 길이가 %d자입니다: %q", n, option)
			}
		}
	}
}

func TestSameDoesNotRepeatQuestionsInARow(t *testing.T) {
	a := newMinigameApp(t)
	seen := map[[2]string]bool{}
	for game := range len(sameQuestions) / sameRounds {
		view := a.play(a.me, `{"do":"solo","kind":"same"}`)
		for round := range sameRounds {
			if got := len(view.Game.Picks.Questions); got != round+1 {
				t.Fatalf("%d번째 문제에서 %d개가 보입니다", round+1, got)
			}
			a.play(a.me, `{"do":"move","at":0}`)
			view = a.play(a.me, `{"do":"bot"}`)
		}
		for _, q := range view.Game.Picks.Questions {
			if seen[q] {
				t.Fatalf("%d번째 판에 나왔던 문제가 또 나왔습니다: %v", game+1, q)
			}
			seen[q] = true
		}
	}
	if next := a.play(a.me, `{"do":"solo","kind":"same"}`); len(next.Game.Picks.Questions) != 1 {
		t.Fatalf("문제를 다 낸 뒤에 새 판을 시작하지 못했습니다: %+v", next.Game.Picks)
	}
}

// 먼저 하는 사람이 없는 판이 사이에 끼어도 오목은 번갈아 먼저 한다.
func TestPickGameKeepsWhoGoesFirstNext(t *testing.T) {
	a := newMinigameApp(t)
	firstOf := func(kind string) core.User {
		b := a.board(kind)
		defer func() { b.over = true }()
		if a.beat(a.me, "park").Game.Me == 1 {
			return a.me
		}
		return a.you
	}
	again := func(kind string) core.User {
		a.play(a.me, fmt.Sprintf(`{"do":"invite","kind":%q}`, kind))
		a.play(a.you, `{"do":"accept"}`)
		return firstOf(kind)
	}
	before := firstOf(gameOmok)
	again(gameRps)
	if after := again(gameOmok); after.ID == before.ID {
		t.Fatal("같은 사람이 이어서 먼저 합니다")
	}
}
