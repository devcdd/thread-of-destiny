package schedule

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"slices"
	"strings"
	"testing"

	"thread-of-destiny/server/internal/core"
	"thread-of-destiny/server/internal/httpx"
)

func feedRequest(t *testing.T, a *Service, u core.User, method string, h httpx.Handler) calendarFeeds {
	t.Helper()
	r := httptest.NewRequest(method, "/api/schedules/feed", nil)
	r = r.WithContext(context.WithValue(r.Context(), core.CtxKey{}, u))
	rec := httptest.NewRecorder()
	h.ServeHTTP(rec, r)
	var feeds calendarFeeds
	if err := json.Unmarshal(rec.Body.Bytes(), &feeds); err != nil || rec.Code != http.StatusOK {
		t.Fatalf("구독 주소: %d %s", rec.Code, rec.Body)
	}
	return feeds
}

// fetchFeed는 구독 주소에서 파일 이름만 떼어 받아 온다. 못 받으면 빈 글과 상태 코드를 준다.
func fetchFeed(a *Service, url string) (int, string) {
	r := httptest.NewRequest(http.MethodGet, "/api/feed/x", nil)
	r.SetPathValue("file", url[strings.LastIndex(url, "/")+1:])
	rec := httptest.NewRecorder()
	httpx.Handler(a.HandleFeed).ServeHTTP(rec, r)
	return rec.Code, strings.ReplaceAll(rec.Body.String(), "\r\n ", "")
}

func TestSplitCalendarFeeds(t *testing.T) {
	a := newDBApp(t)
	me, partner := newTestCouple(t, a)
	stranger, _ := newTestCouple(t, a)
	for _, c := range []struct {
		u    core.User
		body string
	}{
		{me, `{"title":"내 운동","startsOn":"2026-12-24"}`},
		{partner, `{"title":"상대 회식","startsOn":"2026-12-24"}`},
		{me, `{"title":"우리 저녁","startsOn":"2026-12-24","together":true}`},
	} {
		if code, _ := scheduleRequest(t, a, c.u, http.MethodPost, "", c.body); code != http.StatusCreated {
			t.Fatal(code)
		}
	}

	if feeds := feedRequest(t, a, me, http.MethodGet, a.HandleGetFeed); feeds.URL != nil || feeds.Feeds != nil {
		t.Fatalf("만들기 전에는 주소가 없어야 한다: %+v", feeds)
	}
	mine := feedRequest(t, a, me, http.MethodPost, a.HandleRenewFeed)
	theirs := feedRequest(t, a, partner, http.MethodGet, a.HandleGetFeed)
	if mine.Feeds == nil || mine.Feeds.Partner == nil || *mine.Feeds.Partner != theirs.Feeds.Mine || mine.Feeds.Mine != *theirs.Feeds.Partner || mine.Feeds.Together != theirs.Feeds.Together {
		t.Fatalf("두 사람에게 내 일정과 상대 일정 주소가 서로 엇갈려 보여야 한다: %+v %+v", mine.Feeds, theirs.Feeds)
	}

	for _, c := range []struct {
		name, url string
		want      []string
		not       []string
	}{
		{"전체", *mine.URL, []string{"내 운동", "상대 회식", "우리 저녁", "anniversary-"}, nil},
		{"내 일정", mine.Feeds.Mine, []string{"내 운동"}, []string{"상대 회식", "우리 저녁", "anniversary-"}},
		{"상대 일정", *mine.Feeds.Partner, []string{"상대 회식"}, []string{"내 운동", "우리 저녁", "anniversary-"}},
		{"함께하는 일정", mine.Feeds.Together, []string{"우리 저녁", "anniversary-", "X-WR-CALNAME:운명의 실 함께"}, []string{"내 운동", "상대 회식"}},
	} {
		code, body := fetchFeed(a, c.url)
		if code != http.StatusOK {
			t.Fatalf("%s 주소를 받지 못했다: %d", c.name, code)
		}
		for _, want := range c.want {
			if !strings.Contains(body, want) {
				t.Errorf("%s 주소에 %q가 없다", c.name, want)
			}
		}
		for _, not := range c.not {
			if strings.Contains(body, not) {
				t.Errorf("%s 주소에 %q가 들어갔다", c.name, not)
			}
		}
	}

	if code, _ := fetchFeed(a, strings.Replace(mine.Feeds.Mine, me.ID, stranger.ID, 1)); code != http.StatusNotFound {
		t.Fatalf("다른 커플 사람의 일정은 줄 수 없어야 한다: %d", code)
	}
	feedRequest(t, a, me, http.MethodPost, a.HandleRenewFeed)
	if code, _ := fetchFeed(a, mine.Feeds.Together); code != http.StatusNotFound {
		t.Fatalf("주소를 새로 만들면 나눈 주소도 막혀야 한다: %d", code)
	}
}

func TestCalendarFeedChangeIsNotified(t *testing.T) {
	a := newDBApp(t)
	me, partner := newTestCouple(t, a)
	feedNotes := func(u core.User) []string {
		t.Helper()
		var got []string
		for _, note := range scheduleNotes(t, a, u) {
			title, _, _ := strings.Cut(note, ": ")
			got = append(got, title)
		}
		return got
	}

	feedRequest(t, a, me, http.MethodDelete, a.HandleDeleteFeed)
	feedRequest(t, a, me, http.MethodPost, a.HandleRenewFeed)
	if got := feedNotes(partner); len(got) != 0 {
		t.Fatalf("막힌 주소가 없으면 알리지 않는다: %v", got)
	}
	feedRequest(t, a, me, http.MethodPost, a.HandleRenewFeed)
	if got := feedNotes(partner); !slices.Equal(got, []string{"테스트님이 캘린더 구독 주소를 바꿨어요"}) {
		t.Fatalf("쓰던 주소가 막히면 알려야 한다: %v", got)
	}
	feedRequest(t, a, partner, http.MethodDelete, a.HandleDeleteFeed)
	if got := feedNotes(me); !slices.Equal(got, []string{"테스트님이 캘린더 구독 주소를 없앴어요"}) {
		t.Fatalf("주소를 없애도 알려야 한다: %v", got)
	}
	if feeds := feedRequest(t, a, me, http.MethodGet, a.HandleGetFeed); feeds.URL != nil {
		t.Fatalf("없앤 주소가 남았다: %+v", feeds)
	}
}
