package decide

import (
	"context"
	"encoding/json"
	"fmt"
	"net/http"
	"net/http/httptest"
	"slices"
	"testing"

	"thread-of-destiny/server/internal/core"
	"thread-of-destiny/server/internal/httpx"
)

func listQuestions(t *testing.T, a *Service, u core.User) []questionSummary {
	t.Helper()
	r := httptest.NewRequest(http.MethodGet, "/api/questions", nil)
	r = r.WithContext(context.WithValue(r.Context(), core.CtxKey{}, u))
	rec := httptest.NewRecorder()
	httpx.Handler(a.HandleListQuestions).ServeHTTP(rec, r)
	var body struct {
		Questions []questionSummary `json:"questions"`
	}
	if err := json.Unmarshal(rec.Body.Bytes(), &body); err != nil {
		t.Fatal(err)
	}
	return body.Questions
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

func TestQuestionDeleteByAuthor(t *testing.T) {
	a := newDBApp(t)
	me, partner := newTestCouple(t, a)

	_, q := call(t, a.HandleCreateQuestion, me, http.MethodPost, "", `{"title":"주말에 뭐 할까","kind":"text","mode":"together"}`)
	if code, _ := call(t, a.HandleAddQuestionMessage, partner, http.MethodPost, q.ID, `{"body":"바다 가자"}`); code != http.StatusOK {
		t.Fatalf("대화를 남기지 못했다: %d", code)
	}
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

func TestMatchedAnswersAndChatAfterReveal(t *testing.T) {
	a := newDBApp(t)
	me, partner := newTestCouple(t, a)

	_, q := call(t, a.HandleCreateQuestion, me, http.MethodPost, "", `{"title":"커플템","kind":"choice","mode":"each","options":["반지","목걸이"],"answer":"반지"}`)
	if q.Matched != nil {
		t.Fatal("한 사람만 답했으면 같은지 알리지 않아야 한다")
	}
	if code, _ := call(t, a.HandleAddQuestionMessage, me, http.MethodPost, q.ID, `{"body":"뭐 골랐어?"}`); code != http.StatusBadRequest {
		t.Fatalf("각자 답하기는 답이 열리기 전에 대화할 수 없어야 한다: %d", code)
	}

	code, both := call(t, a.HandleAnswerQuestion, partner, http.MethodPut, q.ID, fmt.Sprintf(`{"optionId":%q}`, optionID(t, q, "반지")))
	if code != http.StatusOK || both.Matched == nil || !*both.Matched {
		t.Fatalf("같은 걸 골랐으면 matched가 true여야 한다: %d %+v", code, both.Matched)
	}
	if code, _ := call(t, a.HandleAddQuestionMessage, partner, http.MethodPost, q.ID, `{"body":"역시 반지지"}`); code != http.StatusOK {
		t.Fatalf("답이 열린 각자 답하기는 대화할 수 있어야 한다: %d", code)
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

func TestUpdateQuestionMessage(t *testing.T) {
	a := newDBApp(t)
	me, partner := newTestCouple(t, a)
	edit := func(u core.User, questionID, messageID, body string) (int, questionDetail) {
		t.Helper()
		return callPath(t, a.HandleUpdateQuestionMessage, u, http.MethodPut, map[string]string{"id": questionID, "messageId": messageID}, body)
	}

	_, q := call(t, a.HandleCreateQuestion, me, http.MethodPost, "", `{"title":"주말에 뭐 할까","kind":"text","mode":"together"}`)
	_, sent := call(t, a.HandleAddQuestionMessage, me, http.MethodPost, q.ID, `{"body":"바다 가쟈"}`)
	if len(sent.Messages) != 1 || sent.Messages[0].EditedAt != nil {
		t.Fatalf("보낸 메시지에는 수정한 때가 없어야 한다: %+v", sent.Messages)
	}
	message := sent.Messages[0]
	notified := inboxCount(t, a, partner)

	if code, same := edit(me, q.ID, message.ID, `{"body":" 바다 가쟈 "}`); code != http.StatusOK || same.Messages[0].EditedAt != nil {
		t.Fatalf("내용이 그대로면 수정한 때를 남기지 않아야 한다: %d %+v", code, same.Messages)
	}
	code, edited := edit(me, q.ID, message.ID, `{"body":"바다 가자"}`)
	if code != http.StatusOK || len(edited.Messages) != 1 || edited.Messages[0].Body != "바다 가자" || edited.Messages[0].EditedAt == nil {
		t.Fatalf("내 메시지를 수정하고 수정한 때를 남겨야 한다: %d %+v", code, edited.Messages)
	}
	if !edited.Messages[0].CreatedAt.Equal(message.CreatedAt) {
		t.Fatal("수정해도 보낸 때는 그대로여야 한다")
	}
	if n := inboxCount(t, a, partner); n != notified {
		t.Fatalf("수정은 상대에게 알리지 않아야 한다: %d -> %d", notified, n)
	}

	if code, _ := edit(partner, q.ID, message.ID, `{"body":"산 가자"}`); code != http.StatusNotFound {
		t.Fatalf("상대 메시지는 수정할 수 없어야 한다: %d", code)
	}
	if code, _ := edit(me, q.ID, message.ID, `{"body":"  "}`); code != http.StatusBadRequest {
		t.Fatalf("빈 내용은 400이어야 한다: %d", code)
	}
	_, other := call(t, a.HandleCreateQuestion, me, http.MethodPost, "", `{"title":"저녁","kind":"text","mode":"together"}`)
	if code, _ := edit(me, other.ID, message.ID, `{"body":"산 가자"}`); code != http.StatusNotFound {
		t.Fatalf("다른 질문의 주소로는 수정할 수 없어야 한다: %d", code)
	}
	if _, seen := call(t, a.HandleGetQuestion, partner, http.MethodGet, q.ID, ""); seen.Messages[0].Body != "바다 가자" {
		t.Fatalf("막힌 수정은 내용을 바꾸지 않아야 한다: %+v", seen.Messages)
	}

	if code, _ := call(t, a.HandleArchiveQuestion, me, http.MethodPut, q.ID, `{"archived":true}`); code != http.StatusOK {
		t.Fatalf("보관하지 못했다: %d", code)
	}
	if code, archived := edit(me, q.ID, message.ID, `{"body":"보관한 뒤"}`); code != http.StatusOK || archived.Messages[0].Body != "보관한 뒤" {
		t.Fatalf("보관한 질문도 메시지 보내기처럼 수정할 수 있어야 한다: %d %+v", code, archived.Messages)
	}
}
