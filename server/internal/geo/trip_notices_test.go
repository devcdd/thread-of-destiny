package geo

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"slices"
	"strings"
	"testing"
	"time"

	"thread-of-destiny/server/internal/core"
	"thread-of-destiny/server/internal/httpx"
)

// tripCouple은 서로 다른 곳에 위치를 등록한 두 사람이다. now를 바꿔서 시간이 지난 것처럼 만든다.
type tripCouple struct {
	*Service
	me, partner core.User
	now         time.Time
}

func newTripCouple(t *testing.T) *tripCouple {
	t.Helper()
	a := newDBApp(t)
	me, partner := newTestCouple(t, a)
	c := &tripCouple{Service: a, me: me, partner: partner, now: time.Now().Truncate(time.Second)}
	a.Now = func() time.Time { return c.now }
	c.me.Nickname, c.partner.Nickname = "서연", "도윤"
	for _, u := range []struct {
		id, name string
		at       UserLocation
	}{
		{me.ID, "서연", UserLocation{Label: "서울 마포구", Lat: 37.5663, Lng: 126.9019}},
		{partner.ID, "도윤", UserLocation{Label: "부산 해운대구", Lat: 35.1631, Lng: 129.1636}},
	} {
		if _, err := a.DB.Exec(context.Background(), `update users set nickname = $2, location_label = $3, location_lat = $4, location_lng = $5 where id = $1`,
			u.id, u.name, u.at.Label, u.at.Lat, u.at.Lng); err != nil {
			t.Fatal(err)
		}
	}
	return c
}

func (c *tripCouple) request(u core.User, handler httpx.Handler, r *http.Request) *httptest.ResponseRecorder {
	rec := httptest.NewRecorder()
	handler.ServeHTTP(rec, r.WithContext(context.WithValue(r.Context(), core.CtxKey{}, u)))
	c.Notifying.Wait()
	return rec
}

func (c *tripCouple) call(t *testing.T, handler httpx.Handler, u core.User, method, id, body string) (int, mapState) {
	t.Helper()
	r := httptest.NewRequest(method, "/", strings.NewReader(body))
	r.SetPathValue("id", id)
	rec := c.request(u, handler, r)
	var res struct {
		mapState
		Map *mapState `json:"map"`
	}
	_ = json.Unmarshal(rec.Body.Bytes(), &res)
	if res.Map != nil {
		return rec.Code, *res.Map
	}
	return rec.Code, res.mapState
}

func (c *tripCouple) start(t *testing.T, u core.User, traveler string) mapTrip {
	t.Helper()
	code, state := c.call(t, c.HandleStartTrip, u, http.MethodPost, "", `{"traveler":"`+traveler+`"}`)
	i := slices.IndexFunc(state.Trips, func(trip mapTrip) bool { return trip.FromMe })
	if code != http.StatusOK || i < 0 {
		t.Fatalf("%s를 보내지 못했다: %d %+v", traveler, code, state.Trips)
	}
	return state.Trips[i]
}

func (c *tripCouple) claim(t *testing.T, u core.User, id string) {
	t.Helper()
	if code, _ := c.call(t, c.HandleClaimTrip, u, http.MethodPost, id, ""); code != http.StatusOK {
		t.Fatalf("완주를 확인하지 못했다: %d", code)
	}
}

// inbox는 받은 소식의 지도 알림 본문을 온 순서대로 준다.
func (c *tripCouple) inbox(t *testing.T, u core.User) []string {
	t.Helper()
	rows, err := c.DB.Query(context.Background(), `select kind, title, body, path from inbox_items where user_id = $1 order by created_at, id`, u.ID)
	if err != nil {
		t.Fatal(err)
	}
	defer rows.Close()
	bodies := []string{}
	for rows.Next() {
		var note core.PushNote
		if err := rows.Scan(&note.Kind, &note.Title, &note.Body, &note.Path); err != nil {
			t.Fatal(err)
		}
		if note.Kind != core.PushMap || note.Path != travelPath {
			t.Fatalf("찾아가기 소식은 지도 알림이고 운명의 실을 켜는 주소여야 한다: %+v", note)
		}
		bodies = append(bodies, strings.TrimSpace(note.Title+" "+note.Body))
	}
	return bodies
}

func (c *tripCouple) sendArrivals(t *testing.T) {
	t.Helper()
	if err := c.SendMapArrivals(context.Background()); err != nil {
		t.Fatal(err)
	}
}

func countOf(bodies []string, text string) int {
	n := 0
	for _, body := range bodies {
		if strings.Contains(body, text) {
			n++
		}
	}
	return n
}

func countArrivals(bodies []string) int { return countOf(bodies, "도착했어요!") }

func TestSendMapArrivals(t *testing.T) {
	c := newTripCouple(t)
	trip := c.start(t, c.me, "turtle")
	c.sendArrivals(t)
	if got := countArrivals(c.inbox(t, c.me)); got != 0 {
		t.Fatalf("가는 중에는 알리지 않는다: %d", got)
	}

	c.now = trip.ArrivesAt
	c.sendArrivals(t)
	c.sendArrivals(t)
	want := "거북이가 도윤님에게 도착했어요! 눌러서 완주를 확인하고 실타래 2,000개를 받아요"
	if got := c.inbox(t, c.me); countArrivals(got) != 1 || got[len(got)-1] != want {
		t.Fatalf("도착하면 보낸 사람에게 한 번만 알려야 한다: %q", got)
	}
	if got := countArrivals(c.inbox(t, c.partner)); got != 0 {
		t.Fatalf("도착은 보낸 사람에게만 알린다: %d", got)
	}
	c.claim(t, c.me, trip.ID)

	// 오늘 이 수단으로 이미 받았으면 받을 실타래를 말하지 않는다.
	again := c.start(t, c.me, "turtle")
	if _, err := c.DB.Exec(context.Background(), `update map_trips set arrives_at = $2 where id::text = $1`, again.ID, c.now.Add(time.Minute)); err != nil {
		t.Fatal(err)
	}
	c.now = c.now.Add(time.Minute)
	c.sendArrivals(t)
	if got := c.inbox(t, c.me); got[len(got)-1] != "거북이가 도윤님에게 도착했어요! 눌러서 완주를 확인해 주세요" {
		t.Fatalf("받을 보상이 없으면 완주 확인만 말해야 한다: %q", got)
	}
}

func TestSendMapArrivalsSkips(t *testing.T) {
	c := newTripCouple(t)
	light := c.start(t, c.me, "light")
	c.now = c.now.Add(time.Second)
	c.sendArrivals(t)
	if got := countArrivals(c.inbox(t, c.me)); got != 0 {
		t.Fatalf("보내자마자 닿은 것은 알리지 않는다: %d", got)
	}
	c.claim(t, c.me, light.ID)

	// 알리기 전에 지도에서 먼저 완주를 확인했거나, 다른 수단으로 바꿔 끝난 것은 알리지 않는다.
	eagle := c.start(t, c.me, "eagle")
	c.now = eagle.ArrivesAt
	c.claim(t, c.me, eagle.ID)
	c.sendArrivals(t)
	rabbit := c.start(t, c.me, "rabbit")
	c.start(t, c.me, "turtle")
	c.now = rabbit.ArrivesAt
	c.sendArrivals(t)
	if got := countArrivals(c.inbox(t, c.me)); got != 0 {
		t.Fatalf("이미 확인했거나 끝난 것은 알리지 않는다: %d", got)
	}
}

// 이 기능을 처음 배포한 날에는 이미 도착해 있던 것을 알리지 않고, 가는 중이던 것만 도착할 때 알린다.
func TestArrivalsBeforeUpgradeStayQuiet(t *testing.T) {
	c := newTripCouple(t)
	ctx := context.Background()
	arrived, moving := c.start(t, c.me, "eagle"), c.start(t, c.partner, "turtle")
	if _, err := c.DB.Exec(ctx, `update map_trips set arrives_at = now() - interval '1 hour' where id::text = $1`, arrived.ID); err != nil {
		t.Fatal(err)
	}
	if _, err := c.DB.Exec(ctx, `alter table map_trips drop column arrival_sent_at`); err != nil {
		t.Fatal(err)
	}
	for range 2 {
		if _, err := c.DB.Exec(ctx, core.SchemaSQL); err != nil {
			t.Fatalf("스키마를 다시 돌리지 못했다: %v", err)
		}
	}
	c.now = moving.ArrivesAt.Add(time.Hour)
	c.sendArrivals(t)
	if mine, theirs := countArrivals(c.inbox(t, c.me)), countArrivals(c.inbox(t, c.partner)); mine != 0 || theirs != 1 {
		t.Fatalf("배포하기 전에 도착한 것은 알리지 않고 그 뒤에 도착한 것만 알려야 한다: %d %d", mine, theirs)
	}
}

func TestJosa(t *testing.T) {
	for word, want := range map[string]string{"거북이": "거북이가", "로켓": "로켓이", "빛": "빛이", "우사인 볼트": "우사인 볼트가", "Kim": "Kim가", "": "가"} {
		if got := josa(word, "이", "가"); got != want {
			t.Errorf("josa(%q) = %q, want %q", word, got, want)
		}
	}
	for n, want := range map[int]string{1: "1", 150: "150", 2000: "2,000", 1234567: "1,234,567"} {
		if got := withCommas(n); got != want {
			t.Errorf("withCommas(%d) = %q, want %q", n, got, want)
		}
	}
}

// moveTo는 u의 위치를 바꾼다. to가 비면 지운다.
func (c *tripCouple) moveTo(u core.User, to, query string) *httptest.ResponseRecorder {
	if to == "" {
		return c.request(u, c.HandleDeleteLocation, httptest.NewRequest(http.MethodDelete, "/"+query, nil))
	}
	return c.request(u, c.HandlePutLocation, httptest.NewRequest(http.MethodPut, "/"+query, strings.NewReader(to)))
}

func (c *tripCouple) movingTrips(t *testing.T) int {
	t.Helper()
	state, err := c.MapStateOf(context.Background(), c.DB, c.me)
	if err != nil {
		t.Fatal(err)
	}
	return len(state.Trips)
}

func TestChangingLocationAsksBeforeEndingTrips(t *testing.T) {
	const jeju = `{"label":"제주시","lat":33.4996,"lng":126.5312}`
	for _, tc := range []struct{ name, to, ask, note string }{
		{"바꾸기", jeju, "위치를 바꾸면 운명의 실이 달라져서 가는 중인 내 거북이와 도윤님의 토끼가 사라져요. 완주 보상도 받을 수 없어요.", "서연님이 위치를 바꿔서 가던 찾아가기가 끝났어요"},
		{"지우기", "", "위치를 지우면 운명의 실이 끊겨서 가는 중인 내 거북이와 도윤님의 토끼가 사라져요. 완주 보상도 받을 수 없어요.", "서연님이 위치를 지워서 가던 찾아가기가 끝났어요"},
	} {
		t.Run(tc.name, func(t *testing.T) {
			c := newTripCouple(t)
			c.start(t, c.me, "turtle")
			c.start(t, c.partner, "rabbit")

			if rec := c.moveTo(c.me, `{"label":"우리 집","lat":37.5663,"lng":126.9019}`, ""); rec.Code != http.StatusOK || c.movingTrips(t) != 2 {
				t.Fatalf("이름만 바꾸고 좌표가 같으면 묻지 않고 찾아가기도 그대로여야 한다: %d %s", rec.Code, rec.Body)
			}
			rec := c.moveTo(c.me, tc.to, "")
			if rec.Code != http.StatusConflict || !strings.Contains(rec.Body.String(), tc.ask) {
				t.Fatalf("가는 중인 찾아가기가 있으면 무엇이 끝나는지 먼저 물어야 한다: %d %s", rec.Code, rec.Body)
			}
			locations, err := c.LocationsOf(context.Background(), c.me)
			if err != nil {
				t.Fatal(err)
			}
			if locations.Mine == nil || locations.Mine.Label != "우리 집" || c.movingTrips(t) != 2 {
				t.Fatalf("묻는 동안에는 위치도 찾아가기도 그대로여야 한다: %+v", locations.Mine)
			}
			if got := countOf(c.inbox(t, c.partner), "끝났어요"); got != 0 {
				t.Fatalf("아직 끝나지 않았으면 상대에게 알리지 않는다: %d", got)
			}

			if rec := c.moveTo(c.me, tc.to, "?endsTrips=true"); rec.Code >= 300 || c.movingTrips(t) != 0 {
				t.Fatalf("확인하면 찾아가기를 끝내고 바꿔야 한다: %d %s", rec.Code, rec.Body)
			}
			if got := countOf(c.inbox(t, c.partner), tc.note); got != 1 {
				t.Fatalf("찾아가기가 끝난 까닭을 상대의 받은 소식에 남겨야 한다: %q", c.inbox(t, c.partner))
			}
			if got := countOf(c.inbox(t, c.me), "끝났어요"); got != 0 {
				t.Fatalf("바꾼 사람에게는 남기지 않는다: %d", got)
			}
		})
	}
}

func TestChangingLocationWithoutMovingTrips(t *testing.T) {
	c := newTripCouple(t)
	eagle := c.start(t, c.me, "eagle")
	c.now = eagle.ArrivesAt
	if rec := c.moveTo(c.partner, `{"label":"제주시","lat":33.4996,"lng":126.5312}`, ""); rec.Code != http.StatusOK {
		t.Fatalf("이미 도착한 찾아가기만 있으면 묻지 않는다: %d %s", rec.Code, rec.Body)
	}
	c.claim(t, c.me, eagle.ID)

	// 상대 것만 가는 중이면 그 이름만 말한다.
	c.start(t, c.me, "train")
	if rec := c.moveTo(c.partner, "", ""); rec.Code != http.StatusConflict || !strings.Contains(rec.Body.String(), "가는 중인 서연님의 기차가 사라져요") {
		t.Fatalf("상대의 찾아가기가 끝날 때도 물어야 한다: %d %s", rec.Code, rec.Body)
	}

	// 살금살금 모드면 받은 소식에 남기지 않는다.
	if _, err := c.DB.Exec(context.Background(), `update users set quiet_mode = true where id = $1`, c.partner.ID); err != nil {
		t.Fatal(err)
	}
	if rec := c.moveTo(c.partner, "", "?endsTrips=true"); rec.Code != http.StatusNoContent {
		t.Fatalf("확인하면 지워야 한다: %d %s", rec.Code, rec.Body)
	}
	if got := countOf(c.inbox(t, c.me), "끝났어요"); got != 0 {
		t.Fatalf("살금살금 모드면 상대에게 남기지 않는다: %d", got)
	}
}

func TestDepartureNotes(t *testing.T) {
	c := newTripCouple(t)
	last := func(u core.User) string {
		t.Helper()
		got := c.inbox(t, u)
		if len(got) == 0 {
			return ""
		}
		return got[len(got)-1]
	}

	light := c.start(t, c.me, "light")
	if got := last(c.partner); got != "서연님의 빛이 찾아왔어요" {
		t.Fatalf("바로 닿는 것은 찾아왔다고 알려야 한다: %q", got)
	}
	c.now = c.now.Add(time.Second)
	c.claim(t, c.me, light.ID)

	rocket := c.start(t, c.me, "rocket")
	if got := last(c.partner); got != "서연님의 로켓이 출발했어요. 곧 도착해요" {
		t.Fatalf("금방 닿는 것에는 마주 출발하자고 하지 않는다: %q", got)
	}
	c.now = rocket.ArrivesAt
	c.claim(t, c.me, rocket.ID)

	c.start(t, c.me, "turtle")
	if got := last(c.partner); got != "서연님의 거북이가 출발했어요. 나도 찾아가기를 시작하면 실 위에서 만나요" {
		t.Fatalf("오래 걸리는 것은 마주 출발하면 만난다고 알려야 한다: %q", got)
	}
	c.start(t, c.partner, "rabbit")
	if got := last(c.me); got != "도윤님의 토끼가 마주 출발했어요. 내 거북이와 실 위에서 만나요" {
		t.Fatalf("마주 출발하면 무엇과 만나는지 알려야 한다: %q", got)
	}
	departed := c.inbox(t, c.partner)
	if len(departed) != 1 {
		t.Fatalf("잇달아 보낸 출발은 마지막 것 한 줄로 모은다: %q", departed)
	}

	if _, err := c.DB.Exec(context.Background(), `update users set quiet_mode = true where id = $1`, c.me.ID); err != nil {
		t.Fatal(err)
	}
	c.start(t, c.me, "train")
	if got := c.inbox(t, c.partner); !slices.Equal(got, departed) {
		t.Fatalf("살금살금 모드면 출발도 알리지 않는다: %q", got)
	}
}

func TestDepartsFirstToday(t *testing.T) {
	c := newTripCouple(t)
	c.now = time.Date(2026, 12, 23, 23, 50, 0, 0, core.KST)
	isFirst := func() bool {
		t.Helper()
		first, err := departsFirstToday(context.Background(), c.DB, c.me.ID, core.DayOf(c.now))
		if err != nil {
			t.Fatal(err)
		}
		return first
	}
	if !isFirst() {
		t.Fatal("오늘 보낸 것이 없으면 첫 출발이다")
	}
	light := c.start(t, c.me, "light")
	c.now = c.now.Add(time.Second)
	c.claim(t, c.me, light.ID)
	c.start(t, c.partner, "rabbit")
	if !isFirst() {
		t.Fatal("바로 닿는 것과 상대가 보낸 것은 세지 않는다")
	}
	c.start(t, c.me, "turtle")
	if isFirst() {
		t.Fatal("오늘 이미 출발시켰으면 첫 출발이 아니다")
	}
	c.now = c.now.Add(15 * time.Minute)
	if !isFirst() {
		t.Fatal("한국 시간으로 날이 바뀌면 다시 첫 출발이다")
	}
}

func TestMeetingIsLeftInInbox(t *testing.T) {
	ctx := context.Background()
	c := newTripCouple(t)
	c.start(t, c.me, "train")
	c.start(t, c.partner, "train")
	state, err := c.MapStateOf(ctx, c.DB, c.me)
	if err != nil || state.Meeting == nil {
		t.Fatalf("마주 보낸 것은 실 위에서 만나야 한다: %+v %v", state.Meeting, err)
	}
	met := func(u core.User) int { return countOf(c.inbox(t, u), "운명의 실 위에서 만났어요!") }

	if err := c.SendMapMeetings(ctx); err != nil || met(c.me) != 0 || met(c.partner) != 0 {
		t.Fatalf("만나기 전에는 알리지 않는다: %d %d %v", met(c.me), met(c.partner), err)
	}
	c.now = state.Meeting.MetAt
	for range 2 {
		if err := c.SendMapMeetings(ctx); err != nil {
			t.Fatal(err)
		}
		if met(c.me) != 1 || met(c.partner) != 1 {
			t.Fatalf("만나면 두 사람의 받은 소식에 한 번씩만 남겨야 한다: %d %d", met(c.me), met(c.partner))
		}
	}
	if got := countOf(c.inbox(t, c.me), "실타래 20개를 받았어요"); got != 1 {
		t.Fatalf("실타래가 늘어난 까닭이 받은 소식에 있어야 한다: %q", c.inbox(t, c.me))
	}
}
