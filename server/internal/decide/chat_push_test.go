package decide

import (
	"context"
	"net/http"
	"slices"
	"testing"
	"time"

	"thread-of-destiny/server/internal/core"
)

// chatRoom은 me가 한 질문에 남긴 말이 partner의 종 목록에 어떻게 쌓이는지 본다.
type chatRoom struct {
	t           *testing.T
	a           *Service
	me, partner core.User
	q           questionDetail
}

func newChatRoom(t *testing.T) chatRoom {
	t.Helper()
	a := newDBApp(t)
	me, partner := newTestCouple(t, a)
	_, q := call(t, a.HandleCreateQuestion, me, http.MethodPost, "", `{"title":"저녁","kind":"text","mode":"together"}`)
	a.Notifying.Wait()
	return chatRoom{t: t, a: a, me: me, partner: partner, q: q}
}

// say는 보낸 말의 id를 준다.
func (c chatRoom) say(text string) string {
	c.t.Helper()
	code, d := call(c.t, c.a.HandleAddQuestionMessage, c.me, http.MethodPost, c.q.ID, `{"body":"`+text+`"}`)
	if code != http.StatusOK {
		c.t.Fatalf("대화: %d", code)
	}
	c.a.Notifying.Wait()
	return d.Messages[len(d.Messages)-1].ID
}

func (c chatRoom) remove(messageID string) {
	c.t.Helper()
	path := map[string]string{"id": c.q.ID, "messageId": messageID}
	if code, _ := callPath(c.t, c.a.HandleDeleteQuestionMessage, c.me, http.MethodDelete, path, ""); code != http.StatusOK {
		c.t.Fatalf("지우기: %d", code)
	}
}

func (c chatRoom) read() {
	c.t.Helper()
	if code, _ := call(c.t, c.a.HandleReadQuestion, c.partner, http.MethodPost, c.q.ID, ""); code != http.StatusOK {
		c.t.Fatalf("읽음: %d", code)
	}
}

// otherNews는 대화가 아닌 소식을 맨 위에 남긴다.
func (c chatRoom) otherNews() {
	c.t.Helper()
	call(c.t, c.a.HandleCreateQuestion, c.me, http.MethodPost, "", `{"title":"여행","kind":"text","mode":"together"}`)
	c.a.Notifying.Wait()
}

func (c chatRoom) note(body, messageID string) string {
	return body + " " + chatPath(c.q.ID, messageID)
}

func (c chatRoom) expect(why string, want ...string) {
	c.t.Helper()
	var got []string
	if err := c.a.DB.QueryRow(context.Background(), `select coalesce(array_agg(body || ' ' || path order by created_at), '{}') from inbox_items where user_id = $1 and kind = $2`,
		c.partner.ID, core.PushChat).Scan(&got); err != nil {
		c.t.Fatal(err)
	}
	if !slices.Equal(got, want) {
		c.t.Fatalf("%s: %q, want %q", why, got, want)
	}
}

func (c chatRoom) lastReceivedAt() (at time.Time) {
	c.t.Helper()
	if err := c.a.DB.QueryRow(context.Background(), `select max(created_at) from inbox_items where user_id = $1 and kind = $2`, c.partner.ID, core.PushChat).Scan(&at); err != nil {
		c.t.Fatal(err)
	}
	return at
}

func TestUnreadChatSharesOneNote(t *testing.T) {
	c := newChatRoom(t)
	first := c.say("뭐 먹지")
	c.expect("첫 말은 그대로 알린다", c.note("뭐 먹지", first))
	c.say("파스타?")
	c.otherNews()
	c.say("초밥도 좋아")
	c.expect("읽기 전에는 사이에 다른 소식이 와도 한 줄에 모으고 안 읽은 첫 말로 간다", c.note("새 대화 3개 · 초밥도 좋아", first))

	c.read()
	again := c.say("그럼 초밥")
	c.expect("바로 이어 읽는 동안에는 맨 위 줄을 고친다", c.note("그럼 초밥", again))

	c.read()
	c.otherNews()
	later := c.say("몇 시?")
	c.expect("읽은 뒤 다른 소식이 왔으면 새 줄로 남긴다", c.note("그럼 초밥", again), c.note("몇 시?", later))
}

func TestDeletedChatIsTakenOutOfNote(t *testing.T) {
	c := newChatRoom(t)
	first, second, third := c.say("뭐 먹지"), c.say("파스타?"), c.say("초밥도 좋아")
	receivedAt := c.lastReceivedAt()
	c.remove(third)
	c.expect("마지막 말을 지우면 그 앞의 말을 보여 준다", c.note("새 대화 2개 · 파스타?", first))
	c.remove(first)
	c.expect("첫 말을 지우면 남은 첫 말로 간다", c.note("파스타?", second))
	if at := c.lastReceivedAt(); !at.Equal(receivedAt) {
		t.Fatalf("지운 것이 새 소식으로 뜨지 않게 받은 때는 그대로 둔다: %s, want %s", at, receivedAt)
	}
	fourth := c.say("그럼 초밥")
	c.expect("지운 말은 새 대화로 세지 않는다", c.note("새 대화 2개 · 그럼 초밥", second))

	c.read()
	c.otherNews()
	fifth := c.say("몇 시?")
	c.remove(fourth)
	c.expect("읽은 말을 지우면 그 말을 알린 줄만 고친다", c.note("파스타?", second), c.note("몇 시?", fifth))
	c.remove(fifth)
	c.expect("남은 말이 없으면 줄을 뺀다", c.note("파스타?", second))

	setQuiet(t, c.a, c.me, true)
	c.say("몰래 하는 말")
	c.remove(second)
	c.expect("살금살금 모드로 보낸 말은 지운 자리에도 나오지 않는다")
}

func TestChatRingsOncePerRun(t *testing.T) {
	c := newChatRoom(t)
	ctx := context.Background()
	say := func() core.PushNote {
		t.Helper()
		note, err := saveMessage(ctx, c.a.DB, c.me, c.q, "안녕")
		if err != nil {
			t.Fatal(err)
		}
		return note
	}
	if note := say(); note.Silent || note.Replaces != "chat-"+c.q.ID {
		t.Fatalf("첫 말은 소리를 낸다: %+v", note)
	}
	if note := say(); !note.Silent {
		t.Fatal("이어 보낸 말은 앞 알림의 내용만 바꾼다")
	}
	if _, err := c.a.DB.Exec(ctx, `update question_messages set created_at = created_at - interval '2 minutes'`); err != nil {
		t.Fatal(err)
	}
	if note := say(); note.Silent || note.Body != "새 대화 3개 · 안녕" {
		t.Fatalf("쉬었다 보낸 말은 다시 소리를 낸다: %+v", note)
	}
}
