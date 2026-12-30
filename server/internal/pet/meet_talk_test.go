package pet

import (
	"context"
	"fmt"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"thread-of-destiny/server/internal/core"
	"thread-of-destiny/server/internal/httpx"
)

type meetTalkList struct {
	Talks   []meetTalk `json:"talks"`
	HasMore bool       `json:"hasMore"`
}

func listTalks(t *testing.T, a *Service, u core.User, query string) meetTalkList {
	t.Helper()
	r := httptest.NewRequest(http.MethodGet, "/"+query, nil)
	r = r.WithContext(context.WithValue(r.Context(), core.CtxKey{}, u))
	rec := httptest.NewRecorder()
	httpx.Handler(a.HandleListMeetTalks).ServeHTTP(rec, r)
	return decodeOK[meetTalkList](t, rec)
}

func talkID(n int) string { return fmt.Sprintf("00000000-0000-4000-8000-%012d", n) }

func talkBody(n int, text string) string { return fmt.Sprintf(`{"id":%q,"body":%q}`, talkID(n), text) }

func TestMeetTalksStayInOrderForBoth(t *testing.T) {
	a := newDBApp(t)
	me, you := newTestCouple(t, a)
	if got := listTalks(t, a, me, ""); len(got.Talks) != 0 || got.HasMore {
		t.Fatalf("아직 나눈 말이 없어야 합니다: %+v", got)
	}
	decodeOK[meetTalk](t, call(a.HandleSendMeetTalk, me, talkBody(1, "  안녕!  ")))
	decodeOK[meetTalk](t, call(a.HandleSendMeetTalk, you, talkBody(2, "보고 싶었어")))
	// 답을 못 받은 화면이 같은 말을 다시 보내도 한 번만 남는다.
	again := decodeOK[meetTalk](t, call(a.HandleSendMeetTalk, me, talkBody(1, "안녕!")))
	for _, u := range []core.User{me, you} {
		got := listTalks(t, a, u, "").Talks
		if len(got) != 2 || got[0].Body != "안녕!" || got[0].AuthorID != me.ID || got[0].ID != again.ID || got[1].Body != "보고 싶었어" || got[1].AuthorID != you.ID {
			t.Fatalf("%s가 보는 대화가 다릅니다: %+v", u.Nickname, got)
		}
	}
}

func TestMeetTalksPageBackwards(t *testing.T) {
	a := newDBApp(t)
	me, _ := newTestCouple(t, a)
	for i := range meetTalkPage + 3 {
		decodeOK[meetTalk](t, call(a.HandleSendMeetTalk, me, talkBody(i, fmt.Sprint(i))))
	}
	latest := listTalks(t, a, me, "")
	if len(latest.Talks) != meetTalkPage || !latest.HasMore || latest.Talks[0].Body != "3" {
		t.Fatalf("최근 한 쪽이 아닙니다: %d개, 더 있음 %v, 첫 말 %q", len(latest.Talks), latest.HasMore, latest.Talks[0].Body)
	}
	older := listTalks(t, a, me, fmt.Sprintf("?before=%d", latest.Talks[0].Seq))
	if len(older.Talks) != 3 || older.HasMore || older.Talks[0].Body != "0" || older.Talks[2].Body != "2" {
		t.Fatalf("앞선 말이 다릅니다: %+v", older)
	}
}

func TestMeetTalkRejectsBadInput(t *testing.T) {
	a := newDBApp(t)
	me, you := newTestCouple(t, a)
	for name, body := range map[string]string{
		"빈 말":    talkBody(1, "   "),
		"너무 긴 말": talkBody(1, strings.Repeat("가", meetTalkMaxRunes+1)),
		"잘못된 id": `{"id":"1","body":"안녕"}`,
	} {
		if rec := call(a.HandleSendMeetTalk, me, body); rec.Code != http.StatusBadRequest {
			t.Errorf("%s: %d %s", name, rec.Code, rec.Body)
		}
	}
	decodeOK[meetTalk](t, call(a.HandleSendMeetTalk, me, talkBody(1, "내 말")))
	if rec := call(a.HandleSendMeetTalk, you, talkBody(1, "상대 말")); rec.Code != http.StatusConflict {
		t.Fatalf("남의 말과 같은 id를 받았습니다: %d %s", rec.Code, rec.Body)
	}
}

func TestMeetTalksGoWithCouple(t *testing.T) {
	a := newDBApp(t)
	me, _ := newTestCouple(t, a)
	decodeOK[meetTalk](t, call(a.HandleSendMeetTalk, me, talkBody(1, "안녕")))
	ctx := context.Background()
	if _, err := a.DB.Exec(ctx, `delete from couples where id = $1`, me.CoupleID); err != nil {
		t.Fatal(err)
	}
	var left int
	if err := a.DB.QueryRow(ctx, `select count(*) from meet_talks`).Scan(&left); err != nil || left != 0 {
		t.Fatalf("연결을 끊은 뒤에 대화가 남았습니다: %d %v", left, err)
	}
}
