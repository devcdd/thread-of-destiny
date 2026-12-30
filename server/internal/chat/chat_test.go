package chat

import (
	"context"
	"encoding/json"
	"fmt"
	"net/http"
	"net/http/httptest"
	"os"
	"strings"
	"testing"
	"time"

	"thread-of-destiny/server/internal/core"
	"thread-of-destiny/server/internal/httpx"
	"thread-of-destiny/server/internal/media"
	"thread-of-destiny/server/internal/testutil"
)

func newDBApp(t *testing.T) *Service {
	c := testutil.NewDBApp(t)
	c.Cfg.PhotoDir = t.TempDir()
	m := &media.Service{App: c}
	if err := os.MkdirAll(m.VoiceDir(), 0o755); err != nil {
		t.Fatal(err)
	}
	return &Service{App: c, Media: m}
}

func idOf(n int) string { return fmt.Sprintf("00000000-0000-4000-8000-%012d", n) }

func call[T any](t *testing.T, h httpx.Handler, u core.User, method, target, id, body string) (int, T) {
	t.Helper()
	r := httptest.NewRequest(method, target, strings.NewReader(body))
	r.SetPathValue("id", id)
	r = r.WithContext(context.WithValue(r.Context(), core.CtxKey{}, u))
	rec := httptest.NewRecorder()
	h.ServeHTTP(rec, r)
	var out T
	if rec.Code < http.StatusMultipleChoices && rec.Code != http.StatusNoContent {
		if err := json.Unmarshal(rec.Body.Bytes(), &out); err != nil {
			t.Fatal(err)
		}
	}
	return rec.Code, out
}

func send(t *testing.T, a *Service, u core.User, n int, body string) message {
	t.Helper()
	code, m := call[message](t, a.HandleSendMessage, u, http.MethodPost, "/", "", fmt.Sprintf(`{"id":%q,"body":%q}`, idOf(n), body))
	if code != http.StatusCreated {
		t.Fatalf("보내기: %d", code)
	}
	a.Notifying.Wait()
	return m
}

func list(t *testing.T, a *Service, u core.User, query string) chatPage {
	t.Helper()
	code, page := call[chatPage](t, a.HandleListMessages, u, http.MethodGet, "/?"+query, "", "")
	if code != http.StatusOK {
		t.Fatalf("받기: %d", code)
	}
	return page
}

func unread(t *testing.T, a *Service, u core.User) int {
	t.Helper()
	n, err := a.Unread(context.Background(), u)
	if err != nil {
		t.Fatal(err)
	}
	return n
}

func notes(t *testing.T, a *Service, u core.User) []string {
	t.Helper()
	var got []string
	if err := a.DB.QueryRow(context.Background(), `select coalesce(array_agg(body || ' ' || path order by created_at), '{}') from inbox_items where user_id = $1`, u.ID).Scan(&got); err != nil {
		t.Fatal(err)
	}
	return got
}

func TestSyncFollowsNewEditedAndDeletedMessages(t *testing.T) {
	a := newDBApp(t)
	me, partner := testutil.NewTestCouple(t, a.App)
	first := send(t, a, me, 1, "안녕")
	second := send(t, a, me, 2, "뭐 해?")
	page := list(t, a, partner, "")
	if len(page.Messages) != 2 || page.Messages[0].ID != first.ID || page.HasMore {
		t.Fatalf("보낸 차례대로 준다: %+v", page)
	}

	if code, _ := call[message](t, a.HandleUpdateMessage, me, http.MethodPut, "/", first.ID, `{"body":"안녕!"}`); code != http.StatusOK {
		t.Fatalf("수정: %d", code)
	}
	if code, _ := call[message](t, a.HandleDeleteMessage, me, http.MethodDelete, "/", second.ID, ""); code != http.StatusOK {
		t.Fatalf("지우기: %d", code)
	}
	next := list(t, a, partner, fmt.Sprintf("since=%d", page.Rev))
	if len(next.Messages) != 2 || next.Messages[0].Body != "안녕!" || next.Messages[0].EditedAt == nil || next.Messages[1].DeletedAt == nil || next.Messages[1].Body != deletedBody {
		t.Fatalf("그 뒤에 바뀐 것만 준다: %+v", next)
	}
	if rest := list(t, a, partner, fmt.Sprintf("since=%d", next.Rev)); len(rest.Messages) != 0 {
		t.Fatalf("따라잡은 뒤에는 비어 있다: %+v", rest)
	}

	for _, h := range []httpx.Handler{a.HandleUpdateMessage, a.HandleDeleteMessage} {
		if code, _ := call[message](t, h, partner, http.MethodPut, "/", first.ID, `{"body":"몰래"}`); code != http.StatusNotFound {
			t.Errorf("상대의 메시지는 고치거나 지우지 못한다: %d", code)
		}
	}
}

func TestSyncAndOlderPages(t *testing.T) {
	a := newDBApp(t)
	me, partner := testutil.NewTestCouple(t, a.App)
	total := syncSize + 5
	if _, err := a.DB.Exec(context.Background(), `insert into chat_messages (id, couple_id, user_id, seq, rev, kind, body)
		select gen_random_uuid(), $1, $2, n, n, 'text', n::text from generate_series(1, $3::int) n`, me.CoupleID, me.ID, total); err != nil {
		t.Fatal(err)
	}
	if _, err := a.DB.Exec(context.Background(), `update couples set chat_rev = $2 where id = $1`, me.CoupleID, total); err != nil {
		t.Fatal(err)
	}
	latest := list(t, a, partner, "")
	if len(latest.Messages) != pageSize || !latest.HasMore || latest.Messages[pageSize-1].Seq != int64(total) {
		t.Fatalf("처음에는 최근 것만 준다: %d개", len(latest.Messages))
	}
	older := list(t, a, partner, fmt.Sprintf("before=%d", latest.Messages[0].Seq))
	if len(older.Messages) != pageSize || older.Messages[pageSize-1].Seq != latest.Messages[0].Seq-1 {
		t.Fatalf("바로 앞 대화를 이어 준다: %+v", older.Messages[pageSize-1])
	}
	synced := list(t, a, partner, "since=0")
	if !synced.HasMore || synced.Rev != syncSize {
		t.Fatalf("나눠 줄 때는 준 데까지만 번호를 넘긴다: %d", synced.Rev)
	}
	if rest := list(t, a, partner, fmt.Sprintf("since=%d", synced.Rev)); rest.HasMore || len(rest.Messages) != total-syncSize {
		t.Fatalf("나머지를 이어 준다: %d개", len(rest.Messages))
	}
}

func TestResentMessageIsKeptOnce(t *testing.T) {
	a := newDBApp(t)
	me, partner := testutil.NewTestCouple(t, a.App)
	sent := send(t, a, me, 1, "한 번만")
	code, again := call[message](t, a.HandleSendMessage, me, http.MethodPost, "/", "", fmt.Sprintf(`{"id":%q,"body":"한 번만"}`, sent.ID))
	if code != http.StatusOK || again.Seq != sent.Seq {
		t.Fatalf("먼저 남긴 메시지를 준다: %d %+v", code, again)
	}
	if n := unread(t, a, partner); n != 1 {
		t.Fatalf("한 번만 남는다: %d", n)
	}
	if code, _ := call[message](t, a.HandleSendMessage, partner, http.MethodPost, "/", "", fmt.Sprintf(`{"id":%q,"body":"가로채기"}`, sent.ID)); code != http.StatusConflict {
		t.Fatalf("남의 id로는 보내지 못한다: %d", code)
	}
}

func TestSendRejectsBadInput(t *testing.T) {
	a := newDBApp(t)
	me, _ := testutil.NewTestCouple(t, a.App)
	for name, body := range map[string]string{
		"id가 이상하면":    `{"id":"1","body":"안녕"}`,
		"빈 글이면":       fmt.Sprintf(`{"id":%q,"body":" "}`, idOf(1)),
		"없는 효과면":      fmt.Sprintf(`{"id":%q,"body":"안녕","effect":"rain"}`, idOf(1)),
		"열리지 않은 게임이면": fmt.Sprintf(`{"id":%q,"gameId":"love-001"}`, idOf(1)),
	} {
		if code, _ := call[message](t, a.HandleSendMessage, me, http.MethodPost, "/", "", body); code != http.StatusBadRequest {
			t.Errorf("%s 400이다: %d", name, code)
		}
	}
	code, m := call[message](t, a.HandleSendMessage, me, http.MethodPost, "/", "", fmt.Sprintf(`{"id":%q,"body":"잘 자","effect":"moon"}`, idOf(1)))
	if code != http.StatusCreated || m.Effect == nil || *m.Effect != "moon" {
		t.Fatalf("효과를 같이 남긴다: %d %+v", code, m)
	}
}

func TestGameCardNeedsBothAnswers(t *testing.T) {
	a := newDBApp(t)
	me, partner := testutil.NewTestCouple(t, a.App)
	for _, u := range []core.User{me, partner} {
		if _, err := a.DB.Exec(context.Background(), `insert into balance_answers (couple_id, user_id, game_id, choice) values ($1, $2, 'love-001', 'a')`, u.CoupleID, u.ID); err != nil {
			t.Fatal(err)
		}
	}
	code, m := call[message](t, a.HandleSendMessage, me, http.MethodPost, "/", "", fmt.Sprintf(`{"id":%q,"gameId":"love-001"}`, idOf(1)))
	if code != http.StatusCreated || m.Kind != "game" || m.GameID == nil {
		t.Fatalf("둘 다 고른 게임은 카드로 올린다: %d %+v", code, m)
	}
}

func TestReadClearsUnreadAndNotes(t *testing.T) {
	a := newDBApp(t)
	me, partner := testutil.NewTestCouple(t, a.App)
	first := send(t, a, me, 1, "하나")
	second := send(t, a, me, 2, "둘")
	if got := notes(t, a, partner); len(got) != 1 || got[0] != "새 대화 2개 · 둘 "+messagePath(first.ID) {
		t.Fatalf("읽기 전에는 한 줄에 모으고 안 읽은 첫 말로 간다: %v", got)
	}
	if code, _ := call[message](t, a.HandleDeleteMessage, me, http.MethodDelete, "/", second.ID, ""); code != http.StatusOK {
		t.Fatalf("지우기: %d", code)
	}
	if got := notes(t, a, partner); len(got) != 1 || got[0] != "하나 "+messagePath(first.ID) {
		t.Fatalf("지운 말은 소식에서도 뺀다: %v", got)
	}

	if code, _ := call[any](t, a.HandleRead, partner, http.MethodPost, "/", "", `{"seq":999}`); code != http.StatusNoContent {
		t.Fatalf("읽음: %d", code)
	}
	if n, got := unread(t, a, partner), notes(t, a, partner); n != 0 || len(got) != 0 {
		t.Fatalf("읽으면 배지와 소식을 비운다: %d %v", n, got)
	}
	if page := list(t, a, me, ""); page.PartnerReadSeq < first.Seq {
		t.Fatalf("상대가 읽은 데를 알려 준다: %+v", page)
	}
	send(t, a, me, 3, "셋")
	if n := unread(t, a, partner); n != 1 {
		t.Fatalf("아직 오지 않은 메시지까지 읽은 것이 되지 않는다: %d", n)
	}
}

// 업무모드로 보는 동안에는 조용하지만, 연결만 남고 아무도 읽지 않으면 업무모드를 풀고 알린다.
func TestWorkModeEndsWhenNobodyReads(t *testing.T) {
	grace := workReadGrace
	workReadGrace = 50 * time.Millisecond
	t.Cleanup(func() { workReadGrace = grace })
	a := newDBApp(t)
	me, partner := testutil.NewTestCouple(t, a.App)
	a.Changes.Subscribe(*partner.CoupleID, "phone", partner.ID, true)
	code, m := call[message](t, a.HandleSendMessage, me, http.MethodPost, "/", "", fmt.Sprintf(`{"id":%q,"body":"회의 끝났어?"}`, idOf(1)))
	if code != http.StatusCreated {
		t.Fatalf("보내기: %d", code)
	}
	if code, _ := call[any](t, a.HandleRead, partner, http.MethodPost, "/", "", fmt.Sprintf(`{"seq":%d}`, m.Seq)); code != http.StatusNoContent {
		t.Fatalf("읽음: %d", code)
	}
	a.Notifying.Wait()
	if got := notes(t, a, partner); len(got) != 0 || !a.Changes.IsPartnerWorking(*me.CoupleID, me.ID) {
		t.Fatalf("읽고 있으면 업무모드를 그대로 두고 알리지 않는다: %v", got)
	}
	send(t, a, me, 2, "어디야?")
	a.Notifying.Wait()
	if got := notes(t, a, partner); len(got) != 1 || a.Changes.IsPartnerWorking(*me.CoupleID, me.ID) {
		t.Fatalf("읽지 않으면 업무모드를 풀고 알린다: %v", got)
	}
}

// 동기화를 끈 화면은 읽지 않아도 살아 있다고 알리는 동안 업무모드로 남고, 소식은 종 목록에만 쌓인다.
func TestWorkModeStaysWhileHeldScreenIsAlive(t *testing.T) {
	grace := workReadGrace
	workReadGrace = 50 * time.Millisecond
	t.Cleanup(func() { workReadGrace = grace })
	a := newDBApp(t)
	me, partner := testutil.NewTestCouple(t, a.App)
	a.Changes.Subscribe(*partner.CoupleID, "phone", partner.ID, true)
	if code, _ := call[message](t, a.HandleSendMessage, me, http.MethodPost, "/", "", fmt.Sprintf(`{"id":%q,"body":"회의 끝났어?"}`, idOf(1))); code != http.StatusCreated {
		t.Fatalf("보내기: %d", code)
	}
	req := httptest.NewRequest(http.MethodGet, "/api/changes?work=1", nil)
	req.Header.Set("X-Client-Id", "phone")
	if err := a.HandleChanges(httptest.NewRecorder(), req.WithContext(context.WithValue(req.Context(), core.CtxKey{}, partner))); err != nil {
		t.Fatal(err)
	}
	a.Notifying.Wait()
	if got := notes(t, a, partner); len(got) != 1 || !a.Changes.IsPartnerWorking(*me.CoupleID, me.ID) {
		t.Fatalf("살아 있는 화면은 업무모드로 두고 종 목록에만 남긴다: %v", got)
	}
	send(t, a, me, 2, "어디야?")
	a.Notifying.Wait()
	if a.Changes.IsPartnerWorking(*me.CoupleID, me.ID) {
		t.Fatal("다음 메시지에 답이 없으면 업무모드를 푼다")
	}
}

// 앱 밖에서 채팅을 보고 있다고 알린 동안에는 읽기를 기다리고, 끝까지 읽지 않은 말만 알린다.
func TestOutsideWatchWaitsForRead(t *testing.T) {
	grace := workReadGrace
	workReadGrace = 50 * time.Millisecond
	t.Cleanup(func() { workReadGrace = grace })
	a := newDBApp(t)
	me, partner := testutil.NewTestCouple(t, a.App)
	if code, _ := call[any](t, a.HandleWatch, partner, http.MethodPost, "/", "", ""); code != http.StatusNoContent {
		t.Fatalf("보고 있다고 알리기: %d", code)
	}
	code, m := call[message](t, a.HandleSendMessage, me, http.MethodPost, "/", "", fmt.Sprintf(`{"id":%q,"body":"보고 있지?"}`, idOf(1)))
	if code != http.StatusCreated {
		t.Fatalf("보내기: %d", code)
	}
	if code, _ := call[any](t, a.HandleRead, partner, http.MethodPost, "/", "", fmt.Sprintf(`{"seq":%d}`, m.Seq)); code != http.StatusNoContent {
		t.Fatalf("읽음: %d", code)
	}
	a.Notifying.Wait()
	if got := notes(t, a, partner); len(got) != 0 {
		t.Fatalf("읽은 메시지는 알리지 않는다: %v", got)
	}
	send(t, a, me, 2, "이건 못 봤지?")
	if got := notes(t, a, partner); len(got) != 1 {
		t.Fatalf("기다려도 읽지 않으면 알린다: %v", got)
	}
}

// 눈을 뗐다고 알렸거나 한동안 소식이 없는 화면은 보고 있는 것으로 치지 않는다.
func TestOutsideWatchEndsOnLeaveOrSilence(t *testing.T) {
	a := newDBApp(t)
	me, partner := testutil.NewTestCouple(t, a.App)
	couple := *partner.CoupleID
	watch := func() {
		t.Helper()
		if code, _ := call[any](t, a.HandleWatch, partner, http.MethodPost, "/", "", ""); code != http.StatusNoContent {
			t.Fatalf("보고 있다고 알리기: %d", code)
		}
	}
	watch()
	if !a.watching.isPartnerWatching(couple, me.ID) || a.watching.isPartnerWatching(couple, partner.ID) {
		t.Fatal("알린 사람의 상대에게만 보고 있는 것으로 친다")
	}
	if code, _ := call[any](t, a.HandleUnwatch, partner, http.MethodDelete, "/", "", ""); code != http.StatusNoContent || a.watching.isPartnerWatching(couple, me.ID) {
		t.Fatalf("눈을 떼면 바로 푼다: %d", code)
	}
	watch()
	a.watching.seenAt[couple][partner.ID] = time.Now().Add(-watchLife - time.Second)
	if a.watching.isPartnerWatching(couple, me.ID) {
		t.Fatal("소식이 끊긴 화면은 잊는다")
	}
	send(t, a, me, 1, "어디야?")
	if got := notes(t, a, partner); len(got) != 1 {
		t.Fatalf("보는 화면이 없으면 알린다: %v", got)
	}
}

// 둘 다 채팅을 열어 두면 바로 읽어서 알림을 만들지 않는다.
func TestNoNoteWhenPartnerReadsRightAway(t *testing.T) {
	a := newDBApp(t)
	me, partner := testutil.NewTestCouple(t, a.App)
	a.Changes.Subscribe(*partner.CoupleID, "phone", partner.ID, false)
	code, m := call[message](t, a.HandleSendMessage, me, http.MethodPost, "/", "", fmt.Sprintf(`{"id":%q,"body":"보고 있지?"}`, idOf(1)))
	if code != http.StatusCreated {
		t.Fatalf("보내기: %d", code)
	}
	if code, _ := call[any](t, a.HandleRead, partner, http.MethodPost, "/", "", fmt.Sprintf(`{"seq":%d}`, m.Seq)); code != http.StatusNoContent {
		t.Fatalf("읽음: %d", code)
	}
	a.Notifying.Wait()
	if got := notes(t, a, partner); len(got) != 0 {
		t.Fatalf("읽은 메시지는 알리지 않는다: %v", got)
	}
	send(t, a, me, 2, "이건 못 봤지?")
	if got := notes(t, a, partner); len(got) != 1 {
		t.Fatalf("읽지 않으면 알린다: %v", got)
	}
}
