package decide

import (
	"slices"
	"strings"
	"testing"
	"time"

	"thread-of-destiny/server/internal/core"
)

func TestAnswersRevealed(t *testing.T) {
	if answersRevealed("each", true, false) {
		t.Fatal("각자 답하기는 상대가 답하기 전에 열리면 안 된다")
	}
	if !answersRevealed("each", true, true) {
		t.Fatal("둘 다 답하면 열려야 한다")
	}
	if !answersRevealed("together", false, false) {
		t.Fatal("같이 정하기는 늘 열려 있다")
	}
}

func TestCanChangeAnswer(t *testing.T) {
	if !canChangeAnswer("each", true, false) {
		t.Fatal("공개 전에는 바꿀 수 있다")
	}
	if canChangeAnswer("each", true, true) {
		t.Fatal("공개 뒤에는 바꿀 수 없다")
	}
	if !canChangeAnswer("together", true, true) {
		t.Fatal("같이 정하기는 늘 바꿀 수 있다")
	}
}

func TestCheckPoke(t *testing.T) {
	now := time.Date(2026, 11, 30, 12, 0, 0, 0, core.KST)
	recent := now.Add(-30 * time.Minute)
	old := now.Add(-2 * time.Hour)
	waiting := questionSummary{AuthorAnswers: true, MineAnswered: true, AwaitsPartner: true}
	if checkPoke(questionSummary{AuthorAnswers: true, MineAnswered: true, PartnerAnswered: true}, nil, now) == nil {
		t.Fatal("상대가 답했으면 찌를 수 없다")
	}
	if checkPoke(questionSummary{AuthorAnswers: true, AwaitsPartner: true}, nil, now) == nil {
		t.Fatal("내가 답하기 전에는 찌를 수 없다")
	}
	if checkPoke(questionSummary{MineAnswered: true}, nil, now) == nil {
		t.Fatal("묻기만 한 상대는 찌를 수 없다")
	}
	if err := checkPoke(questionSummary{AwaitsPartner: true}, nil, now); err != nil {
		t.Fatalf("묻기만 한 사람은 답하지 않아도 찌를 수 있다: %v", err)
	}
	if checkPoke(waiting, &recent, now) == nil {
		t.Fatal("한 시간 안에 다시 찌를 수 없다")
	}
	if err := checkPoke(waiting, &old, now); err != nil {
		t.Fatal(err)
	}
}

func TestCleanOptions(t *testing.T) {
	got, err := cleanOptions([]string{" 반지 ", "", "반지", "목걸이"})
	if err != nil || strings.Join(got, ",") != "반지,목걸이" {
		t.Fatalf("got %v, %v", got, err)
	}
	if _, err := cleanOptions([]string{strings.Repeat("가", optionMaxRunes+1)}); err == nil {
		t.Fatal("너무 긴 선택지는 막아야 한다")
	}
	many := make([]string, optionMaxCount+1)
	for i := range many {
		many[i] = strings.Repeat("가", i+1)
	}
	if _, err := cleanOptions(many); err == nil {
		t.Fatal("선택지 개수를 넘으면 막아야 한다")
	}
}

func TestCanEditQuestion(t *testing.T) {
	if !canEditQuestion("me", "me", false) {
		t.Fatal("만든 사람은 상대가 답하기 전에 고칠 수 있다")
	}
	if canEditQuestion("me", "me", true) {
		t.Fatal("상대가 답한 뒤에는 고칠 수 없다")
	}
	if canEditQuestion("me", "partner", false) {
		t.Fatal("상대는 고칠 수 없다")
	}
}

func TestCleanEditedOptions(t *testing.T) {
	existing := []questionOption{{ID: "o1", Label: "반지"}, {ID: "o2", Label: "목걸이"}}
	got, err := cleanEditedOptions([]editedOption{
		{ID: "o1", Label: " 반지 "},
		{ID: "o2", Label: "시계"},
		{ID: "o1", Label: "팔찌"},
		{ID: "x", Label: "신발"},
		{Label: "시계"},
		{Label: ""},
	}, existing)
	want := []editedOption{{ID: "o1", Label: "반지"}, {ID: "o2", Label: "시계"}, {Label: "팔찌"}, {Label: "신발"}}
	if err != nil || !slices.Equal(got, want) {
		t.Fatalf("got %+v, %v", got, err)
	}
}
