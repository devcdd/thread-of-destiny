package pet

import (
	"context"
	"fmt"
	"net/http"
	"net/http/httptest"
	"slices"
	"strings"
	"sync"
	"testing"
	"time"

	"thread-of-destiny/server/internal/core"
	"thread-of-destiny/server/internal/httpx"
)

type keepsakeList struct {
	Items   []meetKeepsake `json:"items"`
	HasMore bool           `json:"hasMore"`
}

// callAt은 경로에 값을 넣어 부른 요청의 응답이다.
func callAt(h httpx.Handler, u core.User, name, value, query string) *httptest.ResponseRecorder {
	r := httptest.NewRequest(http.MethodPost, "/"+query, nil)
	r.SetPathValue(name, value)
	r = r.WithContext(context.WithValue(r.Context(), core.CtxKey{}, u))
	rec := httptest.NewRecorder()
	h.ServeHTTP(rec, r)
	return rec
}

func listKeepsakes(t *testing.T, a *Service, u core.User, kind, query string) keepsakeList {
	t.Helper()
	return decodeOK[keepsakeList](t, callAt(a.HandleListKeepsakes, u, "kind", kind, query))
}

func countKeepsakes(t *testing.T, a *Service, u core.User) keepsakeCounts {
	t.Helper()
	return decodeOK[keepsakeCounts](t, call(a.HandleCountKeepsakes, u, ""))
}

func keepsakeBody(n int, kind, text string) string {
	return fmt.Sprintf(`{"id":%q,"kind":%q,"body":%q}`, talkID(n), kind, text)
}

func leave(t *testing.T, a *Service, u core.User, n int, kind, text string) meetKeepsake {
	t.Helper()
	return decodeOK[meetKeepsake](t, call(a.HandleAddKeepsake, u, keepsakeBody(n, kind, text)))
}

func textsOf(items []meetKeepsake) []string {
	var bodies []string
	for _, item := range items {
		if item.Body == nil {
			bodies = append(bodies, "(안 읽음)")
		} else {
			bodies = append(bodies, *item.Body)
		}
	}
	return bodies
}

func TestKeepsakesAreSharedNewestFirst(t *testing.T) {
	a := newDBApp(t)
	me, you := newTestCouple(t, a)
	if got := listKeepsakes(t, a, me, "wish", ""); got.Items == nil || len(got.Items) != 0 || got.HasMore {
		t.Fatalf("아직 남긴 것이 없어야 합니다: %+v", got)
	}
	if got := countKeepsakes(t, a, me); got.Wish.Hung == nil || got.Wish.Count+got.Lock.Count+got.Letter.Count+got.Letter.Unread != 0 {
		t.Fatalf("아직 남긴 것이 없어야 합니다: %+v", got)
	}
	leave(t, a, me, 1, "wish", "  오래오래\n같이   있기 ")
	leave(t, a, you, 2, "wish", "여행 가기")
	leave(t, a, me, 3, "lock", "우리")
	// 답을 못 받은 화면이 같은 글을 다시 보내도 한 번만 남는다.
	if again := leave(t, a, me, 1, "wish", "오래오래 같이 있기"); again.Body == nil || *again.Body != "오래오래 같이 있기" {
		t.Fatalf("줄바꿈과 겹친 빈칸이 한 칸으로 줄지 않았습니다: %v", textsOf([]meetKeepsake{again}))
	}
	for u, mine := range map[*core.User][]bool{&me: {false, true}, &you: {true, false}} {
		got := listKeepsakes(t, a, *u, "wish", "").Items
		if !slices.Equal(textsOf(got), []string{"여행 가기", "오래오래 같이 있기"}) || got[0].Mine != mine[0] || got[1].Mine != mine[1] {
			t.Errorf("%s가 보는 소원 쪽지가 다릅니다: %+v", u.Nickname, got)
		}
		counts := countKeepsakes(t, a, *u)
		if counts.Wish.Count != 2 || !slices.Equal(counts.Wish.Hung, []string{talkID(2), talkID(1)}) || counts.Lock.Count != 1 || counts.Letter.Count != 0 {
			t.Errorf("%s가 보는 수가 다릅니다: %+v", u.Nickname, counts)
		}
	}
}

func TestKeepsakesPageAndDrawOnlyTheLatest(t *testing.T) {
	a := newDBApp(t)
	me, _ := newTestCouple(t, a)
	total := keepsakePage + 3
	if _, err := a.DB.Exec(context.Background(), `insert into meet_keepsakes (id, couple_id, user_id, kind, body, created_at)
		select ('00000000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid, $1, $2, 'lock', n::text, now() from generate_series(1, $3::int) n`, me.CoupleID, me.ID, total); err != nil {
		t.Fatal(err)
	}
	latest := listKeepsakes(t, a, me, "lock", "")
	if len(latest.Items) != keepsakePage || !latest.HasMore || *latest.Items[0].Body != fmt.Sprint(total) {
		t.Fatalf("최근 한 쪽이 아닙니다: %d개, 더 있음 %v", len(latest.Items), latest.HasMore)
	}
	older := listKeepsakes(t, a, me, "lock", fmt.Sprintf("?before=%d", latest.Items[keepsakePage-1].Seq))
	if !slices.Equal(textsOf(older.Items), []string{"3", "2", "1"}) || older.HasMore {
		t.Fatalf("앞선 글이 다릅니다: %+v", older)
	}
	counts := countKeepsakes(t, a, me)
	if counts.Lock.Count != total || len(counts.Lock.Hung) != keepsakesShown || counts.Lock.Hung[0] != talkID(total) {
		t.Fatalf("그릴 것이 최근 것부터가 아닙니다: %+v", counts.Lock)
	}
}

func TestKeepsakeRejectsBadInput(t *testing.T) {
	a := newDBApp(t)
	me, you := newTestCouple(t, a)
	for name, body := range map[string]string{
		"빈 글":      keepsakeBody(1, "wish", " \n "),
		"모르는 종류":   keepsakeBody(1, "poem", "안녕"),
		"잘못된 id":   `{"id":"1","kind":"wish","body":"안녕"}`,
		"종류가 없는 글": `{"id":"` + talkID(1) + `","body":"안녕"}`,
	} {
		if rec := call(a.HandleAddKeepsake, me, body); rec.Code != http.StatusBadRequest {
			t.Errorf("%s: %d %s", name, rec.Code, rec.Body)
		}
	}
	n := 10
	for kind, rule := range keepsakeKinds {
		n++
		if rec := call(a.HandleAddKeepsake, me, keepsakeBody(n, kind, strings.Repeat("가", rule.maxRunes+1))); rec.Code != http.StatusBadRequest {
			t.Errorf("%s: %d자를 받았습니다: %d %s", kind, rule.maxRunes+1, rec.Code, rec.Body)
		}
		// 제한에 꼭 맞는 글은 글자마다 4바이트여도 요청 크기에 걸리지 않는다.
		leave(t, a, me, n, kind, strings.Repeat("💕", rule.maxRunes))
	}
	leave(t, a, me, 1, "wish", "내 글")
	if rec := call(a.HandleAddKeepsake, you, keepsakeBody(1, "wish", "상대 글")); rec.Code != http.StatusConflict {
		t.Fatalf("남의 글과 같은 id를 받았습니다: %d %s", rec.Code, rec.Body)
	}
	if rec := callAt(a.HandleListKeepsakes, me, "kind", "poem", ""); rec.Code != http.StatusNotFound {
		t.Fatalf("모르는 종류의 목록을 줬습니다: %d %s", rec.Code, rec.Body)
	}
}

func TestKeepsakeDailyLimit(t *testing.T) {
	a := newDBApp(t)
	me, you := newTestCouple(t, a)
	now := time.Date(2027, 1, 1, 23, 59, 0, 0, core.KST)
	a.Now = func() time.Time { return now }
	daily := keepsakeKinds[letterKind].daily
	// 두 기기에서 한꺼번에 보내도 하루치만 남는다.
	var wg sync.WaitGroup
	var mu sync.Mutex
	codes := map[int]int{}
	for n := range daily + 3 {
		wg.Go(func() {
			rec := call(a.HandleAddKeepsake, me, keepsakeBody(n, letterKind, "편지"))
			mu.Lock()
			defer mu.Unlock()
			codes[rec.Code]++
		})
	}
	wg.Wait()
	if codes[http.StatusOK] != daily || codes[http.StatusTooManyRequests] != 3 {
		t.Fatalf("하루에 %d통만 남아야 합니다: %v", daily, codes)
	}
	// 지워도 다시 쓸 수 있는 수가 늘지 않는다.
	sent := listKeepsakes(t, a, me, letterKind, "").Items
	if len(sent) != daily {
		t.Fatalf("남은 편지가 %d통입니다", len(sent))
	}
	if rec := callAt(a.HandleDeleteKeepsake, me, "id", sent[0].ID, ""); rec.Code != http.StatusNoContent {
		t.Fatalf("%d %s", rec.Code, rec.Body)
	}
	rec := call(a.HandleAddKeepsake, me, keepsakeBody(50, letterKind, "편지"))
	if rec.Code != http.StatusTooManyRequests || rec.Header().Get("Retry-After") != "60" {
		t.Fatalf("지운 뒤에 더 보냈습니다: %d %q %s", rec.Code, rec.Header().Get("Retry-After"), rec.Body)
	}
	// 이미 남은 글을 다시 보낸 것은 막지 않는다.
	leave(t, a, me, indexOfID(t, sent[1].ID), letterKind, "편지")
	// 다른 종류와 상대는 따로 센다.
	leave(t, a, me, 60, "wish", "소원")
	leave(t, a, you, 61, letterKind, "답장")
	a.Notifying.Wait() // 뒤에서 도는 편지 알림도 a.Now를 읽는다
	now = now.Add(time.Minute)
	leave(t, a, me, 62, letterKind, "다음 날 편지")
}

func indexOfID(t *testing.T, id string) int {
	t.Helper()
	var n int
	if _, err := fmt.Sscanf(id[len(id)-12:], "%d", &n); err != nil {
		t.Fatal(err)
	}
	return n
}

// 자정 앞에 보낸 글이 자정 뒤에 남긴 글보다 늦게 처리되면 오늘 수로 센다. 날짜를 되돌리면 오늘 센 수가 사라진다.
func TestLateKeepsakeCountsForToday(t *testing.T) {
	a := newDBApp(t)
	me, _ := newTestCouple(t, a)
	midnight := time.Date(2027, 1, 2, 0, 0, 0, 0, core.KST)
	now := midnight.Add(-time.Millisecond)
	a.Now = func() time.Time { return now }
	if _, err := a.DB.Exec(context.Background(), `insert into meet_keepsake_days (user_id, kind, day, count) values ($1, 'wish', '2027-01-02', $2)`, me.ID, keepsakeKinds["wish"].daily-1); err != nil {
		t.Fatal(err)
	}
	leave(t, a, me, 1, "wish", "소원")
	for _, at := range []time.Time{now, midnight} {
		now = at
		if rec := call(a.HandleAddKeepsake, me, keepsakeBody(2, "wish", "소원")); rec.Code != http.StatusTooManyRequests {
			t.Fatalf("%v: 오늘 남길 수를 넘겼습니다: %d %s", at, rec.Code, rec.Body)
		}
	}
}

func TestOnlyTheWriterDeletes(t *testing.T) {
	a := newDBApp(t)
	me, you := newTestCouple(t, a)
	n := 0
	for kind := range keepsakeKinds {
		n++
		leave(t, a, me, n, kind, "내 글")
		for _, id := range []string{talkID(n), talkID(99), "1"} {
			if rec := callAt(a.HandleDeleteKeepsake, you, "id", id, ""); rec.Code != http.StatusNotFound {
				t.Errorf("%s: 상대가 %s를 지우려 했는데 %d %s", kind, id, rec.Code, rec.Body)
			}
		}
		if got := listKeepsakes(t, a, me, kind, "").Items; len(got) != 1 {
			t.Errorf("%s: 상대가 지웠습니다: %+v", kind, got)
		}
		if rec := callAt(a.HandleDeleteKeepsake, me, "id", talkID(n), ""); rec.Code != http.StatusNoContent {
			t.Errorf("%s: %d %s", kind, rec.Code, rec.Body)
		}
		if got := listKeepsakes(t, a, you, kind, "").Items; len(got) != 0 {
			t.Errorf("%s: 지운 글이 상대에게 남았습니다: %+v", kind, got)
		}
	}
}

func TestLetterStaysClosedUntilRead(t *testing.T) {
	a := newDBApp(t)
	me, you := newTestCouple(t, a)
	now := time.Date(2027, 1, 1, 12, 0, 0, 0, time.UTC)
	a.Now = func() time.Time { return now }
	leave(t, a, me, 1, letterKind, "안녕.\n\n보고 싶어")
	leave(t, a, me, 2, "wish", "소원")
	sent := listKeepsakes(t, a, me, letterKind, "").Items[0]
	if *sent.Body != "안녕.\n\n보고 싶어" || sent.ReadAt != nil {
		t.Fatalf("보낸 사람이 보는 편지가 다릅니다: %+v", sent)
	}
	got := listKeepsakes(t, a, you, letterKind, "").Items[0]
	if got.Body != nil || got.ReadAt != nil || countKeepsakes(t, a, you).Letter.Unread != 1 || countKeepsakes(t, a, me).Letter.Unread != 0 {
		t.Fatalf("열어 보기 전에는 내용이 오지 않아야 합니다: %+v", got)
	}
	// 보낸 사람이 열거나 쪽지를 여는 요청은 받지 않는다.
	for id, u := range map[string]core.User{talkID(1): me, talkID(2): you, talkID(9): you, "1": you} {
		if rec := callAt(a.HandleReadLetter, u, "id", id, ""); rec.Code != http.StatusNotFound {
			t.Errorf("%s: %d %s", id, rec.Code, rec.Body)
		}
	}
	read := decodeOK[meetKeepsake](t, callAt(a.HandleReadLetter, you, "id", talkID(1), ""))
	if *read.Body != "안녕.\n\n보고 싶어" || read.ReadAt == nil || !read.ReadAt.Equal(now) {
		t.Fatalf("연 편지가 다릅니다: %+v", read)
	}
	first := now
	a.Notifying.Wait() // 뒤에서 도는 편지 알림도 a.Now를 읽는다
	now = now.Add(time.Hour)
	decodeOK[meetKeepsake](t, callAt(a.HandleReadLetter, you, "id", talkID(1), ""))
	if sent := listKeepsakes(t, a, me, letterKind, "").Items[0]; sent.ReadAt == nil || !sent.ReadAt.Equal(first) {
		t.Fatalf("처음 읽은 때가 남아야 합니다: %+v", sent)
	}
	if got := countKeepsakes(t, a, you).Letter; got.Count != 1 || got.Unread != 0 {
		t.Fatalf("읽은 편지를 안 읽은 것으로 셌습니다: %+v", got)
	}
}

func TestOnlyLettersNotifyAndHideTheText(t *testing.T) {
	a := newDBApp(t)
	me, you := newTestCouple(t, a)
	leave(t, a, me, 1, "wish", "비밀 소원")
	leave(t, a, me, 2, "lock", "비밀 약속")
	if got := inboxOf(t, a, you.ID); len(got) != 0 {
		t.Fatalf("쪽지와 자물쇠를 알렸습니다: %+v", got)
	}
	leave(t, a, me, 3, letterKind, "비밀 편지")
	leave(t, a, me, 3, letterKind, "비밀 편지")
	want := testNote{core.PushPet, me.Nickname + "님이 편지를 보냈어요. 동네 우체통에 들어 있어요", "/gifts/pet/meet?at=village"}
	if got := inboxOf(t, a, you.ID); len(got) != 1 || got[0] != want {
		t.Fatalf("상대의 종 목록이 %+v입니다. %+v이어야 합니다", got, want)
	}
	// 동네에 같이 있으면 우체통에 들어오는 것을 보고 있어서 알리지 않고, 다른 장소에 있으면 알린다.
	stand := func(u core.User, venue string) {
		if rec := call(a.HandleMeetBeat, u, `{"v":"`+venue+`","x":100,"g":700}`); rec.Code != http.StatusOK {
			t.Fatalf("%d %s", rec.Code, rec.Body)
		}
	}
	stand(me, "village")
	stand(you, "village")
	leave(t, a, me, 4, letterKind, "같이 있을 때")
	if got := inboxOf(t, a, you.ID); len(got) != 1 {
		t.Fatalf("같이 있는 상대에게 알렸습니다: %+v", got)
	}
	stand(you, "park")
	leave(t, a, me, 5, letterKind, "공원에 있을 때")
	if got := inboxOf(t, a, you.ID); len(got) != 2 {
		t.Fatalf("다른 장소에 있는 상대에게 알리지 않았습니다: %+v", got)
	}
}

func TestKeepsakeCountsTheTaskOnce(t *testing.T) {
	for name, kind := range keepsakeKinds {
		a := newDBApp(t)
		me, _ := newTestCouple(t, a)
		spot := toyTasks[slices.IndexFunc(toyTasks, func(s taskSpot) bool { return s.venue == kind.venue })]
		if !slices.ContainsFunc(spot.toys, func(toys []string) bool { return slices.Contains(toys, kind.toy) }) {
			t.Errorf("%s에 %s가 없습니다", kind.venue, kind.toy)
		}
		fixTasks(a, careTasks[0], petTask{Kind: taskToy, Venue: kind.venue, Toy: kind.toy, Goal: 1, toys: []string{kind.toy}}, otherTasks[0])
		type answer struct{ Task *taskNews }
		write := func(n int) *taskNews {
			return decodeOK[answer](t, call(a.HandleAddKeepsake, me, keepsakeBody(n, name, "글"))).Task
		}
		if got := write(1); got == nil || got.Done == nil || got.Done.Toy != kind.toy || got.Earned != taskPoints {
			t.Fatalf("%s: 글을 남겼는데 할 일이 끝나지 않았습니다: %+v", name, got)
		}
		if again, next := write(1), write(2); again != nil || next != nil {
			t.Fatalf("%s: 끝난 할 일을 또 셌습니다: %+v %+v", name, again, next)
		}
		// 새로 고치지 않은 예전 화면이 놀 것을 썼다고 알려도 더 주지 않는다.
		tell(t, a, me, `{"kind":"toy","venue":"`+kind.venue+`","toy":"`+kind.toy+`"}`)
		if rows, points := earnedOf(t, a, me.ID); rows != 1 || points != taskPoints {
			t.Fatalf("%s: 보상이 한 번만 나가야 합니다: %d줄 %d개", name, rows, points)
		}
	}
}

func TestKeepsakesGoWithCoupleAndPerson(t *testing.T) {
	ctx := context.Background()
	for name, remove := range map[string]string{"연결을 끊은": `delete from couples where id = $1`, "둘 다 탈퇴한": `delete from users where couple_id = $1`} {
		a := newDBApp(t)
		me, you := newTestCouple(t, a)
		leave(t, a, me, 1, "wish", "소원")
		leave(t, a, you, 2, letterKind, "편지")
		if _, err := a.DB.Exec(ctx, remove, me.CoupleID); err != nil {
			t.Fatal(err)
		}
		var left int
		if err := a.DB.QueryRow(ctx, `select count(*) from meet_keepsakes`).Scan(&left); err != nil || left != 0 {
			t.Errorf("%s 뒤에 글이 남았습니다: %d %v", name, left, err)
		}
	}
}
