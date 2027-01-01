package pet

import (
	"context"
	"encoding/json"
	"fmt"
	"net/http"
	"net/http/httptest"
	"slices"
	"strings"
	"testing"
	"time"

	"thread-of-destiny/server/internal/core"
	"thread-of-destiny/server/internal/httpx"
	"thread-of-destiny/server/internal/ratelimit"
)

// newMeetApp은 DB 없이 만나기 자리만 주고받는 Service를 만든다. now를 바꿔 시간을 흘린다.
func newMeetApp(now *time.Time) *Service {
	// 끝난 판이 그날의 할 일이거나 배지의 진행도를 적으면 DB를 찾는다.
	return &Service{App: &core.App{Now: func() time.Time { return *now }}, pickTasks: func(string, core.Day) []petTask { return nil }, saveDeeds: func(context.Context, string, []string) error { return nil }}
}

func meetUsers() (core.User, core.User) {
	couple := "couple"
	return core.User{ID: "me", CoupleID: &couple, Nickname: "나"}, core.User{ID: "you", CoupleID: &couple, Nickname: "너"}
}

func send(h httpx.Handler, method string, u core.User, body string) *httptest.ResponseRecorder {
	r := httptest.NewRequest(method, "/", strings.NewReader(body))
	r = r.WithContext(context.WithValue(r.Context(), core.CtxKey{}, u))
	rec := httptest.NewRecorder()
	h.ServeHTTP(rec, r)
	return rec
}

type meetReply struct {
	Partner *meetState `json:"partner"`
}

func TestMeetBeatReachesPartnerWithFlippedHome(t *testing.T) {
	now := time.Date(2026, 12, 30, 12, 0, 0, 0, time.UTC)
	a := newMeetApp(&now)
	me, you := meetUsers()
	mine := a.Changes.Subscribe(*me.CoupleID, "my-phone", me.ID, false)
	yours := a.Changes.Subscribe(*you.CoupleID, "your-phone", you.ID, false)

	rec := send(a.HandleMeetBeat, http.MethodPost, me, `{"v":"myHome","x":120.4,"g":300,"s":"sofa","slot":1,"e":[{"k":"say",
		"t":"안녕"}]}`)
	if got := decodeOK[meetReply](t, rec); got.Partner != nil {
		t.Fatalf("상대가 없는데 자리를 돌려줬습니다: %+v", got.Partner)
	}
	select {
	case data := <-yours.Meet:
		if strings.Contains(string(data), "\n") {
			t.Fatalf("스트림 한 줄에 실을 수 없습니다: %q", data)
		}
		var beat meetBeat
		if err := json.Unmarshal(data, &beat); err != nil {
			t.Fatal(err)
		}
		if beat.V != "partnerHome" || beat.X != 120.4 || beat.S != "sofa" || beat.Slot != 1 || len(beat.E) != 1 {
			t.Fatalf("상대가 보는 자리가 다릅니다: %s", data)
		}
	default:
		t.Fatal("상대 화면에 소식이 가지 않았습니다")
	}
	select {
	case data := <-mine.Meet:
		t.Fatalf("보낸 사람에게 되돌아왔습니다: %s", data)
	default:
	}

	got := decodeOK[meetReply](t, send(a.HandleMeetBeat, http.MethodPost, you, `{"v":"village","x":10,"g":700}`))
	if got.Partner == nil || got.Partner.V != "partnerHome" || got.Partner.S != "sofa" {
		t.Fatalf("상대의 마지막 자리를 내가 보는 이름으로 돌려줘야 합니다: %+v", got.Partner)
	}
	if at := a.meetPartnerAt(me); at == nil || *at != "village" {
		t.Fatalf("상대가 있는 장소가 다릅니다: %v", at)
	}
}

func TestMeetBeatBumpsOnlyWhenVenueChanges(t *testing.T) {
	now := time.Date(2026, 12, 30, 12, 0, 0, 0, time.UTC)
	a := newMeetApp(&now)
	me, _ := meetUsers()
	revOf := func() float64 {
		t.Helper()
		rec := send(a.HandleChanges, http.MethodGet, me, "")
		got := decodeOK[struct {
			Revs map[string]float64 `json:"revs"`
		}](t, rec)
		return got.Revs[core.AreaPet]
	}
	for _, step := range []struct {
		body string
		want float64
	}{
		{`{"v":"village","x":10,"g":700}`, 1},
		{`{"v":"village","x":40,"g":700}`, 1},
		{`{"v":"park","x":2100,"g":700}`, 2},
	} {
		if rec := send(a.HandleMeetBeat, http.MethodPost, me, step.body); rec.Code != http.StatusOK {
			t.Fatalf("%d %s", rec.Code, rec.Body)
		}
		if got := revOf(); got != step.want {
			t.Fatalf("%s 뒤 번호가 %v입니다. %v이어야 합니다", step.body, got, step.want)
		}
	}
}

func TestMeetBeatRejectsBadInput(t *testing.T) {
	now := time.Now()
	a := newMeetApp(&now)
	me, _ := meetUsers()
	for _, body := range []string{
		`{"v":"moon","x":0,"g":0}`,
		`{"v":"park","x":1e9,"g":0}`,
		`{"v":"park","x":0,"g":0,"slot":-1}`,
		`{"v":"park","x":0,"g":0,"e":["say"]}`,
		`{"v":"park","x":0,"g":0,"e":[` + strings.Repeat(`{},`, meetMaxEvents) + `{}]}`,
	} {
		if rec := send(a.HandleMeetBeat, http.MethodPost, me, body); rec.Code != http.StatusBadRequest {
			t.Fatalf("%s: %d %s", body, rec.Code, rec.Body)
		}
	}
}

func TestMeetLeaveAndSweepTellPartner(t *testing.T) {
	now := time.Date(2026, 12, 30, 12, 0, 0, 0, time.UTC)
	a := newMeetApp(&now)
	me, you := meetUsers()
	yours := a.Changes.Subscribe(*you.CoupleID, "your-phone", you.ID, false)
	next := func() string {
		t.Helper()
		select {
		case data := <-yours.Meet:
			return string(data)
		default:
			t.Fatal("상대 화면에 소식이 가지 않았습니다")
			return ""
		}
	}

	send(a.HandleMeetBeat, http.MethodPost, me, `{"v":"beach","x":300,"g":740}`)
	next()
	if rec := send(a.HandleLeaveMeet, http.MethodDelete, me, ""); rec.Code != http.StatusNoContent {
		t.Fatalf("%d %s", rec.Code, rec.Body)
	}
	if got := next(); got != "null" {
		t.Fatalf("나갔다고 알려야 합니다: %s", got)
	}
	if at := a.meetPartnerAt(you); at != nil {
		t.Fatalf("나간 사람이 %s에 남아 있습니다", *at)
	}

	send(a.HandleMeetBeat, http.MethodPost, me, `{"v":"beach","x":300,"g":740}`)
	next()
	now = now.Add(meetStale - time.Second)
	if err := a.SweepMeets(context.Background()); err != nil {
		t.Fatal(err)
	}
	if at := a.meetPartnerAt(you); at == nil || *at != "beach" {
		t.Fatalf("아직 끊긴 것으로 보면 안 됩니다: %v", at)
	}
	now = now.Add(2 * time.Second)
	if at := a.meetPartnerAt(you); at != nil {
		t.Fatalf("오래 소식이 없는 사람이 %s에 남아 있습니다", *at)
	}
	if err := a.SweepMeets(context.Background()); err != nil {
		t.Fatal(err)
	}
	if got := next(); got != "null" {
		t.Fatalf("끊긴 사람이 나갔다고 알려야 합니다: %s", got)
	}
}

func TestMeetVenuesAllHaveCallBodies(t *testing.T) {
	for _, venue := range meetVenues {
		if _, ok := meetCallBodies[venue]; !ok {
			t.Errorf("%s로 부르는 알림 문구가 없습니다", venue)
		}
	}
	if len(meetCallBodies) != len(meetVenues) {
		t.Errorf("알림 문구는 %d개인데 장소는 %d곳입니다", len(meetCallBodies), len(meetVenues))
	}
}

func TestCallMeetNotifiesPartnerOnce(t *testing.T) {
	a := newDBApp(t)
	a.MeetCallLimiter = ratelimit.New(1, time.Minute)
	me, you := newTestCouple(t, a)
	if rec := call(a.HandleCallMeet, me, `{"venue":"moon"}`); rec.Code != http.StatusBadRequest {
		t.Fatalf("%d %s", rec.Code, rec.Body)
	}
	setQuiet(t, a, me, true)
	if rec := call(a.HandleCallMeet, me, `{"venue":"myHome"}`); rec.Code != http.StatusConflict {
		t.Fatalf("살금살금 모드에서는 부를 수 없어야 합니다: %d %s", rec.Code, rec.Body)
	}
	setQuiet(t, a, me, false)
	if rec := call(a.HandleCallMeet, me, `{"venue":"myHome"}`); rec.Code != http.StatusNoContent {
		t.Fatalf("%d %s", rec.Code, rec.Body)
	}
	want := testNote{core.PushPet, me.Nickname + "님이 집으로 놀러 오래요", "/gifts/pet/meet?at=partnerHome"}
	if got := inboxOf(t, a, you.ID); len(got) != 1 || got[0] != want {
		t.Fatalf("상대의 종 목록이 %+v입니다. %+v이어야 합니다", got, want)
	}
	if rec := call(a.HandleCallMeet, me, `{"venue":"park"}`); rec.Code != http.StatusTooManyRequests {
		t.Fatalf("연달아 부르면 막아야 합니다: %d %s", rec.Code, rec.Body)
	}

	// 상대가 이미 와 있으면 알리지 않는다.
	a.MeetCallLimiter = nil
	if rec := call(a.HandleMeetBeat, you, `{"v":"park","x":100,"g":700}`); rec.Code != http.StatusOK {
		t.Fatalf("%d %s", rec.Code, rec.Body)
	}
	if rec := call(a.HandleCallMeet, me, `{"venue":"park"}`); rec.Code != http.StatusNoContent {
		t.Fatalf("%d %s", rec.Code, rec.Body)
	}
	if got := inboxOf(t, a, you.ID); len(got) != 1 {
		t.Fatalf("와 있는 상대에게 알렸습니다: %+v", got)
	}
}

func TestMeetLateBeatDoesNotBringBackWhoLeft(t *testing.T) {
	now := time.Date(2027, 1, 2, 12, 0, 0, 0, time.UTC)
	a := newMeetApp(&now)
	me, _ := meetUsers()
	yours := a.Changes.Subscribe(*me.CoupleID, "your-phone", "you", false)
	beat := func(sender string, x int) {
		t.Helper()
		if rec := send(a.HandleMeetBeat, http.MethodPost, me, fmt.Sprintf(`{"v":"park","x":%d,"g":700%s}`, x, sender)); rec.Code != http.StatusOK {
			t.Fatalf("status = %d: %s", rec.Code, rec.Body)
		}
	}
	leave := func(c string) {
		t.Helper()
		r := httptest.NewRequest(http.MethodDelete, "/?c="+c, nil)
		rec := httptest.NewRecorder()
		httpx.Handler(a.HandleLeaveMeet).ServeHTTP(rec, r.WithContext(context.WithValue(r.Context(), core.CtxKey{}, me)))
		if rec.Code != http.StatusNoContent {
			t.Fatalf("status = %d: %s", rec.Code, rec.Body)
		}
	}
	got := func() []string {
		var lines []string
		for {
			select {
			case data := <-yours.Meet:
				lines = append(lines, string(data))
			default:
				return lines
			}
		}
	}
	is := func(step string, want ...string) {
		t.Helper()
		if lines := got(); !slices.Equal(lines, want) {
			t.Fatalf("%s: 상대가 받은 소식 = %q, want %q", step, lines, want)
		}
	}

	beat(`,"c":"one","n":1`, 1)
	beat(`,"c":"one","n":3`, 3)
	is("차례대로", `{"v":"park","x":1,"g":700}`, `{"v":"park","x":3,"g":700}`)
	beat(`,"c":"one","n":2`, 2)
	is("늦게 닿은 앞의 자리")
	leave("one")
	is("나감", "null")
	beat(`,"c":"one","n":4`, 4)
	is("나간 뒤에 닿은 자리")
	if at := a.meet.partnerOf(*me.CoupleID, "you", now); at != nil {
		t.Fatalf("나간 사람이 남아 있습니다: %+v", at)
	}

	beat(`,"c":"two","n":1`, 5)
	leave("one")
	is("다시 들어온 뒤에 닿은 앞 화면의 나가기", `{"v":"park","x":5,"g":700}`)

	// 예전 화면은 보낸 화면을 알리지 않는다.
	beat("", 6)
	leave("")
	beat("", 7)
	is("예전 화면", `{"v":"park","x":6,"g":700}`, "null", `{"v":"park","x":7,"g":700}`)

	now = now.Add(meetClosedKeep + time.Second)
	a.meet.sweep(now)
	if len(a.meet.closed) != 0 {
		t.Fatalf("나간 화면을 계속 들고 있습니다: %v", a.meet.closed)
	}
}

func TestMeetBeatCarriesHeldHand(t *testing.T) {
	now := time.Date(2027, 1, 2, 12, 0, 0, 0, time.UTC)
	a := newMeetApp(&now)
	me, you := meetUsers()
	yours := a.Changes.Subscribe(*you.CoupleID, "your-phone", you.ID, false)
	send(a.HandleMeetBeat, http.MethodPost, me, `{"v":"park","x":1,"g":700,"h":3}`)
	if data := string(<-yours.Meet); data != `{"v":"park","x":1,"g":700,"h":3}` {
		t.Fatalf("스트림 = %s", data)
	}
	if got := decodeOK[meetReply](t, send(a.HandleMeetBeat, http.MethodPost, you, `{"v":"park","x":2,"g":700}`)); got.Partner == nil || got.Partner.H != 3 {
		t.Fatalf("partner = %+v", got.Partner)
	}
}
