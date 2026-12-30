package core

import (
	"bufio"
	"context"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"thread-of-destiny/server/internal/httpx"
)

func TestChangeLogHidesOwnWrites(t *testing.T) {
	var c changeLog
	now := time.Date(2026, 12, 6, 12, 0, 0, 0, time.UTC)
	c.Bump("couple", "phone", now, AreaPet, AreaGifts)
	c.Bump("couple", "", now, AreaGifts)

	if revs := c.revsFor("couple", "phone", now); revs[AreaPet] != 0 || revs[AreaGifts] != 1 {
		t.Fatalf("쓴 화면에는 자기가 쓴 것을 빼고 알려야 합니다: %v", revs)
	}
	if revs := c.revsFor("couple", "web", now); revs[AreaPet] != 1 || revs[AreaGifts] != 2 {
		t.Fatalf("다른 화면에는 모두 알려야 합니다: %v", revs)
	}
	revs := c.revsFor("other", "phone", now)
	if len(revs) != len(changeAreas) {
		t.Fatalf("바뀐 적 없는 커플에도 모든 영역이 있어야 합니다: %v", revs)
	}
	for area, rev := range revs {
		if rev != 0 {
			t.Fatalf("다른 커플의 %s가 %d입니다", area, rev)
		}
	}
}

func TestChangeLogForgetsIdleClients(t *testing.T) {
	var c changeLog
	now := time.Date(2026, 12, 6, 12, 0, 0, 0, time.UTC)
	c.Bump("couple", "idle", now, AreaDiary)
	c.Bump("couple", "polling", now, AreaDiary)

	// 계속 물어 온 화면은 남기고, 조용하던 화면만 지운다.
	c.revsFor("couple", "polling", now.Add(changeClientTTL))
	later := now.Add(changeClientTTL + time.Hour)
	c.Bump("couple", "new", later, AreaPet)
	if revs := c.revsFor("couple", "polling", later); revs[AreaDiary] != 1 {
		t.Fatalf("계속 물어 온 화면은 자기가 쓴 것을 계속 빼야 합니다: %v", revs)
	}
	if revs := c.revsFor("couple", "idle", later); revs[AreaDiary] != 2 {
		t.Fatalf("지워진 화면은 자기가 쓴 것도 바뀐 것으로 봅니다: %v", revs)
	}

	for i := range changeClientMax * 2 {
		c.Bump("couple", fmt.Sprintf("client-%d", i), later.Add(time.Duration(i)*time.Second), AreaPet)
	}
	if n := len(c.couples["couple"].own); n > changeClientMax {
		t.Fatalf("화면을 %d개까지만 기억해야 하는데 %d개입니다", changeClientMax, n)
	}
}

func TestTouchesBumpsAfterSuccess(t *testing.T) {
	a := &App{Now: time.Now}
	couple := "couple"
	call := func(u User, status int) {
		h := a.Touches(func(w http.ResponseWriter, _ *http.Request) error {
			if status >= http.StatusBadRequest {
				return httpx.Error(status, "실패")
			}
			if status != 0 {
				w.WriteHeader(status)
			}
			return nil
		}, AreaPet)
		r := httptest.NewRequest(http.MethodPost, "/api/pet/care", nil)
		r.Header.Set("X-Client-Id", "phone")
		h.ServeHTTP(httptest.NewRecorder(), r.WithContext(context.WithValue(r.Context(), CtxKey{}, u)))
	}
	pet := func() int64 { return a.Changes.revsFor(couple, "web", a.Now())[AreaPet] }

	call(User{ID: "u1", CoupleID: &couple}, http.StatusConflict)
	call(User{ID: "u1"}, http.StatusOK)
	if pet() != 0 {
		t.Fatalf("실패한 요청과 커플이 없는 사람의 요청은 적지 않아야 합니다: %d", pet())
	}
	call(User{ID: "u1", CoupleID: &couple}, http.StatusNoContent)
	call(User{ID: "u1", CoupleID: &couple}, 0)
	if pet() != 2 {
		t.Fatalf("성공한 요청 두 번을 적어야 합니다: %d", pet())
	}
	if own := a.Changes.revsFor(couple, "phone", a.Now())[AreaPet]; own != 0 {
		t.Fatalf("쓴 화면에는 알리지 않아야 합니다: %d", own)
	}
}

func TestHandleChanges(t *testing.T) {
	started := time.Date(2026, 12, 6, 9, 0, 0, 0, time.UTC)
	a := &App{Now: time.Now, StartedAt: started}
	couple := "couple"
	a.Changes.Bump(couple, "", a.Now(), AreaDiary)

	r := httptest.NewRequest(http.MethodGet, "/api/changes", nil)
	rec := httptest.NewRecorder()
	httpx.Handler(a.HandleChanges).ServeHTTP(rec, r.WithContext(context.WithValue(r.Context(), CtxKey{}, User{ID: "u1", CoupleID: &couple})))

	var res struct {
		Boot int64            `json:"boot"`
		Revs map[string]int64 `json:"revs"`
	}
	if err := json.Unmarshal(rec.Body.Bytes(), &res); err != nil {
		t.Fatal(err)
	}
	if res.Boot != started.UnixMilli() || res.Revs[AreaDiary] != 1 || len(res.Revs) != len(changeAreas) {
		t.Fatalf("boot와 모든 영역의 번호를 돌려줘야 합니다: %+v", res)
	}
}

func TestChangesStreamPushesOthersWrites(t *testing.T) {
	a := &App{Now: time.Now, StartedAt: time.Date(2026, 12, 6, 9, 0, 0, 0, time.UTC)}
	couple := "couple"
	srv := httptest.NewServer(httpx.LogMiddleware(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		httpx.Handler(a.HandleChangesStream).ServeHTTP(w, r.WithContext(context.WithValue(r.Context(), CtxKey{}, User{ID: "u1", CoupleID: &couple})))
	})))
	defer srv.Close()

	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, srv.URL, nil)
	if err != nil {
		t.Fatal(err)
	}
	req.Header.Set("X-Client-Id", "phone")
	res, err := srv.Client().Do(req)
	if err != nil {
		t.Fatal(err)
	}
	defer res.Body.Close()
	if got := res.Header.Get("Content-Type"); got != "text/event-stream" {
		t.Fatalf("Content-Type이 %q입니다", got)
	}
	lines := bufio.NewScanner(res.Body)
	next := func() map[string]int64 {
		t.Helper()
		for lines.Scan() {
			data, ok := strings.CutPrefix(lines.Text(), "data: ")
			if !ok {
				continue
			}
			var event struct {
				Boot int64            `json:"boot"`
				Revs map[string]int64 `json:"revs"`
			}
			if err := json.Unmarshal([]byte(data), &event); err != nil {
				t.Fatal(err)
			}
			if event.Boot != a.StartedAt.UnixMilli() || len(event.Revs) != len(changeAreas) {
				t.Fatalf("boot와 모든 영역의 번호를 보내야 합니다: %+v", event)
			}
			return event.Revs
		}
		t.Fatalf("이벤트를 받기 전에 스트림이 끝났습니다: %v", lines.Err())
		return nil
	}

	if revs := next(); revs[AreaDiary] != 0 {
		t.Fatalf("열자마자 지금 번호를 보내야 합니다: %v", revs)
	}
	// 이 화면이 쓴 것은 알리지 않으므로, 다음에 오는 이벤트는 상대가 쓴 것 하나뿐이다.
	a.Changes.Bump(couple, "phone", a.Now(), AreaPet)
	a.Changes.Bump(couple, "web", a.Now(), AreaDiary)
	if revs := next(); revs[AreaDiary] != 1 || revs[AreaPet] != 0 {
		t.Fatalf("다른 화면이 쓴 것만 알려야 합니다: %v", revs)
	}

	cancel()
	deadline := time.Now().Add(2 * time.Second)
	for {
		a.Changes.mu.Lock()
		left := len(a.Changes.couples[couple].subs)
		a.Changes.mu.Unlock()
		if left == 0 {
			break
		}
		if time.Now().After(deadline) {
			t.Fatalf("연결이 끊겼는데 구독이 %d개 남았습니다", left)
		}
		time.Sleep(10 * time.Millisecond)
	}
}

func TestChangesStreamLimitsPerCouple(t *testing.T) {
	a := &App{Now: time.Now}
	couple := "couple"
	for range changeClientMax {
		if a.Changes.Subscribe(couple, "", "", false) == nil {
			t.Fatal("한도 안에서는 구독돼야 합니다")
		}
	}
	r := httptest.NewRequest(http.MethodGet, "/api/changes/stream", nil)
	rec := httptest.NewRecorder()
	httpx.Handler(a.HandleChangesStream).ServeHTTP(rec, r.WithContext(context.WithValue(r.Context(), CtxKey{}, User{ID: "u1", CoupleID: &couple})))
	if rec.Code != http.StatusTooManyRequests {
		t.Fatalf("스트림이 꽉 찼으면 429여야 하는데 %d입니다", rec.Code)
	}
	if a.Changes.Subscribe("other", "", "", false) == nil {
		t.Fatal("다른 커플은 구독돼야 합니다")
	}
}

func TestChangeLogCountsOpenStreams(t *testing.T) {
	var c changeLog
	// 스트림을 연 적 없이 쓰기만 한 커플은 세지 않는다.
	c.Bump("quiet", "", time.Now(), AreaPet)
	first := c.Subscribe("couple", "phone", "", false)
	c.Subscribe("couple", "web", "", false)
	c.Subscribe("other", "admin", "", false)
	if got := c.Streams(""); got != (StreamSnapshot{Streams: 3, Couples: 2}) {
		t.Fatalf("스트림 3개와 커플 2쌍이어야 합니다: %+v", got)
	}
	if got := c.Streams("admin"); got != (StreamSnapshot{Streams: 2, Couples: 1}) {
		t.Fatalf("묻는 화면과, 그 화면만 열어 둔 커플은 빼야 합니다: %+v", got)
	}
	c.unsubscribe("couple", first)
	if got := c.Streams("admin"); got != (StreamSnapshot{Streams: 1, Couples: 1}) {
		t.Fatalf("닫은 스트림은 빼야 합니다: %+v", got)
	}
}

func TestWorkingUsersFollowTheStream(t *testing.T) {
	a := &App{Now: time.Now}
	couple := "couple"
	if got := a.Changes.WorkingUsers(); got == nil || len(got) != 0 {
		t.Fatalf("아무도 없으면 빈 배열이어야 합니다: %#v", got)
	}
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		httpx.Handler(a.HandleChangesStream).ServeHTTP(w, r.WithContext(context.WithValue(r.Context(), CtxKey{}, User{ID: r.URL.Query().Get("user"), CoupleID: &couple})))
	}))
	defer srv.Close()
	// 첫 번호를 받을 때까지 기다려서, 돌아왔을 때는 구독이 끝나 있다.
	open := func(query string) context.CancelFunc {
		t.Helper()
		ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
		req, err := http.NewRequestWithContext(ctx, http.MethodGet, srv.URL+query, nil)
		if err != nil {
			t.Fatal(err)
		}
		res, err := srv.Client().Do(req)
		if err != nil {
			t.Fatal(err)
		}
		if _, err := io.ReadFull(res.Body, make([]byte, 5)); err != nil {
			t.Fatal(err)
		}
		return func() {
			cancel()
			res.Body.Close()
		}
	}
	closePartner := open("?user=partner")
	defer closePartner()
	closePC := open("?user=me&work=1")
	closePhone := open("?user=me&work=1")
	if got := a.Changes.WorkingUsers(); len(got) != 1 || got[0] != "me" {
		t.Fatalf("업무모드로 연 사람만 한 번씩 있어야 합니다: %v", got)
	}
	closePC()
	closePhone()
	deadline := time.Now().Add(2 * time.Second)
	for len(a.Changes.WorkingUsers()) > 0 {
		if time.Now().After(deadline) {
			t.Fatalf("화면을 닫았는데 아직 업무모드로 봅니다: %v", a.Changes.WorkingUsers())
		}
		time.Sleep(10 * time.Millisecond)
	}
}

func TestChangesStreamEndsWhenServerStops(t *testing.T) {
	a := &App{Now: time.Now, Stopping: make(chan struct{})}
	couple := "couple"
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		httpx.Handler(a.HandleChangesStream).ServeHTTP(w, r.WithContext(context.WithValue(r.Context(), CtxKey{}, User{ID: "u1", CoupleID: &couple})))
	}))
	defer srv.Close()

	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, srv.URL, nil)
	if err != nil {
		t.Fatal(err)
	}
	res, err := srv.Client().Do(req)
	if err != nil {
		t.Fatal(err)
	}
	defer res.Body.Close()
	first := make([]byte, 5)
	if _, err := io.ReadFull(res.Body, first); err != nil || string(first) != "data:" {
		t.Fatalf("열자마자 번호를 보내야 합니다: %q %v", first, err)
	}
	close(a.Stopping)
	if _, err := io.Copy(io.Discard, res.Body); err != nil {
		t.Fatalf("서버를 끄면 스트림이 제 발로 끝나야 합니다: %v", err)
	}
}

func TestChangesStreamCarriesMeet(t *testing.T) {
	a := &App{Now: time.Now, StartedAt: time.Date(2026, 12, 30, 9, 0, 0, 0, time.UTC)}
	couple := "couple"
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		httpx.Handler(a.HandleChangesStream).ServeHTTP(w, r.WithContext(context.WithValue(r.Context(), CtxKey{}, User{ID: "u1", CoupleID: &couple})))
	}))
	defer srv.Close()

	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, srv.URL, nil)
	if err != nil {
		t.Fatal(err)
	}
	res, err := srv.Client().Do(req)
	if err != nil {
		t.Fatal(err)
	}
	defer res.Body.Close()
	lines := bufio.NewScanner(res.Body)
	// 첫 번호가 왔으면 구독이 붙은 것이다.
	for lines.Scan() && !strings.HasPrefix(lines.Text(), "data: ") {
	}

	a.Changes.SendMeet(couple, "u1", []byte(`{"v":"park"}`))
	a.Changes.SendMeet(couple, "u2", []byte(`{"v":"beach"}`))
	a.Changes.SendMeet(couple, "u2", []byte("null"))
	var got []string
	for len(got) < 2 && lines.Scan() {
		if meet, ok := strings.CutPrefix(lines.Text(), "meet: "); ok {
			got = append(got, meet)
		}
	}
	if want := `{"v":"beach"} null`; strings.Join(got, " ") != want {
		t.Fatalf("상대가 보낸 만나기 소식만 차례로 와야 합니다: %q", got)
	}
}

func TestSendMeetDropsOldestWhenBehind(t *testing.T) {
	var c changeLog
	sub := c.Subscribe("couple", "phone", "u1", false)
	for i := range meetBacklog + 3 {
		c.SendMeet("couple", "u2", fmt.Append(nil, i))
	}
	if len(sub.Meet) != meetBacklog {
		t.Fatalf("%d개가 쌓였습니다", len(sub.Meet))
	}
	if got := string(<-sub.Meet); got != "3" {
		t.Fatalf("오래된 것부터 버려야 하는데 맨 앞이 %s입니다", got)
	}
}
