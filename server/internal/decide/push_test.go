package decide

import (
	"context"
	"net/http"
	"slices"
	"testing"

	"thread-of-destiny/server/internal/core"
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

func TestWithRo(t *testing.T) {
	for word, want := range map[string]string{
		"홍대":        "홍대로",
		"대전":        "대전으로",
		"서울":        "서울로",
		"해돋이 보러 가기": "해돋이 보러 가기로",
		"집밥!":       "집밥!으로",
		"강릉 🌊":      "강릉 🌊으로",
		"24일":       "24일로",
		"10":        "10으로",
		"영화 8":      "영화 8로",
		"CGV":       "CGV로",
		"🍕":         "🍕로",
		"":          "로",
	} {
		if got := withRo(word); got != want {
			t.Errorf("withRo(%q) = %q, want %q", word, got, want)
		}
	}
}

func TestAnswerChangeNoteBody(t *testing.T) {
	strp := func(s string) *string { return &s }
	choice := questionDetail{Mode: "together", Options: []questionOption{{ID: "o1", Label: "홍대"}, {ID: "o2", Label: "대전"}}}
	if got := answerChangeNoteBody(choice, questionAnswer{OptionID: strp("o1")}, questionAnswer{OptionID: strp("o2")}); got != "답을 바꿨어요: 홍대에서 대전으로" {
		t.Errorf("고르기는 무엇에서 무엇으로 바꿨는지 적는다: %s", got)
	}
	text := questionDetail{Mode: "together"}
	if got := answerChangeNoteBody(text, questionAnswer{Body: strp("토요일에 보자")}, questionAnswer{Body: strp("일요일에\n보자")}); got != "답을 바꿨어요: 일요일에 보자" {
		t.Errorf("직접 쓴 답은 지금 글만 적는다: %s", got)
	}
}

// answerNotes는 u의 종 목록에 남은 상대의 답 소식이다. 먼저 받은 것이 앞에 온다.
func answerNotes(t *testing.T, a *Service, u core.User) []string {
	t.Helper()
	a.Notifying.Wait()
	var got []string
	if err := a.DB.QueryRow(context.Background(), `select coalesce(array_agg(title || ': ' || body order by created_at), '{}') from inbox_items where user_id = $1 and kind = $2`,
		u.ID, core.PushAnswer).Scan(&got); err != nil {
		t.Fatal(err)
	}
	return got
}

// flushAnswerEdit은 모아 둔 답 바꾸기를 기다리지 않고 바로 보낸다. 모아 둔 것이 없으면 false다.
func flushAnswerEdit(a *Service, u core.User, questionID string) bool {
	edits := a.edits.Take(batchKey(questionID, u.ID))
	if edits == nil {
		return false
	}
	a.sendAnswerEdit(edits)
	return true
}

func TestAnswerChangeIsNotifiedOnce(t *testing.T) {
	a := newDBApp(t)
	me, partner := newTestCouple(t, a)
	_, q := call(t, a.HandleCreateQuestion, me, http.MethodPost, "", `{"title":"어디서 만날까?","kind":"choice","mode":"together","options":["홍대","대전","서울"]}`)
	pick := func(u core.User, label string) questionDetail {
		t.Helper()
		code, d := call(t, a.HandleAnswerQuestion, u, http.MethodPut, q.ID, `{"optionId":"`+optionID(t, q, label)+`"}`)
		if code != http.StatusOK {
			t.Fatalf("%s 고르기: %d", label, code)
		}
		a.Notifying.Wait()
		return d
	}
	wantNotes := func(when string, want ...string) {
		t.Helper()
		if got := answerNotes(t, a, partner); !slices.Equal(got, want) {
			t.Fatalf("%s: 상대의 소식 = %q, want %q", when, got, want)
		}
	}
	const title = "테스트 · 어디서 만날까?: "

	pick(me, "대전")
	pick(me, "홍대")
	wantNotes("상대가 답하기 전에 바꾸면 남은 소식만 고친다", title+"홍대")
	if flushAnswerEdit(a, me, q.ID) {
		t.Fatal("상대가 답하기 전에 바꾼 것은 따로 알리지 않아야 한다")
	}

	pick(partner, "홍대")
	pick(me, "홍대")
	if flushAnswerEdit(a, me, q.ID) {
		t.Fatal("같은 답을 다시 누른 것은 알리지 않아야 한다")
	}

	pick(me, "대전")
	if d := pick(me, "서울"); d.Mine.ChangedAt == nil {
		t.Fatal("상대도 답한 뒤에 바꾸면 바꾼 때를 적어야 한다")
	}
	wantNotes("알리기 전에도 옛 답이 남지 않는다", title+"서울")
	if !flushAnswerEdit(a, me, q.ID) {
		t.Fatal("답이 달라졌으면 알려야 한다")
	}
	wantNotes("잇달아 바꾸면 마지막 것 하나만 알린다", title+"답을 바꿨어요: 홍대에서 서울로")
	if _, d := call(t, a.HandleGetQuestion, partner, http.MethodGet, q.ID, ""); d.Partner == nil || d.Partner.ChangedAt == nil || d.Mine.ChangedAt != nil {
		t.Fatalf("바꾼 사람의 답에만 바꾼 때가 있어야 한다: %+v", d)
	}

	pick(me, "대전")
	wantNotes("다시 바꾸면 앞의 바꿈 소식도 지금 답으로 고친다", title+"대전")
	pick(me, "서울")
	flushAnswerEdit(a, me, q.ID)
	wantNotes("바꿨다가 되돌리면 새로 알리지 않는다", title+"서울")

	setQuiet(t, a, me, true)
	pick(me, "홍대")
	setQuiet(t, a, me, false)
	flushAnswerEdit(a, me, q.ID)
	wantNotes("살금살금 모드로 바꾸면 모드를 꺼도 알리지 않고 남은 소식만 고친다", title+"홍대")
}

func TestAnswerChangeMarkIsDroppedWhenReverted(t *testing.T) {
	a := newDBApp(t)
	me, partner := newTestCouple(t, a)
	_, q := call(t, a.HandleCreateQuestion, me, http.MethodPost, "", `{"title":"크리스마스 계획","kind":"text","mode":"together"}`)
	write := func(u core.User, body string) {
		t.Helper()
		if code, _ := call(t, a.HandleAnswerQuestion, u, http.MethodPut, q.ID, `{"body":"`+body+`"}`); code != http.StatusOK {
			t.Fatalf("답 쓰기: %d", code)
		}
		a.Notifying.Wait()
	}
	changedAt := func() bool {
		t.Helper()
		_, d := call(t, a.HandleGetQuestion, partner, http.MethodGet, q.ID, "")
		return d.Partner.ChangedAt != nil
	}
	write(me, "24일 저녁에 보자")
	write(partner, "좋아")
	write(me, "25일 점심에 보자")
	if !changedAt() {
		t.Fatal("바꾼 때가 있어야 한다")
	}
	write(me, "24일 저녁에 보자")
	flushAnswerEdit(a, me, q.ID)
	if changedAt() {
		t.Fatal("바꿨다가 되돌리면 바꾼 표시를 떼어야 한다")
	}
	write(me, "25일 저녁에 보자")
	flushAnswerEdit(a, me, q.ID)
	if got := answerNotes(t, a, partner); len(got) != 1 || got[0] != "테스트 · 크리스마스 계획: 답을 바꿨어요: 25일 저녁에 보자" {
		t.Fatalf("직접 쓴 답을 바꾸면 바뀐 글을 알려야 한다: %q", got)
	}
}

func TestSecretAnswerChangeIsNotNotified(t *testing.T) {
	a := newDBApp(t)
	me, partner := newTestCouple(t, a)
	_, q := call(t, a.HandleCreateQuestion, me, http.MethodPost, "", `{"title":"겨울 코트 색","kind":"choice","mode":"each","options":["검정","베이지"]}`)
	for _, label := range []string{"검정", "베이지"} {
		if code, _ := call(t, a.HandleAnswerQuestion, me, http.MethodPut, q.ID, `{"optionId":"`+optionID(t, q, label)+`"}`); code != http.StatusOK {
			t.Fatalf("%s 고르기: %d", label, code)
		}
	}
	if flushAnswerEdit(a, me, q.ID) {
		t.Fatal("가려진 답을 바꾼 것은 알리지 않아야 한다")
	}
	if got := answerNotes(t, a, partner); len(got) != 1 || got[0] != "테스트 · 겨울 코트 색: 답했어요. 나도 답하면 서로의 답이 열려요" {
		t.Fatalf("가려진 답이 소식에 드러나면 안 된다: %q", got)
	}
}

func TestAddedOptionsAreNotifiedOnce(t *testing.T) {
	a := newDBApp(t)
	me, partner := newTestCouple(t, a)
	_, q := call(t, a.HandleCreateQuestion, me, http.MethodPost, "", `{"title":"어디서 만날까?","kind":"choice","mode":"together","options":["홍대","대전"]}`)
	add := func(u core.User, label string) {
		t.Helper()
		if code, _ := call(t, a.HandleAddOption, u, http.MethodPost, q.ID, `{"label":"`+label+`"}`); code != http.StatusOK {
			t.Fatalf("%s 더하기: %d", label, code)
		}
	}
	flush := func() bool {
		options := a.added.Take(batchKey(q.ID, me.ID))
		if options == nil {
			return false
		}
		a.sendAddedOptions(options)
		return true
	}

	add(me, "서울")
	if flush() {
		t.Fatal("상대가 아직 답하지 않았으면 답할 때 보게 되니 알리지 않아야 한다")
	}
	answerWith(t, a, partner, q, "홍대")
	add(me, "부산")
	add(me, "부산")
	if !flush() {
		t.Fatal("상대가 답한 뒤에 더한 선택지는 알려야 한다")
	}
	add(me, "강릉")
	add(me, "속초")
	flush()
	const title = "테스트 · 어디서 만날까?: "
	if got, want := answerNotes(t, a, partner), []string{title + "선택지를 더했어요: 부산", title + "선택지 2개를 더했어요: 강릉, 속초"}; !slices.Equal(got, want) {
		t.Fatalf("잇달아 더한 선택지는 하나로 알려야 한다: %q", got)
	}

	setQuiet(t, a, me, true)
	add(me, "제주")
	setQuiet(t, a, me, false)
	flush()
	if got := answerNotes(t, a, partner); len(got) != 2 {
		t.Fatalf("살금살금 모드로 더한 것은 모드를 꺼도 알리지 않아야 한다: %q", got)
	}
}
