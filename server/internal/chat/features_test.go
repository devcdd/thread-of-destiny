package chat

import (
	"bytes"
	"context"
	"fmt"
	"image"
	"image/jpeg"
	"net/http"
	"os"
	"testing"

	"thread-of-destiny/server/internal/core"
	"thread-of-destiny/server/internal/testutil"
)

func remove(t *testing.T, a *Service, u core.User, id string) (int, message) {
	t.Helper()
	return call[message](t, a.HandleDeleteMessage, u, http.MethodDelete, "/", id, "")
}

func TestNoticesPileUp(t *testing.T) {
	a := newDBApp(t)
	me, partner := testutil.NewTestCouple(t, a.App)
	post := func(u core.User, n int, body, baseID string) (int, message) {
		t.Helper()
		defer a.Notifying.Wait()
		return call[message](t, a.HandlePostNotice, u, http.MethodPost, "/", "", fmt.Sprintf(`{"id":%q,"body":%q,"baseId":%q}`, idOf(n), body, baseID))
	}
	if code, _ := post(me, 1, "", ""); code != http.StatusBadRequest {
		t.Fatalf("올린 공지가 없으면 내리지 못한다: %d", code)
	}
	if code, _ := post(me, 1, "토요일 7시", ""); code != http.StatusCreated {
		t.Fatalf("올리기: %d", code)
	}
	if code, _ := post(partner, 2, "일요일 7시", idOf(1)); code != http.StatusCreated {
		t.Fatalf("상대도 수정한다: %d", code)
	}
	if code, _ := post(me, 3, "토요일 8시", idOf(1)); code != http.StatusConflict {
		t.Fatalf("그 사이 바뀐 공지는 덮어쓰지 않는다: %d", code)
	}
	if code, m := post(partner, 2, "일요일 7시", idOf(1)); code != http.StatusOK || m.ID != idOf(2) {
		t.Fatalf("다시 보낸 것은 한 번만 남는다: %d", code)
	}
	if page := list(t, a, me, "since=0"); page.Notice == nil || page.Notice.Body != "일요일 7시" {
		t.Fatalf("마지막 공지를 같이 준다: %+v", page.Notice)
	}
	if code, _ := post(me, 4, "", idOf(2)); code != http.StatusCreated {
		t.Fatalf("내리기: %d", code)
	}
	code, history := call[[]message](t, a.HandleListNotices, partner, http.MethodGet, "/", "", "")
	if code != http.StatusOK || len(history) != 3 || history[0].Body != "" || history[1].AuthorID != partner.ID || history[2].Body != "토요일 7시" {
		t.Fatalf("수정하고 내린 기록이 모두 쌓인다: %d %+v", code, history)
	}
	if code, _ := remove(t, a, me, idOf(1)); code != http.StatusNotFound {
		t.Fatalf("공지 기록은 지우지 못한다: %d", code)
	}
}

func TestSharedQuestionCountsAsMessage(t *testing.T) {
	a := newDBApp(t)
	ctx := context.Background()
	me, partner := testutil.NewTestCouple(t, a.App)
	var questionID string
	if err := a.DB.QueryRow(ctx, `insert into questions (couple_id, author_id, title, kind, mode) values ($1, $2, '여행 어디로 갈까?', 'text', 'together') returning id::text`, me.CoupleID, me.ID).Scan(&questionID); err != nil {
		t.Fatal(err)
	}
	tx, err := a.DB.Begin(ctx)
	if err != nil {
		t.Fatal(err)
	}
	if err := a.AddQuestionCard(ctx, tx, me, questionID); err != nil {
		t.Fatal(err)
	}
	if err := a.AddGiftCard(ctx, tx, me, []string{"candy"}, "힘내"); err != nil {
		t.Fatal(err)
	}
	if err := tx.Commit(ctx); err != nil {
		t.Fatal(err)
	}
	if n := unread(t, a, partner); n != 0 {
		t.Fatalf("저절로 올라온 카드는 세지 않는다: %d", n)
	}
	code, m := call[message](t, a.HandleSendMessage, partner, http.MethodPost, "/", "", fmt.Sprintf(`{"id":%q,"questionId":%q}`, idOf(1), questionID))
	a.Notifying.Wait()
	if code != http.StatusCreated || !m.IsShared || unread(t, a, me) != 1 {
		t.Fatalf("다시 공유한 질문은 새 메시지다: %d %+v", code, m)
	}
	cards := list(t, a, me, "").Messages
	if len(cards) != 3 || cards[1].GiftItems[0] != "candy" || cards[1].Body != "힘내" {
		t.Fatalf("선물 카드: %+v", cards)
	}
	for _, card := range cards[:2] {
		if code, _ := remove(t, a, me, card.ID); code != http.StatusNotFound {
			t.Errorf("%s 카드는 지우지 못한다: %d", card.Kind, code)
		}
	}
	if code, m := remove(t, a, partner, idOf(1)); code != http.StatusOK || m.Kind != "text" || m.QuestionID != nil {
		t.Fatalf("다시 공유한 카드는 지운다: %d %+v", code, m)
	}
	stranger, _ := testutil.NewTestCouple(t, a.App)
	if code, _ := call[message](t, a.HandleSendMessage, stranger, http.MethodPost, "/", "", fmt.Sprintf(`{"id":%q,"questionId":%q}`, idOf(9), questionID)); code != http.StatusNotFound {
		t.Fatalf("남의 질문은 공유하지 못한다: %d", code)
	}
}

func TestAttachedQuestionStaysOnMessage(t *testing.T) {
	a := newDBApp(t)
	ctx := context.Background()
	me, partner := testutil.NewTestCouple(t, a.App)
	var questionID string
	if err := a.DB.QueryRow(ctx, `insert into questions (couple_id, author_id, title, kind, mode) values ($1, $2, '여행 어디로 갈까?', 'text', 'together') returning id::text`, me.CoupleID, me.ID).Scan(&questionID); err != nil {
		t.Fatal(err)
	}
	code, m := call[message](t, a.HandleSendMessage, me, http.MethodPost, "/", "", fmt.Sprintf(`{"id":%q,"questionId":%q,"body":"강릉 어때?"}`, idOf(1), questionID))
	if code != http.StatusCreated || m.Kind != "text" || m.IsShared || m.QuestionID == nil || unread(t, a, partner) != 1 {
		t.Fatalf("글을 같이 보내면 카드가 아니라 질문을 붙인 메시지다: %d %+v", code, m)
	}
	var jpg bytes.Buffer
	if err := jpeg.Encode(&jpg, image.NewRGBA(image.Rect(0, 0, 4, 4)), nil); err != nil {
		t.Fatal(err)
	}
	if code, m := call[message](t, a.HandleSendPhoto, me, http.MethodPost, "/?question="+questionID, idOf(2), jpg.String()); code != http.StatusCreated || m.QuestionID == nil {
		t.Fatalf("사진에도 질문을 붙인다: %d %+v", code, m)
	}
	if code, m := call[message](t, a.HandleUpdateMessage, me, http.MethodPut, "/", idOf(1), `{"body":"부산 어때?"}`); code != http.StatusOK || m.QuestionID == nil {
		t.Fatalf("수정해도 질문은 붙어 있다: %d %+v", code, m)
	}
	type result struct {
		Hits []searchHit `json:"hits"`
	}
	if _, got := call[result](t, a.HandleSearch, me, http.MethodGet, "/?q=여행", "", ""); len(got.Hits) != 0 {
		t.Fatalf("질문 글로는 카드만 찾는다: %+v", got.Hits)
	}
	if _, got := call[result](t, a.HandleSearch, me, http.MethodGet, "/?q=부산", "", ""); len(got.Hits) != 1 || got.Hits[0].QuestionTitle != "" {
		t.Fatalf("질문을 붙인 메시지는 제 글로 찾는다: %+v", got.Hits)
	}
	if code, m := call[message](t, a.HandleSendMessage, me, http.MethodPost, "/", "", fmt.Sprintf(`{"id":%q,"questionId":%q,"body":"이건 남겨 줘"}`, idOf(3), idOf(99))); code != http.StatusCreated || m.QuestionID != nil {
		t.Fatalf("그 사이 지워진 질문이면 질문만 떼고 보낸다: %d %+v", code, m)
	}
	a.Notifying.Wait()
}

func TestReplyCarriesOriginal(t *testing.T) {
	a := newDBApp(t)
	me, partner := testutil.NewTestCouple(t, a.App)
	first := send(t, a, me, 1, "토요일 어때?")
	reply := func(u core.User, n int, to string) (int, message) {
		t.Helper()
		defer a.Notifying.Wait()
		return call[message](t, a.HandleSendMessage, u, http.MethodPost, "/", "", fmt.Sprintf(`{"id":%q,"body":"좋아","replyToId":%q}`, idOf(n), to))
	}
	code, m := reply(partner, 2, first.ID)
	if code != http.StatusCreated || m.ReplyTo == nil || m.ReplyTo.ID != first.ID || m.ReplyTo.AuthorID != me.ID || m.ReplyTo.Body != first.Body {
		t.Fatalf("원래 메시지를 같이 준다: %d %+v", code, m.ReplyTo)
	}
	if code, _ := reply(partner, 3, "1"); code != http.StatusBadRequest {
		t.Fatalf("id가 이상하면 받지 않는다: %d", code)
	}
	stranger, _ := testutil.NewTestCouple(t, a.App)
	if code, m := reply(stranger, 4, first.ID); code != http.StatusCreated || m.ReplyTo != nil {
		t.Fatalf("남의 메시지는 답장에 담기지 않는다: %d %+v", code, m.ReplyTo)
	}

	rev := list(t, a, partner, "").Rev
	if code, _ := call[message](t, a.HandleUpdateMessage, me, http.MethodPut, "/", first.ID, `{"body":"일요일 어때?"}`); code != http.StatusOK {
		t.Fatalf("수정: %d", code)
	}
	page := list(t, a, partner, fmt.Sprintf("since=%d", rev))
	if len(page.Messages) != 2 {
		t.Fatalf("원래 메시지를 수정하면 답장도 다시 준다: %+v", page.Messages)
	}
	if code, _ := remove(t, a, me, first.ID); code != http.StatusOK {
		t.Fatalf("지우기: %d", code)
	}
	for _, m := range list(t, a, partner, fmt.Sprintf("since=%d", page.Rev)).Messages {
		if m.ID == idOf(2) && m.ReplyTo.IsDeleted && m.ReplyTo.Body == deletedBody {
			return
		}
	}
	t.Fatal("원래 메시지를 지우면 답장에서도 글이 사라진다")
}

func TestLikeOnlyPartnerMessage(t *testing.T) {
	a := newDBApp(t)
	me, partner := testutil.NewTestCouple(t, a.App)
	sent := send(t, a, me, 1, "보고 싶어")
	if code, _ := call[message](t, a.HandleLikeMessage, me, http.MethodPut, "/", sent.ID, ""); code != http.StatusNotFound {
		t.Fatalf("내 메시지에는 누르지 못한다: %d", code)
	}
	if code, m := call[message](t, a.HandleLikeMessage, partner, http.MethodPut, "/", sent.ID, ""); code != http.StatusOK || !m.Liked {
		t.Fatalf("하트: %d %+v", code, m)
	}
	if page := list(t, a, me, fmt.Sprintf("since=%d", sent.Rev)); len(page.Messages) != 1 || !page.Messages[0].Liked {
		t.Fatalf("보낸 사람도 바뀐 메시지로 받는다: %+v", page.Messages)
	}
	if code, m := call[message](t, a.HandleUnlikeMessage, partner, http.MethodDelete, "/", sent.ID, ""); code != http.StatusOK || m.Liked {
		t.Fatalf("하트 빼기: %d %+v", code, m)
	}
	if code, _ := remove(t, a, me, sent.ID); code != http.StatusOK {
		t.Fatal(code)
	}
	if code, _ := call[message](t, a.HandleLikeMessage, partner, http.MethodPut, "/", sent.ID, ""); code != http.StatusNotFound {
		t.Fatalf("지운 메시지에는 누르지 못한다: %d", code)
	}
}

func TestSearch(t *testing.T) {
	a := newDBApp(t)
	me, partner := testutil.NewTestCouple(t, a.App)
	send(t, a, me, 1, "할인 50% 한대")
	send(t, a, partner, 2, "50원?")
	gone := send(t, a, me, 3, "지울 할인 이야기")
	if code, _ := remove(t, a, me, gone.ID); code != http.StatusOK {
		t.Fatal(code)
	}
	type result struct {
		Hits    []searchHit `json:"hits"`
		HasMore bool        `json:"hasMore"`
	}
	for q, want := range map[string]int{"50": 2, "50%25": 1, "할인": 1, "삭제된": 0, "_": 0} {
		code, got := call[result](t, a.HandleSearch, partner, http.MethodGet, "/?q="+q, "", "")
		if code != http.StatusOK || len(got.Hits) != want || got.HasMore {
			t.Errorf("%s: %d개를 찾는다: %d %+v", q, want, code, got)
		}
	}
	if code, _ := call[result](t, a.HandleSearch, me, http.MethodGet, "/?q=+", "", ""); code != http.StatusBadRequest {
		t.Errorf("빈 말로는 찾지 않는다: %d", code)
	}
	stranger, _ := testutil.NewTestCouple(t, a.App)
	if _, got := call[result](t, a.HandleSearch, stranger, http.MethodGet, "/?q=50", "", ""); len(got.Hits) != 0 {
		t.Errorf("남의 채팅은 나오지 않는다: %+v", got)
	}
}

func TestThroughLoadsUpToOldMessage(t *testing.T) {
	a := newDBApp(t)
	me, _ := testutil.NewTestCouple(t, a.App)
	if _, err := a.DB.Exec(context.Background(), `insert into chat_messages (id, couple_id, user_id, seq, rev, kind, body)
		select ('00000000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid, $1, $2, n, n, 'text', n::text from generate_series(1, 300) n`, me.CoupleID, me.ID); err != nil {
		t.Fatal(err)
	}
	page := list(t, a, me, "before=251&through="+idOf(100))
	if first := page.Messages[0].Seq; first != 100-throughContext || !page.HasMore {
		t.Fatalf("가리킨 메시지와 그 앞 조금까지 준다: %d", first)
	}
	if page := list(t, a, me, "before=251&through="+idOf(999)); len(page.Messages) != pageSize {
		t.Fatalf("없는 메시지면 한 쪽만 준다: %d", len(page.Messages))
	}
}

func TestAttachments(t *testing.T) {
	a := newDBApp(t)
	me, partner := testutil.NewTestCouple(t, a.App)
	var jpg bytes.Buffer
	if err := jpeg.Encode(&jpg, image.NewRGBA(image.Rect(0, 0, 40, 20)), nil); err != nil {
		t.Fatal(err)
	}
	voice := string([]byte{0x1a, 0x45, 0xdf, 0xa3, 1, 2, 3})
	code, photo := call[message](t, a.HandleSendPhoto, me, http.MethodPost, "/", idOf(1), jpg.String())
	if code != http.StatusCreated || photo.Photo == nil || photo.Photo.Width != 40 {
		t.Fatalf("사진: %d %+v", code, photo)
	}
	// 소식은 요청이 끝난 뒤 따로 남겨서, 기다리지 않으면 녹음의 소식이 먼저 남을 수 있다.
	a.Notifying.Wait()
	code, sound := call[message](t, a.HandleSendVoice, me, http.MethodPost, "/?ms=1500&wave=AAGA", idOf(2), voice)
	if code != http.StatusCreated || sound.Voice == nil || sound.Voice.DurationMs != 1500 || len(sound.Voice.Wave) != 3 {
		t.Fatalf("녹음: %d %+v", code, sound)
	}
	if code, again := call[message](t, a.HandleSendPhoto, me, http.MethodPost, "/", idOf(1), jpg.String()); code != http.StatusOK || again.Photo.ID != photo.Photo.ID {
		t.Fatalf("다시 보낸 사진은 한 번만 남는다: %d", code)
	}
	if code, _ := call[message](t, a.HandleSendVoice, me, http.MethodPost, "/?ms=1500", idOf(3), "mp3"); code != http.StatusUnsupportedMediaType {
		t.Fatalf("모르는 형식은 받지 않는다: %d", code)
	}
	a.Notifying.Wait()
	if got := notes(t, a, partner); len(got) != 1 || got[0] != "새 대화 2개 · 음성 메시지를 보냈어요 "+messagePath(photo.ID) {
		t.Fatalf("알림: %v", got)
	}
	if code, _ := remove(t, a, partner, photo.ID); code != http.StatusNotFound {
		t.Fatalf("상대의 사진은 지우지 못한다: %d", code)
	}
	files := func() int {
		photos, _ := os.ReadDir(a.Cfg.PhotoDir)
		voices, _ := os.ReadDir(a.Media.VoiceDir())
		// 녹음 폴더 하나는 뺀다.
		return len(photos) - 1 + len(voices)
	}
	if n := files(); n != 3 {
		t.Fatalf("사진 두 크기와 녹음 하나: %d", n)
	}
	for _, id := range []string{photo.ID, sound.ID} {
		if code, m := remove(t, a, me, id); code != http.StatusOK || m.Photo != nil || m.Voice != nil {
			t.Fatalf("지우기: %d %+v", code, m)
		}
	}
	if n := files(); n != 0 {
		t.Fatalf("지우면 파일도 지운다: %d", n)
	}
}
