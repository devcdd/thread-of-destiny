package decide

import (
	"fmt"
	"net/http"
	"slices"
	"strings"
	"sync"
	"testing"

	"thread-of-destiny/server/internal/core"
)

// answerWith는 답의 소식이 남을 때까지 기다린다. 소식은 요청이 끝난 뒤 따로 남겨서, 기다리지 않으면 다음 요청이 고칠 소식을 못 찾을 수 있다.
func answerWith(t *testing.T, a *Service, u core.User, q questionDetail, label string) questionDetail {
	t.Helper()
	code, d := call(t, a.HandleAnswerQuestion, u, http.MethodPut, q.ID, fmt.Sprintf(`{"optionId":%q}`, optionID(t, q, label)))
	if code != http.StatusOK {
		t.Fatalf("%s 고르기: %d", label, code)
	}
	a.Notifying.Wait()
	return d
}

// decideOn은 화면에 보이던 결론이 base일 때 label을 결론으로 고른다. 아직 결론이 없었으면 base는 빈 글자다.
func decideOn(t *testing.T, a *Service, u core.User, q questionDetail, label, base string) (int, questionDetail) {
	t.Helper()
	baseID := "null"
	if base != "" {
		baseID = fmt.Sprintf("%q", optionID(t, q, base))
	}
	return call(t, a.HandleDecideQuestion, u, http.MethodPut, q.ID, fmt.Sprintf(`{"optionId":%q,"baseOptionId":%s}`, optionID(t, q, label), baseID))
}

// splitQuestion은 me가 해돋이를, partner가 떡국을 골라 답이 갈린 질문이다.
func splitQuestion(t *testing.T, a *Service, me, partner core.User, mode string) questionDetail {
	t.Helper()
	_, q := call(t, a.HandleCreateQuestion, me, http.MethodPost, "", fmt.Sprintf(`{"title":"1월 1일에 뭐 할까?","kind":"choice","mode":%q,"options":["해돋이","떡국","늦잠"]}`, mode))
	answerWith(t, a, me, q, "해돋이")
	return answerWith(t, a, partner, q, "떡국")
}

func TestDecideAfterSplit(t *testing.T) {
	a := newDBApp(t)
	me, partner := newTestCouple(t, a)
	const title = "테스트 · 1월 1일에 뭐 할까?: "

	q := splitQuestion(t, a, me, partner, "each")
	if q.Decision != nil || q.Result != nil {
		t.Fatalf("아직 정하지 않았으면 결론이 없어야 한다: %+v", q.questionSummary)
	}
	code, d := decideOn(t, a, partner, q, "떡국", "")
	if code != http.StatusOK || d.Decision == nil || d.Decision.OptionID != optionID(t, q, "떡국") || d.Decision.By == nil || *d.Decision.By != partner.ID || d.Result == nil || *d.Result != "떡국" {
		t.Fatalf("한 사람이 고르면 결론이 되어야 한다: %d %+v", code, d.questionSummary)
	}
	if d.CanChange || *d.Mine.OptionID != optionID(t, q, "떡국") || *d.Partner.OptionID != optionID(t, q, "해돋이") || *d.Matched {
		t.Fatalf("결론을 정해도 각자 고른 답은 잠긴 채 그대로여야 한다: %+v", d)
	}
	if got := answerNotes(t, a, me); !slices.Contains(got, title+"떡국으로 정했어요") {
		t.Fatalf("결론을 상대에게 알려야 한다: %q", got)
	}
	for _, u := range []core.User{me, partner} {
		if s := listQuestions(t, a, u)[0]; s.Decision == nil || s.Result == nil || *s.Result != "떡국" {
			t.Fatalf("목록에도 결론이 있어야 한다: %+v", s)
		}
	}

	notes := len(answerNotes(t, a, me))
	if code, _ := decideOn(t, a, partner, q, "떡국", "떡국"); code != http.StatusOK || len(answerNotes(t, a, me)) != notes {
		t.Fatalf("같은 결론을 다시 골라도 또 알리지 않아야 한다: %d", code)
	}

	if code, d := decideOn(t, a, me, q, "늦잠", "떡국"); code != http.StatusOK || *d.Result != "늦잠" || *d.Decision.By != me.ID {
		t.Fatalf("상대가 정한 결론도 바꿀 수 있고 아무도 안 고른 선택지로도 정할 수 있어야 한다: %d %+v", code, d.questionSummary)
	}
	if got := answerNotes(t, a, partner); !slices.Contains(got, title+"결론을 바꿨어요: 떡국에서 늦잠으로") {
		t.Fatalf("바꾼 결론을 상대에게 알려야 한다: %q", got)
	}
	if got := answerNotes(t, a, me); slices.Contains(got, title+"떡국으로 정했어요") {
		t.Fatalf("바뀐 뒤에는 앞의 결론을 알린 소식이 남지 않아야 한다: %q", got)
	}

	setQuiet(t, a, me, true)
	decideOn(t, a, me, q, "해돋이", "늦잠")
	if got := answerNotes(t, a, partner); slices.ContainsFunc(got, func(note string) bool {
		return note != title+"답했어요. 나도 답하면 서로의 답이 열려요"
	}) {
		t.Fatalf("살금살금 모드로 바꾸면 알리지 않고, 틀린 말이 된 소식도 남지 않아야 한다: %q", got)
	}
}

func TestDecideIsRejected(t *testing.T) {
	a := newDBApp(t)
	me, partner := newTestCouple(t, a)
	q := splitQuestion(t, a, me, partner, "each")

	if code, _ := call(t, a.HandleDecideQuestion, me, http.MethodPut, q.ID, `{"optionId":"없는 선택지"}`); code != http.StatusBadRequest {
		t.Fatalf("없는 선택지는 400이어야 한다: %d", code)
	}
	if code, _ := decideOn(t, a, me, q, "떡국", ""); code != http.StatusOK {
		t.Fatalf("결론 정하기: %d", code)
	}
	if code, _ := decideOn(t, a, partner, q, "늦잠", ""); code != http.StatusConflict {
		t.Fatalf("화면에 보이던 결론이 그사이 바뀌었으면 409여야 한다: %d", code)
	}
	if _, d := call(t, a.HandleGetQuestion, partner, http.MethodGet, q.ID, ""); *d.Result != "떡국" {
		t.Fatalf("막힌 요청은 결론을 덮어쓰지 않아야 한다: %s", *d.Result)
	}

	_, half := call(t, a.HandleCreateQuestion, me, http.MethodPost, "", `{"title":"저녁","kind":"choice","mode":"together","options":["파스타","초밥"],"answer":"파스타"}`)
	if code, _ := decideOn(t, a, me, half, "파스타", ""); code != http.StatusConflict {
		t.Fatalf("둘 다 답하기 전에는 정할 수 없어야 한다: %d", code)
	}
	answerWith(t, a, partner, half, "파스타")
	if code, _ := decideOn(t, a, me, half, "초밥", ""); code != http.StatusConflict {
		t.Fatalf("둘이 같은 답을 골랐으면 따로 정할 수 없어야 한다: %d", code)
	}
}

// decideAtOnce는 두 사람이 결론이 없는 질문에서 동시에 결론을 고르게 하고 받은 상태를 준다.
func decideAtOnce(t *testing.T, a *Service, q questionDetail, users [2]core.User, labels [2]string) [2]int {
	t.Helper()
	var (
		codes [2]int
		ready sync.WaitGroup
		done  sync.WaitGroup
		start = make(chan struct{})
	)
	for i := range users {
		ready.Add(1)
		done.Go(func() {
			ready.Done()
			<-start
			codes[i], _ = decideOn(t, a, users[i], q, labels[i], "")
		})
	}
	ready.Wait()
	close(start)
	done.Wait()
	return codes
}

func TestDecideAtTheSameTime(t *testing.T) {
	a := newDBApp(t)
	me, partner := newTestCouple(t, a)
	users := [2]core.User{me, partner}
	decisionNotes := func() []string {
		notes := append(answerNotes(t, a, me), answerNotes(t, a, partner)...)
		return slices.DeleteFunc(notes, func(note string) bool { return !strings.HasSuffix(note, " 정했어요") })
	}
	for range 5 {
		q := splitQuestion(t, a, me, partner, "each")
		codes := decideAtOnce(t, a, q, users, [2]string{"해돋이", "떡국"})
		slices.Sort(codes[:])
		if codes != [2]int{http.StatusOK, http.StatusConflict} {
			t.Fatalf("동시에 다르게 고르면 먼저 온 것만 결론이 되고 다른 쪽은 알려 주어야 한다: %v", codes)
		}
		notes := decisionNotes()
		_, d := call(t, a.HandleGetQuestion, me, http.MethodGet, q.ID, "")
		if len(notes) != 1 || notes[0] != "테스트 · 1월 1일에 뭐 할까?: "+core.JosaRo(*d.Result)+" 정했어요" {
			t.Fatalf("알림은 남은 결론 하나만 가야 한다: %s %q", *d.Result, notes)
		}
		call(t, a.HandleArchiveQuestion, me, http.MethodPut, q.ID, `{"archived":true}`)
		clearInbox(t, a)
	}

	q := splitQuestion(t, a, me, partner, "each")
	if codes := decideAtOnce(t, a, q, users, [2]string{"떡국", "떡국"}); codes != [2]int{http.StatusOK, http.StatusOK} {
		t.Fatalf("동시에 같은 것을 고르면 둘 다 되어야 한다: %v", codes)
	}
	if notes := decisionNotes(); len(notes) != 1 {
		t.Fatalf("같은 결론은 한 번만 알려야 한다: %q", notes)
	}
}

func TestMatchingAnswersReplaceDecision(t *testing.T) {
	a := newDBApp(t)
	me, partner := newTestCouple(t, a)
	q := splitQuestion(t, a, me, partner, "together")
	if code, d := decideOn(t, a, me, q, "늦잠", ""); code != http.StatusOK || !d.CanChange {
		t.Fatalf("같이 정하기도 답이 갈리면 결론을 고를 수 있어야 한다: %d %+v", code, d.questionSummary)
	}
	a.Notifying.Wait() // 결론을 거둘 때 지울 소식이 먼저 남아 있어야 한다
	if d := answerWith(t, a, me, q, "늦잠"); d.Decision == nil || *d.Result != "늦잠" {
		t.Fatalf("답이 아직 갈려 있으면 결론이 남아야 한다: %+v", d.questionSummary)
	}
	d := answerWith(t, a, me, q, "떡국")
	if d.Decision != nil || !*d.Matched || *d.Result != "떡국" {
		t.Fatalf("답을 바꿔 둘이 같아지면 그 답으로 정해져야 한다: %+v", d.questionSummary)
	}
	if got := answerNotes(t, a, partner); slices.Contains(got, "테스트 · 1월 1일에 뭐 할까?: 늦잠으로 정했어요") {
		t.Fatalf("거둔 결론을 알린 소식은 남지 않아야 한다: %q", got)
	}
	if d := answerWith(t, a, me, q, "해돋이"); d.Decision != nil || d.Result != nil {
		t.Fatalf("다시 갈리면 앞의 결론이 되살아나지 않아야 한다: %+v", d.questionSummary)
	}
}
