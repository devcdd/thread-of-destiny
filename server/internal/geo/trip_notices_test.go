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

func (c *tripCouple) call(t *testing.T, handler httpx.Handler, u core.User, method, id, body string) (int, mapState) {
	t.Helper()
	r := httptest.NewRequest(method, "/", strings.NewReader(body))
	r.SetPathValue("id", id)
	r = r.WithContext(context.WithValue(r.Context(), core.CtxKey{}, u))
	rec := httptest.NewRecorder()
	handler.ServeHTTP(rec, r)
	c.Notifying.Wait()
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
			t.Fatalf("찾아가기 소식은 지도 알림이고 찾아가기를 켜는 주소여야 한다: %+v", note)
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

func countArrivals(bodies []string) int {
	n := 0
	for _, body := range bodies {
		if strings.Contains(body, "도착했어요!") {
			n++
		}
	}
	return n
}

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
