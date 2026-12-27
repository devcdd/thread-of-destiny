package decide

import (
	"context"
	"net/http"
	"slices"
	"testing"
)

func TestQuestionEditPush(t *testing.T) {
	a := newDBApp(t)
	me, partner := newTestCouple(t, a)
	_, q := call(t, a.HandleCreateQuestion, me, http.MethodPost, "", `{"title":"저녁 뭐 먹지","kind":"choice","mode":"together","options":["초밥","라멘"]}`)
	if q.ID == "" {
		t.Fatal("질문을 만들지 못했다")
	}
	clearInbox(t, a)
	title := func(title string) {
		t.Helper()
		if code, _ := call(t, a.HandleUpdateQuestion, me, http.MethodPut, q.ID, `{"title":"`+title+`"}`); code != http.StatusOK {
			t.Fatalf("수정: %d", code)
		}
	}
	want := func(why string, notes ...string) {
		t.Helper()
		if edits := a.questionEdits.Take(q.ID); edits != nil {
			a.sendQuestionEdit(edits)
		}
		a.Notifying.Wait()
		var got []string
		if err := a.DB.QueryRow(context.Background(), `select coalesce(array_agg(title || ': ' || body), '{}') from inbox_items where user_id = $1`, partner.ID).Scan(&got); err != nil {
			t.Fatal(err)
		}
		if !slices.Equal(got, notes) {
			t.Fatalf("%s: %q", why, got)
		}
		clearInbox(t, a)
	}
	title("점심 뭐 먹지")
	title("저녁 뭐 먹지")
	want("되돌리면 알리지 않는다")

	if code, _ := call(t, a.HandleUpdateQuestion, me, http.MethodPut, q.ID, `{"title":"점심 뭐 먹지","options":[{"label":"초밥"},{"label":"국밥"}]}`); code != http.StatusOK {
		t.Fatalf("선택지 수정: %d", code)
	}
	want("바뀐 것을 알린다", me.Nickname+"님이 질문을 수정했어요: 점심 뭐 먹지 (질문, 선택지)")

	setQuiet(t, a, me, true)
	title("몰래 고침")
	setQuiet(t, a, me, false)
	want("살금살금 모드로 고친 것은 알리지 않는다")

	title("아침 뭐 먹지")
	_, seen := call(t, a.HandleGetQuestion, partner, http.MethodGet, q.ID, "")
	if code, _ := call(t, a.HandleAnswerQuestion, partner, http.MethodPut, q.ID, `{"optionId":"`+optionID(t, seen, "초밥")+`"}`); code != http.StatusOK {
		t.Fatalf("답: %d", code)
	}
	want("알리기 전에 상대가 답했으면 알리지 않는다")
}
