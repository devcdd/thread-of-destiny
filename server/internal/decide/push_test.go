package decide

import (
	"testing"
)

func TestAnswerNoteBody(t *testing.T) {
	strp := func(s string) *string { return &s }
	each := questionDetail{Mode: "each"}
	if got := answerNoteBody(each, nil, strp("비밀 답")); got != "답했어요. 나도 답하면 서로의 답이 열려요" {
		t.Fatalf("각자 답하기는 답을 숨긴다: %s", got)
	}
	each.PartnerAnswered = true
	if got := answerNoteBody(each, nil, strp("비밀 답")); got != "답했어요. 이제 서로의 답이 열렸어요" {
		t.Fatalf("상대가 이미 답했으면 열렸다고 알린다: %s", got)
	}
	together := questionDetail{Mode: "together", Options: []questionOption{{ID: "o1", Label: "파스타"}, {ID: "o2", Label: "초밥"}}}
	if got := answerNoteBody(together, strp("o2"), nil); got != "초밥" {
		t.Fatalf("같이 정하기는 고른 선택지를 넣는다: %s", got)
	}
	if got := answerNoteBody(together, nil, strp("  주말에\n바다  ")); got != "주말에 바다" {
		t.Fatalf("서술 답은 한 줄로 줄인다: %s", got)
	}
}
