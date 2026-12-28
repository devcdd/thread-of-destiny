package decide

import (
	"context"
	"encoding/json"
	"fmt"
	"net/http"
	"net/http/httptest"
	"net/url"
	"slices"
	"strings"
	"testing"

	"thread-of-destiny/server/internal/core"
	"thread-of-destiny/server/internal/httpx"
)

func listQuestions(t *testing.T, a *Service, u core.User) []questionSummary {
	t.Helper()
	list, _ := listPage(t, a, u, "")
	return list
}

// listPage는 query로 목록 한 쪽을 받아서 질문과 다음 쪽의 자리를 준다. 다음 쪽이 없으면 nil이다.
func listPage(t *testing.T, a *Service, u core.User, query string) ([]questionSummary, *int) {
	t.Helper()
	r := httptest.NewRequest(http.MethodGet, "/api/questions"+query, nil)
	r = r.WithContext(context.WithValue(r.Context(), core.CtxKey{}, u))
	rec := httptest.NewRecorder()
	httpx.Handler(a.HandleListQuestions).ServeHTTP(rec, r)
	var body struct {
		Questions  []questionSummary `json:"questions"`
		NextOffset *int              `json:"nextOffset"`
	}
	if err := json.Unmarshal(rec.Body.Bytes(), &body); err != nil {
		t.Fatal(err)
	}
	return body.Questions, body.NextOffset
}

func labelsOf(d questionDetail) []string {
	out := make([]string, len(d.Options))
	for i, o := range d.Options {
		out[i] = o.Label
	}
	return out
}

func optionID(t *testing.T, d questionDetail, label string) string {
	t.Helper()
	for _, o := range d.Options {
		if o.Label == label {
			return o.ID
		}
	}
	t.Fatalf("%s 선택지가 없다: %v", label, labelsOf(d))
	return ""
}

func TestQuestionEditByAuthor(t *testing.T) {
	a := newDBApp(t)
	me, partner := newTestCouple(t, a)

	code, q := call(t, a.HandleCreateQuestion, me, http.MethodPost, "", `{"title":"커플템","kind":"choice","mode":"each","options":["반지","목걸이","팔찌"]}`)
	if code != http.StatusCreated || !q.CanEdit {
		t.Fatalf("만든 사람은 고칠 수 있어야 한다: %d %+v", code, q)
	}
	if _, seen := call(t, a.HandleGetQuestion, partner, http.MethodGet, q.ID, ""); seen.CanEdit {
		t.Fatal("상대는 고칠 수 없어야 한다")
	}
	if code, _ := call(t, a.HandleUpdateQuestion, partner, http.MethodPut, q.ID, `{"title":"바꿈","options":[{"label":"a"},{"label":"b"}]}`); code != http.StatusForbidden {
		t.Fatalf("상대가 고치면 403이어야 한다: %d", code)
	}

	ring, necklace := optionID(t, q, "반지"), optionID(t, q, "목걸이")
	code, edited := call(t, a.HandleUpdateQuestion, me, http.MethodPut, q.ID,
		fmt.Sprintf(`{"title":" 커플템 뭐 맞출까 ","options":[{"id":%q,"label":"반지"},{"id":%q,"label":"시계"},{"label":"신발"},{"label":"신발"}]}`, ring, necklace))
	if code != http.StatusOK || edited.Title != "커플템 뭐 맞출까" || !slices.Equal(labelsOf(edited), []string{"반지", "시계", "신발"}) {
		t.Fatalf("제목과 선택지를 고쳐야 한다: %d %q %v", code, edited.Title, labelsOf(edited))
	}
	if optionID(t, edited, "시계") != necklace {
		t.Fatal("글자만 고친 선택지는 id를 그대로 둬야 한다")
	}

	code, swapped := call(t, a.HandleUpdateQuestion, me, http.MethodPut, q.ID,
		fmt.Sprintf(`{"title":"커플템","options":[{"id":%q,"label":"시계"},{"id":%q,"label":"반지"}]}`, ring, necklace))
	if code != http.StatusOK || optionID(t, swapped, "시계") != ring || optionID(t, swapped, "반지") != necklace {
		t.Fatalf("두 선택지의 글자를 맞바꿀 수 있어야 한다: %d %v", code, labelsOf(swapped))
	}
	if code, _ := call(t, a.HandleUpdateQuestion, me, http.MethodPut, q.ID, fmt.Sprintf(`{"title":"커플템","options":[{"id":%q,"label":"시계"}]}`, ring)); code != http.StatusBadRequest {
		t.Fatalf("선택지를 하나만 남기면 400이어야 한다: %d", code)
	}

	if code, mine := call(t, a.HandleAnswerQuestion, me, http.MethodPut, q.ID, fmt.Sprintf(`{"optionId":%q}`, ring)); code != http.StatusOK || !mine.CanEdit {
		t.Fatalf("만든 사람이 먼저 답해도 고칠 수 있어야 한다: %d %+v", code, mine)
	}
	if code, _ := call(t, a.HandleAnswerQuestion, partner, http.MethodPut, q.ID, fmt.Sprintf(`{"optionId":%q}`, necklace)); code != http.StatusOK {
		t.Fatalf("상대가 답하지 못했다: %d", code)
	}
	if code, _ := call(t, a.HandleUpdateQuestion, me, http.MethodPut, q.ID, `{"title":"바꿈","options":[{"label":"a"},{"label":"b"}]}`); code != http.StatusConflict {
		t.Fatalf("상대가 답한 뒤에는 고칠 수 없어야 한다: %d", code)
	}
	if code, _ := call(t, a.HandleDeleteQuestion, me, http.MethodDelete, q.ID, ""); code != http.StatusConflict {
		t.Fatalf("상대가 답한 뒤에는 지울 수 없어야 한다: %d", code)
	}
}

func TestEditTitleAfterPartnerAnswered(t *testing.T) {
	a := newDBApp(t)
	me, partner := newTestCouple(t, a)
	_, q := call(t, a.HandleCreateQuestion, me, http.MethodPost, "", `{"title":"크리스마스에 뭐 멋을까?","kind":"choice","mode":"each","options":["고기","초밥"]}`)
	retitle := func(u core.User, title string) (int, questionDetail) {
		t.Helper()
		return call(t, a.HandleUpdateQuestion, u, http.MethodPut, q.ID, fmt.Sprintf(`{"title":%q}`, title))
	}
	if code, d := retitle(me, "크리스마스에 뭐 머글까?"); code != http.StatusOK || d.EditedAt != nil || len(d.Options) != 2 {
		t.Fatalf("상대가 답하기 전에 고친 것은 수정한 때를 남기지 않아야 한다: %d %+v", code, d)
	}
	answerWith(t, a, partner, q, "고기")
	clearInbox(t, a)

	if code, d := retitle(me, " 크리스마스에 뭐 머글까? "); code != http.StatusOK || d.EditedAt != nil {
		t.Fatalf("글이 그대로면 수정한 때를 남기지 않아야 한다: %d %+v", code, d.EditedAt)
	}
	code, d := retitle(me, "크리스마스에 뭐 먹을까?")
	if code != http.StatusOK || d.Title != "크리스마스에 뭐 먹을까?" || d.EditedAt == nil || len(d.Options) != 2 || !d.PartnerAnswered {
		t.Fatalf("상대가 답한 뒤에도 질문 글은 고칠 수 있어야 한다: %d %+v", code, d)
	}
	if _, seen := call(t, a.HandleGetQuestion, partner, http.MethodGet, q.ID, ""); seen.EditedAt == nil || seen.CanEditTitle {
		t.Fatalf("상대에게도 수정한 것이 보이고, 상대는 고칠 수 없어야 한다: %+v", seen)
	}
	if code, _ := retitle(partner, "바꿈"); code != http.StatusForbidden {
		t.Fatalf("상대가 고치면 403이어야 한다: %d", code)
	}
	if n := inboxCount(t, a, partner); n != 0 {
		t.Fatalf("질문 글을 고친 것은 알리지 않아야 한다: %d", n)
	}
}

func TestQuestionDeleteByAuthor(t *testing.T) {
	a := newDBApp(t)
	me, partner := newTestCouple(t, a)

	_, q := call(t, a.HandleCreateQuestion, me, http.MethodPost, "", `{"title":"주말에 뭐 할까","kind":"text","mode":"together"}`)
	if code, _ := call(t, a.HandleDeleteQuestion, partner, http.MethodDelete, q.ID, ""); code != http.StatusForbidden {
		t.Fatalf("상대는 지울 수 없어야 한다: %d", code)
	}
	if code, _ := call(t, a.HandleDeleteQuestion, me, http.MethodDelete, q.ID, ""); code != http.StatusNoContent {
		t.Fatalf("만든 사람은 상대가 답하기 전에 지울 수 있어야 한다: %d", code)
	}
	if code, _ := call(t, a.HandleGetQuestion, partner, http.MethodGet, q.ID, ""); code != http.StatusNotFound {
		t.Fatalf("지운 질문을 열면 404여야 한다: %d", code)
	}
	if list := listQuestions(t, a, partner); len(list) != 0 {
		t.Fatalf("지운 질문은 목록에서 빠져야 한다: %+v", list)
	}
	if n, err := a.WaitingQuestions(context.Background(), partner); err != nil || n != 0 {
		t.Fatalf("지운 질문은 기다리는 질문 수에서 빠져야 한다: %d %v", n, err)
	}
}

func TestCreateQuestionWithMyAnswer(t *testing.T) {
	a := newDBApp(t)
	me, partner := newTestCouple(t, a)
	ctx := context.Background()

	code, q := call(t, a.HandleCreateQuestion, me, http.MethodPost, "", `{"title":"저녁 뭐 먹지","kind":"choice","mode":"each","options":["파스타","김치찌개","초밥"],"answer":" 초밥 "}`)
	if code != http.StatusCreated || !slices.Equal(labelsOf(q), []string{"파스타", "김치찌개", "초밥"}) {
		t.Fatalf("선택지는 보낸 차례대로 와야 한다: %d %v", code, labelsOf(q))
	}
	if !q.MineAnswered || q.Mine == nil || q.Mine.OptionID == nil || *q.Mine.OptionID != optionID(t, q, "초밥") {
		t.Fatalf("만들면서 고른 답을 내 답으로 적어야 한다: %+v", q.Mine)
	}
	if n, err := a.WaitingQuestions(ctx, me); err != nil || n != 0 {
		t.Fatalf("내 답을 같이 고른 질문은 내가 기다리는 질문이 아니다: %d %v", n, err)
	}
	if n, err := a.WaitingQuestions(ctx, partner); err != nil || n != 1 {
		t.Fatalf("상대는 답을 기다려야 한다: %d %v", n, err)
	}
	if _, seen := call(t, a.HandleGetQuestion, partner, http.MethodGet, q.ID, ""); !seen.PartnerAnswered || seen.Partner != nil {
		t.Fatalf("각자 답하기는 만든 사람의 답을 상대에게 숨겨야 한다: %+v", seen)
	}

	if code, _ := call(t, a.HandleCreateQuestion, me, http.MethodPost, "", `{"title":"저녁 뭐 먹지","kind":"choice","mode":"each","options":["파스타","초밥"],"answer":"라멘"}`); code != http.StatusBadRequest {
		t.Fatalf("선택지에 없는 답은 400이어야 한다: %d", code)
	}
	if code, text := call(t, a.HandleCreateQuestion, me, http.MethodPost, "", `{"title":"여행 어디 갈까","kind":"text","mode":"each"}`); code != http.StatusCreated || text.MineAnswered {
		t.Fatalf("직접 쓰기 질문은 답 없이 만든다: %d %+v", code, text)
	}
}

func TestMatchedAnswers(t *testing.T) {
	a := newDBApp(t)
	me, partner := newTestCouple(t, a)

	_, q := call(t, a.HandleCreateQuestion, me, http.MethodPost, "", `{"title":"커플템","kind":"choice","mode":"each","options":["반지","목걸이"],"answer":"반지"}`)
	if q.Matched != nil {
		t.Fatal("한 사람만 답했으면 같은지 알리지 않아야 한다")
	}

	code, both := call(t, a.HandleAnswerQuestion, partner, http.MethodPut, q.ID, fmt.Sprintf(`{"optionId":%q}`, optionID(t, q, "반지")))
	if code != http.StatusOK || both.Matched == nil || !*both.Matched {
		t.Fatalf("같은 걸 골랐으면 matched가 true여야 한다: %d %+v", code, both.Matched)
	}

	_, split := call(t, a.HandleCreateQuestion, me, http.MethodPost, "", `{"title":"저녁","kind":"choice","mode":"together","options":["파스타","초밥"],"answer":"파스타"}`)
	call(t, a.HandleAnswerQuestion, partner, http.MethodPut, split.ID, fmt.Sprintf(`{"optionId":%q}`, optionID(t, split, "초밥")))
	for _, s := range listQuestions(t, a, me) {
		if s.ID == split.ID && (s.Matched == nil || *s.Matched) {
			t.Fatalf("다른 걸 골랐으면 목록에서 matched가 false여야 한다: %+v", s.Matched)
		}
	}

	_, text := call(t, a.HandleCreateQuestion, me, http.MethodPost, "", `{"title":"여행","kind":"text","mode":"together"}`)
	call(t, a.HandleAnswerQuestion, me, http.MethodPut, text.ID, `{"body":"제주"}`)
	if _, answered := call(t, a.HandleAnswerQuestion, partner, http.MethodPut, text.ID, `{"body":"제주"}`); answered.Matched != nil {
		t.Fatal("직접 쓰기 질문은 같은지 알리지 않아야 한다")
	}
}

func inboxCount(t *testing.T, a *Service, u core.User) int {
	t.Helper()
	a.Notifying.Wait()
	var n int
	if err := a.DB.QueryRow(context.Background(), `select count(*) from inbox_items where user_id = $1`, u.ID).Scan(&n); err != nil {
		t.Fatal(err)
	}
	return n
}

func TestQuestionPokesShareOneInboxRow(t *testing.T) {
	a := newDBApp(t)
	me, partner := newTestCouple(t, a)
	ctx := context.Background()
	_, dinner := call(t, a.HandleCreateQuestion, me, http.MethodPost, "", `{"title":"저녁","kind":"choice","mode":"together","options":["파스타","초밥"],"authorAnswers":false}`)
	_, trip := call(t, a.HandleCreateQuestion, me, http.MethodPost, "", `{"title":"여행","kind":"choice","mode":"together","options":["제주","부산"],"authorAnswers":false}`)
	// 새 질문 소식이 찌르기보다 늦게 남으면 찌르기가 맨 위 줄이 아니게 된다.
	a.Notifying.Wait()
	poke := func(id string) {
		t.Helper()
		// 한 시간에 한 번 제한에 걸리지 않게 지난 찌르기를 당긴다.
		if _, err := a.DB.Exec(ctx, `update question_pokes set created_at = created_at - interval '2 hours'`); err != nil {
			t.Fatal(err)
		}
		if code, _ := call(t, a.HandlePoke, me, http.MethodPost, id, ""); code != http.StatusOK {
			t.Fatalf("poke: %d", code)
		}
		a.Notifying.Wait()
	}
	for _, id := range []string{dinner.ID, dinner.ID, trip.ID} {
		poke(id)
	}
	var bodies []string
	if err := a.DB.QueryRow(ctx, `select array_agg(body order by created_at) from inbox_items where user_id = $1 and kind = $2`, partner.ID, core.PushPoke).Scan(&bodies); err != nil {
		t.Fatal(err)
	}
	if want := []string{"2번 찔렀어요. 답을 기다리고 있어요: 저녁", "콕 찔렀어요. 답을 기다리고 있어요: 여행"}; !slices.Equal(bodies, want) {
		t.Fatalf("bodies = %q, want %q", bodies, want)
	}
}

func waitingOf(t *testing.T, a *Service, u core.User) int {
	t.Helper()
	n, err := a.WaitingQuestions(context.Background(), u)
	if err != nil {
		t.Fatal(err)
	}
	return n
}

func TestPokeNeedsMyAnswer(t *testing.T) {
	a := newDBApp(t)
	me, partner := newTestCouple(t, a)
	_, q := call(t, a.HandleCreateQuestion, me, http.MethodPost, "", `{"title":"저녁","kind":"choice","mode":"together","options":["파스타","초밥"]}`)
	clearInbox(t, a)
	if code, _ := call(t, a.HandlePoke, partner, http.MethodPost, q.ID, ""); code != http.StatusConflict {
		t.Fatalf("답하지 않은 사람은 물어본 사람을 찌를 수 없어야 한다: %d", code)
	}
	if n := inboxCount(t, a, me); n != 0 {
		t.Fatalf("막힌 찌르기는 알리지 않아야 한다: %d", n)
	}
	answerWith(t, a, partner, q, "초밥")
	if code, d := call(t, a.HandlePoke, partner, http.MethodPost, q.ID, ""); code != http.StatusOK || d.MyPokeAt == nil {
		t.Fatalf("답한 뒤에는 찌를 수 있어야 한다: %d", code)
	}
}

func TestAnswerLaterStopsPokes(t *testing.T) {
	a := newDBApp(t)
	me, partner := newTestCouple(t, a)
	_, q := call(t, a.HandleCreateQuestion, me, http.MethodPost, "", `{"title":"크리스마스 계획","kind":"text","mode":"each"}`)
	call(t, a.HandleAnswerQuestion, me, http.MethodPut, q.ID, `{"body":"집에서 영화"}`)
	later := func(u core.User) (int, questionDetail) {
		return call(t, a.HandleAnswerLater, u, http.MethodPost, q.ID, "")
	}
	if code, _ := later(partner); code != http.StatusConflict {
		t.Fatalf("찔리지 않은 질문에는 남길 수 없어야 한다: %d", code)
	}
	call(t, a.HandlePoke, me, http.MethodPost, q.ID, "")
	clearInbox(t, a)

	code, d := later(partner)
	if code != http.StatusOK || d.PokedAt == nil || d.LaterAt == nil || !d.AwaitsMe {
		t.Fatalf("이따 답한다고 남겨도 내가 답할 질문으로 남아야 한다: %d %+v", code, d.questionSummary)
	}
	later(partner)
	if got := answerNotes(t, a, me); !slices.Equal(got, []string{"테스트: 이따 답한다고 했어요: 크리스마스 계획"}) {
		t.Fatalf("찌른 사람에게 한 번만 알려야 한다: %q", got)
	}
	if _, err := a.DB.Exec(context.Background(), `update question_pokes set created_at = now() - interval '1 day'`); err != nil {
		t.Fatal(err)
	}
	if s := listQuestions(t, a, me)[0]; s.PartnerLaterAt == nil || s.LaterAt != nil {
		t.Fatalf("찌른 사람 목록에도 이따 답한다고 보여야 한다: %+v", s)
	}
	if code, _ := call(t, a.HandlePoke, me, http.MethodPost, q.ID, ""); code != http.StatusConflict {
		t.Fatalf("이따 답한다고 했으면 한 시간이 지나도 찌를 수 없어야 한다: %d", code)
	}

	_, d = call(t, a.HandleAnswerQuestion, partner, http.MethodPut, q.ID, `{"body":"나도 영화"}`)
	if d.PokedAt != nil || d.LaterAt != nil {
		t.Fatalf("답하면 찔린 표시와 이따 답한다는 말이 같이 지워져야 한다: %+v", d.questionSummary)
	}
	if _, d := call(t, a.HandleGetQuestion, me, http.MethodGet, q.ID, ""); d.PartnerLaterAt != nil || d.MyPokeAt != nil {
		t.Fatalf("상대가 답했으면 이따 답한다는 말이 남지 않아야 한다: %+v", d.questionSummary)
	}
	if code, _ := later(partner); code != http.StatusConflict {
		t.Fatalf("이미 답한 질문에는 남길 수 없어야 한다: %d", code)
	}
}

func TestAnswerLaterInQuietMode(t *testing.T) {
	a := newDBApp(t)
	me, partner := newTestCouple(t, a)
	_, q := call(t, a.HandleCreateQuestion, me, http.MethodPost, "", `{"title":"저녁","kind":"choice","mode":"together","options":["파스타","초밥"],"authorAnswers":false}`)
	call(t, a.HandlePoke, me, http.MethodPost, q.ID, "")
	clearInbox(t, a)
	setQuiet(t, a, partner, true)
	if code, _ := call(t, a.HandleAnswerLater, partner, http.MethodPost, q.ID, ""); code != http.StatusOK {
		t.Fatalf("살금살금 모드에서도 남길 수 있어야 한다: %d", code)
	}
	if got := answerNotes(t, a, me); len(got) != 0 {
		t.Fatalf("살금살금 모드에서는 알리지 않아야 한다: %q", got)
	}
	if _, d := call(t, a.HandleGetQuestion, me, http.MethodGet, q.ID, ""); d.PartnerLaterAt == nil {
		t.Fatal("알리지 않아도 질문 화면에는 보여야 한다")
	}
}

func TestMyOwnQuestionWaitsForPartnerFirst(t *testing.T) {
	a := newDBApp(t)
	me, partner := newTestCouple(t, a)
	for _, mode := range []string{"together", "each"} {
		_, q := call(t, a.HandleCreateQuestion, me, http.MethodPost, "", fmt.Sprintf(`{"title":"저녁","kind":"choice","mode":%q,"options":["파스타","초밥"]}`, mode))
		if q.AwaitsMe || !q.AwaitsPartner || waitingOf(t, a, me) != 0 || waitingOf(t, a, partner) != 1 {
			t.Fatalf("%s: 막 만든 질문은 상대 배지에만 세야 한다: %+v", mode, q.questionSummary)
		}
		answerWith(t, a, partner, q, "초밥")
		if _, d := call(t, a.HandleGetQuestion, me, http.MethodGet, q.ID, ""); !d.AwaitsMe || waitingOf(t, a, me) != 1 || waitingOf(t, a, partner) != 0 {
			t.Fatalf("%s: 상대가 답하면 내가 답할 차례가 되어야 한다: %+v", mode, d.questionSummary)
		}
		if d := answerWith(t, a, me, q, "초밥"); d.AwaitsMe || waitingOf(t, a, me) != 0 {
			t.Fatalf("%s: 내가 답하면 배지에서 빠져야 한다: %+v", mode, d.questionSummary)
		}
	}
}

func TestAskOnlyQuestion(t *testing.T) {
	a := newDBApp(t)
	me, partner := newTestCouple(t, a)
	_, q := call(t, a.HandleCreateQuestion, me, http.MethodPost, "", `{"title":"오늘 뭐 먹고 싶어?","kind":"choice","mode":"each","options":["파스타","초밥"],"authorAnswers":false}`)
	if q.AuthorAnswers || q.Mode != "together" || q.AwaitsMe || !q.AwaitsPartner {
		t.Fatalf("묻기만 한 질문은 가릴 답이 없어서 같이 정하기로 둬야 한다: %+v", q.questionSummary)
	}
	if code, _ := call(t, a.HandlePoke, me, http.MethodPost, q.ID, ""); code != http.StatusOK {
		t.Fatalf("묻기만 한 사람은 답하지 않아도 찌를 수 있어야 한다: %d", code)
	}
	if code, _ := call(t, a.HandlePoke, partner, http.MethodPost, q.ID, ""); code != http.StatusConflict {
		t.Fatalf("묻기만 한 사람은 찌를 수 없어야 한다: %d", code)
	}

	d := answerWith(t, a, partner, q, "초밥")
	if d.AwaitsPartner || d.Result == nil || *d.Result != "초밥" || d.Matched != nil {
		t.Fatalf("상대가 고르면 그것으로 정해져야 한다: %+v", d.questionSummary)
	}
	if waitingOf(t, a, me) != 0 || waitingOf(t, a, partner) != 0 {
		t.Fatal("상대가 답한 뒤에도 만든 사람의 답을 기다리지 않아야 한다")
	}
	if code, _ := call(t, a.HandlePoke, partner, http.MethodPost, q.ID, ""); code != http.StatusConflict {
		t.Fatalf("답한 뒤에도 묻기만 한 사람은 찌를 수 없어야 한다: %d", code)
	}
	clearInbox(t, a)
	answerWith(t, a, partner, q, "파스타")
	if !flushAnswerEdit(a, partner, q.ID) {
		t.Fatal("묻기만 한 사람은 옛 답을 알고 있어서 답이 바뀌면 알려야 한다")
	}
	if got := answerNotes(t, a, me); len(got) != 1 || !strings.HasSuffix(got[0], "답을 바꿨어요: 초밥에서 파스타로") {
		t.Fatalf("바뀐 답 소식 = %q", got)
	}
	answerWith(t, a, partner, q, "초밥")
	if d := answerWith(t, a, me, q, "파스타"); d.Matched == nil || *d.Matched || d.Result != nil {
		t.Fatalf("묻기만 한 사람도 마음이 바뀌면 답할 수 있고, 갈리면 결론을 골라야 한다: %+v", d.questionSummary)
	}

	_, picked := call(t, a.HandleCreateQuestion, me, http.MethodPost, "", `{"title":"저녁","kind":"choice","mode":"each","options":["파스타","초밥"],"answer":"초밥","authorAnswers":false}`)
	if !picked.AuthorAnswers || picked.Mode != "each" {
		t.Fatalf("내 답을 골라 보냈으면 같이 답하는 질문이어야 한다: %+v", picked.questionSummary)
	}
}

// 대화로 답해 둔 질문이 채팅과 합친 뒤에 다시 답할 질문으로 돌아오면 안 된다.
func TestOnlyOldChatCountsAsAnswer(t *testing.T) {
	a := newDBApp(t)
	me, partner := newTestCouple(t, a)
	_, q := call(t, a.HandleCreateQuestion, me, http.MethodPost, "", `{"title":"크리스마스 계획 짜자","kind":"text","mode":"together"}`)
	call(t, a.HandleAnswerQuestion, partner, http.MethodPut, q.ID, `{"body":"24일 저녁 어때"}`)
	talk(t, a, me, q.ID, 1, "좋아! 24일은 6시에 보자")
	if _, d := call(t, a.HandleGetQuestion, me, http.MethodGet, q.ID, ""); d.MineAnswered || !d.AwaitsMe || waitingOf(t, a, me) != 1 {
		t.Fatalf("채팅에서 이야기한 것은 답이 아니다: %+v", d.questionSummary)
	}
	oldMessage(t, a, me, q.ID, "예전에 남긴 답")
	if _, d := call(t, a.HandleGetQuestion, me, http.MethodGet, q.ID, ""); !d.MineAnswered || d.Mine != nil || waitingOf(t, a, me) != 0 || len(d.Messages) != 1 || d.MessageCount != 2 {
		t.Fatalf("예전 대화는 그대로 답으로 보고 따로 준다: %+v", d)
	}
}

func TestTalkInChatBelongsToQuestion(t *testing.T) {
	a := newDBApp(t)
	me, partner := newTestCouple(t, a)
	_, q := call(t, a.HandleCreateQuestion, me, http.MethodPost, "", `{"title":"저녁","kind":"choice","mode":"each","options":["파스타","초밥"]}`)
	answerWith(t, a, me, q, "초밥")
	answerWith(t, a, partner, q, "초밥")
	said := talk(t, a, partner, q.ID, 1, "어디 초밥?")
	_, d := call(t, a.HandleGetQuestion, me, http.MethodGet, q.ID, "")
	if len(d.Chats) != 1 || d.Chats[0].ID != said || d.Chats[0].Body != "어디 초밥?" || d.MessageCount != 1 {
		t.Fatalf("질문을 붙여 보낸 메시지만 모아 준다: %+v", d.Chats)
	}
	if n, err := a.Chat.Unread(context.Background(), me); err != nil || n != 1 || waitingOf(t, a, me) != 0 {
		t.Fatalf("새 메시지는 채팅에서만 센다: %d %v", n, err)
	}
	call(t, a.Chat.HandleDeleteMessage, partner, http.MethodDelete, said, "")
	if _, d := call(t, a.HandleGetQuestion, me, http.MethodGet, q.ID, ""); len(d.Chats) != 0 || d.MessageCount != 0 {
		t.Fatalf("채팅에서 지운 메시지는 질문에서도 빠진다: %+v", d.Chats)
	}

	stranger, _ := newTestCouple(t, a)
	talk(t, a, stranger, q.ID, 2, "남의 질문")
	if _, d := call(t, a.HandleGetQuestion, me, http.MethodGet, q.ID, ""); len(d.Chats) != 0 {
		t.Fatalf("남의 질문에는 붙지 않는다: %+v", d.Chats)
	}
}

func TestNewMessageReopensArchivedQuestion(t *testing.T) {
	a := newDBApp(t)
	me, partner := newTestCouple(t, a)
	_, q := call(t, a.HandleCreateQuestion, me, http.MethodPost, "", `{"title":"12월 여행","kind":"choice","mode":"together","options":["강릉","부산"]}`)
	answerWith(t, a, me, q, "강릉")
	answerWith(t, a, partner, q, "강릉")
	call(t, a.HandleArchiveQuestion, me, http.MethodPut, q.ID, `{"archived":true}`)
	if len(listQuestions(t, a, partner)) != 0 {
		t.Fatal("한 사람이 보관하면 상대 목록에서도 빠져야 한다")
	}
	talk(t, a, me, q.ID, 1, "숙소 예약했어")
	if list := listQuestions(t, a, partner); len(list) != 1 || list[0].ArchivedAt != nil {
		t.Fatalf("보관한 질문을 붙여 이야기하면 진행 중으로 돌아와야 한다: %+v", list)
	}
}

func TestListSections(t *testing.T) {
	a := newDBApp(t)
	me, partner := newTestCouple(t, a)
	create := func(u core.User, title string) questionDetail {
		t.Helper()
		_, q := call(t, a.HandleCreateQuestion, u, http.MethodPost, "", fmt.Sprintf(`{"title":%q,"kind":"choice","mode":"together","options":["가","나"]}`, title))
		return q
	}
	pin := func(q questionDetail) { call(t, a.HandlePinQuestion, me, http.MethodPut, q.ID, `{"pinned":true}`) }
	want := func(when string, u core.User, titles ...string) {
		t.Helper()
		var got []string
		needsMe := 0
		for _, s := range listQuestions(t, a, u) {
			got = append(got, s.Section+" "+s.Title)
			if s.Section == "me" {
				needsMe++
			}
		}
		if !slices.Equal(got, titles) {
			t.Fatalf("%s: %q, want %q", when, got, titles)
		}
		if n := waitingOf(t, a, u); n != needsMe {
			t.Fatalf("%s: 답할 묶음은 배지와 수가 같아야 한다: %d, want %d", when, needsMe, n)
		}
	}

	toAnswer := create(partner, "답할 것")
	mine := create(me, "내가 물은 것")
	done := create(me, "둘 다 답한 것")
	answerWith(t, a, me, done, "가")
	answerWith(t, a, partner, done, "가")
	pinned := create(me, "고정한 것")
	pin(pinned)
	want("묶음 차례", me, "pinned 고정한 것", "me 답할 것", "partner 내가 물은 것", "done 둘 다 답한 것")
	want("상대에게는 반대로 묶인다", partner, "me 고정한 것", "me 내가 물은 것", "partner 답할 것", "done 둘 다 답한 것")

	talk(t, a, partner, done.ID, 1, "예약했어")
	answerWith(t, a, partner, mine, "가")
	answerWith(t, a, me, toAnswer, "가")
	answerWith(t, a, partner, toAnswer, "나")
	want("상대가 답한 내 질문은 답할 묶음이고, 이야기만 온 질문은 아니다", me, "pinned 고정한 것", "me 내가 물은 것", "done 둘 다 답한 것", "done 답할 것")

	call(t, a.HandleArchiveQuestion, me, http.MethodPut, toAnswer.ID, `{"archived":true}`)
	if list, _ := listPage(t, a, me, "?archived=true"); len(list) != 1 || list[0].Section != "archived" {
		t.Fatalf("보관함은 묶지 않는다: %+v", list)
	}
}

func TestListQuestionsPages(t *testing.T) {
	a := newDBApp(t)
	me, partner := newTestCouple(t, a)
	if _, err := a.DB.Exec(context.Background(), `with q as (
			insert into questions (couple_id, author_id, title, kind, mode, created_at)
			select $1, $2, '질문 ' || i, 'text', 'each', now() - make_interval(mins => i) from generate_series(1, $4::int) i returning id, title)
		insert into question_answers (question_id, user_id, body) select q.id, u.id, '답' from q, users u
		where u.couple_id = $1 and (u.id <> $3 or q.title <> all ('{질문 1,질문 205}'))`, me.CoupleID, partner.ID, me.ID, questionsPage+5); err != nil {
		t.Fatal(err)
	}
	first, next := listPage(t, a, me, "")
	if len(first) != questionsPage || next == nil || *next != questionsPage {
		t.Fatalf("첫 쪽은 %d개이고 다음 쪽이 있어야 한다: %d %v", questionsPage, len(first), next)
	}
	if first[0].Title != "질문 1" || first[1].Title != "질문 205" || first[1].Section != "me" || first[2].Section != "done" {
		t.Fatalf("오래된 질문도 답할 것이면 첫 쪽 위에 와야 한다: %q %q %q", first[0].Title, first[1].Title, first[2].Section)
	}
	rest, last := listPage(t, a, me, fmt.Sprintf("?offset=%d", *next))
	if len(rest) != 5 || last != nil {
		t.Fatalf("마지막 쪽은 남은 다섯 개여야 한다: %d %v", len(rest), last)
	}
	seen := map[string]bool{}
	for _, s := range append(first, rest...) {
		seen[s.ID] = true
	}
	if len(seen) != questionsPage+5 {
		t.Fatalf("두 쪽에 겹치거나 빠진 질문이 없어야 한다: %d", len(seen))
	}
}

func TestChangeQuestionForm(t *testing.T) {
	a := newDBApp(t)
	me, partner := newTestCouple(t, a)
	edit := func(id, body string) (int, questionDetail) {
		t.Helper()
		return call(t, a.HandleUpdateQuestion, me, http.MethodPut, id, body)
	}
	_, q := call(t, a.HandleCreateQuestion, me, http.MethodPost, "", `{"title":"커플템","kind":"choice","mode":"together","options":["반지","팔찌"]}`)
	clearInbox(t, a)
	answerWith(t, a, me, q, "반지")
	ring, bracelet := optionID(t, q, "반지"), optionID(t, q, "팔찌")
	options := fmt.Sprintf(`"options":[{"id":%q,"label":"반지"},{"id":%q,"label":"팔찌"}]`, ring, bracelet)

	code, each := edit(q.ID, `{"title":"커플템","kind":"choice","mode":"each","authorAnswers":true,`+options+`}`)
	if code != http.StatusOK || each.Mode != "each" || each.Mine == nil || *each.Mine.OptionID != ring {
		t.Fatalf("답을 가리는 종류로 바꿔도 내 답은 남아야 한다: %d %+v", code, each)
	}
	if got := answerNotes(t, a, partner); len(got) != 1 || strings.Contains(got[0], "반지") {
		t.Fatalf("가린 답이 상대의 소식에 남지 않아야 한다: %q", got)
	}
	if _, seen := call(t, a.HandleGetQuestion, partner, http.MethodGet, q.ID, ""); seen.Partner != nil || !seen.PartnerAnswered {
		t.Fatalf("상대에게는 답했다는 것만 보여야 한다: %+v", seen)
	}

	code, text := edit(q.ID, `{"title":"커플템 이야기","kind":"text","mode":"each"}`)
	if code != http.StatusOK || text.Kind != "text" || len(text.Options) != 0 || text.Mine != nil || text.Title != "커플템 이야기" {
		t.Fatalf("글로 답하는 종류로 바꾸면 선택지와 고른 답이 지워져야 한다: %d %+v", code, text)
	}
	if got := answerNotes(t, a, partner); len(got) != 0 {
		t.Fatalf("지워진 답의 소식도 빠져야 한다: %q", got)
	}
	if code, _ := edit(q.ID, `{"title":"커플템","kind":"choice","mode":"together","options":[{"label":"반지"}]}`); code != http.StatusBadRequest {
		t.Fatalf("고르는 종류로 바꾸려면 선택지가 두 개 있어야 한다: %d", code)
	}
	code, asked := edit(q.ID, `{"title":"커플템","kind":"choice","mode":"together","authorAnswers":false,"options":[{"label":"반지"},{"label":"목걸이"}]}`)
	if code != http.StatusOK || asked.AuthorAnswers || !slices.Equal(labelsOf(asked), []string{"반지", "목걸이"}) {
		t.Fatalf("묻기만 하는 고르기 질문으로 바꿀 수 있어야 한다: %d %+v", code, asked)
	}
	if code, kept := edit(q.ID, `{"title":"커플템","options":[{"label":"시계"},{"label":"신발"}]}`); code != http.StatusOK || kept.AuthorAnswers || !slices.Equal(labelsOf(kept), []string{"시계", "신발"}) {
		t.Fatalf("종류를 보내지 않으면 그대로 두고, 선택지는 모두 새것으로 바꿀 수 있어야 한다: %d %+v", code, kept)
	}
	if code, _ := edit(q.ID, `{"title":"커플템","kind":"poll","mode":"each"}`); code != http.StatusBadRequest {
		t.Fatalf("모르는 종류는 400이어야 한다: %d", code)
	}

	talk(t, a, partner, q.ID, 1, "둘 다 좋은데")
	if code, _ := edit(q.ID, `{"title":"커플템","kind":"text","mode":"together"}`); code != http.StatusOK {
		t.Fatalf("채팅에서 이야기한 질문은 종류를 바꿀 수 있어야 한다: %d", code)
	}
	oldMessage(t, a, partner, q.ID, "예전 대화")
	if code, _ := edit(q.ID, `{"title":"커플템","kind":"text","mode":"each"}`); code != http.StatusConflict {
		t.Fatalf("예전 대화가 있으면 종류를 바꿀 수 없어야 한다: %d", code)
	}
	if code, d := edit(q.ID, `{"title":"커플템 고르자"}`); code != http.StatusOK || d.Title != "커플템 고르자" {
		t.Fatalf("예전 대화가 있어도 질문 글은 고칠 수 있어야 한다: %d", code)
	}
}

func TestSearchQuestions(t *testing.T) {
	a := newDBApp(t)
	me, partner := newTestCouple(t, a)
	search := func(u core.User, q string, archived bool) ([]string, int) {
		t.Helper()
		r := httptest.NewRequest(http.MethodGet, fmt.Sprintf("/api/questions?q=%s&archived=%t", url.QueryEscape(q), archived), nil)
		rec := httptest.NewRecorder()
		httpx.Handler(a.HandleListQuestions).ServeHTTP(rec, r.WithContext(context.WithValue(r.Context(), core.CtxKey{}, u)))
		var body struct {
			Questions []questionSummary `json:"questions"`
			Elsewhere int               `json:"elsewhere"`
		}
		if err := json.Unmarshal(rec.Body.Bytes(), &body); err != nil {
			t.Fatal(err)
		}
		titles := []string{}
		for _, s := range body.Questions {
			titles = append(titles, s.Title)
		}
		return titles, body.Elsewhere
	}
	expect := func(u core.User, q string, archived bool, titles []string, elsewhere int) {
		t.Helper()
		if got, n := search(u, q, archived); !slices.Equal(got, titles) || n != elsewhere {
			t.Fatalf("%q(보관함 %t)를 찾으면 %v와 다른 쪽 %d개여야 한다: %v %d", q, archived, titles, elsewhere, got, n)
		}
	}

	_, trip := call(t, a.HandleCreateQuestion, me, http.MethodPost, "", `{"title":"숙소 어디로 할까","kind":"choice","mode":"together","options":["강릉","속초"]}`)
	said := talk(t, a, partner, trip.ID, 1, "바다보이는집 100% 좋대")
	oldMessage(t, a, me, trip.ID, "예전에는 펜션도 봤어")
	_, thanks := call(t, a.HandleCreateQuestion, me, http.MethodPost, "", `{"title":"제일 고마웠던 일은","kind":"text","mode":"each"}`)
	call(t, a.HandleAnswerQuestion, partner, http.MethodPut, thanks.ID, `{"body":"공항에 데리러 온 날"}`)
	_, old := call(t, a.HandleCreateQuestion, me, http.MethodPost, "", `{"title":"여름 바다 어디","kind":"text","mode":"together"}`)
	call(t, a.HandleArchiveQuestion, me, http.MethodPut, old.ID, `{"archived":true}`)

	expect(me, "펜션", false, []string{trip.Title}, 0)
	expect(me, "강릉", false, []string{trip.Title}, 0)
	expect(me, "바다", false, []string{trip.Title}, 1)
	expect(me, "바다", true, []string{old.Title}, 1)
	expect(me, "여름", false, []string{}, 1)
	expect(me, "0%", false, []string{trip.Title}, 0)
	expect(me, "", false, []string{thanks.Title, trip.Title}, 0)

	expect(partner, "공항", false, []string{thanks.Title}, 0)
	expect(me, "공항", false, []string{}, 0)
	call(t, a.HandleAnswerQuestion, me, http.MethodPut, thanks.ID, `{"body":"죽 사 온 날"}`)
	expect(me, "공항", false, []string{thanks.Title}, 0)

	call(t, a.Chat.HandleDeleteMessage, partner, http.MethodDelete, said, "")
	expect(me, "바다보이는집", false, []string{}, 0)
	expect(me, "삭제된 메시지", false, []string{}, 0)
}

func TestQuestionCardFollowsQuestion(t *testing.T) {
	a := newDBApp(t)
	me, partner := newTestCouple(t, a)
	_, q := call(t, a.HandleCreateQuestion, me, http.MethodPost, "", `{"title":"뭐 먹을까?","kind":"text","mode":"together"}`)
	card := func() (questionID *string, isDeleted bool) {
		t.Helper()
		if err := a.DB.QueryRow(context.Background(), `select question_id::text, deleted_at is not null from chat_messages where couple_id = $1 and kind = 'question'`, me.CoupleID).
			Scan(&questionID, &isDeleted); err != nil {
			t.Fatal(err)
		}
		return questionID, isDeleted
	}
	if id, isDeleted := card(); id == nil || *id != q.ID || isDeleted {
		t.Fatalf("질문을 만들면 채팅에 카드가 올라간다: %v %v", id, isDeleted)
	}
	if n, err := a.Chat.Unread(context.Background(), partner); err != nil || n != 0 {
		t.Fatalf("질문 카드는 정하자 배지가 세어서 새 대화로 치지 않는다: %d %v", n, err)
	}
	talk(t, a, partner, q.ID, 1, "국밥?")
	talk(t, a, me, q.ID, 2, "좋아")
	if code, _ := call(t, a.HandleDeleteQuestion, me, http.MethodDelete, q.ID, ""); code != http.StatusNoContent {
		t.Fatalf("지우기: %d", code)
	}
	if id, isDeleted := card(); id != nil || !isDeleted {
		t.Fatalf("질문을 지우면 카드는 지운 자리로 남는다: %v %v", id, isDeleted)
	}
	var kept, revs int
	var isCaughtUp bool
	if err := a.DB.QueryRow(context.Background(), `select count(*) filter (where kind = 'text' and question_id is null and deleted_at is null), count(distinct rev),
			max(rev) = (select chat_rev from couples where id = $1) and min(rev) > 3
		from chat_messages where couple_id = $1`, me.CoupleID).Scan(&kept, &revs, &isCaughtUp); err != nil {
		t.Fatal(err)
	}
	if kept != 2 || revs != 3 || !isCaughtUp {
		t.Fatalf("붙여 보낸 메시지는 질문만 떼고 채팅에 남고, 저마다 새 번호를 받는다: %d %d %v", kept, revs, isCaughtUp)
	}
}
