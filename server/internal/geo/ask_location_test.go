package geo

import (
	"context"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"thread-of-destiny/server/internal/core"
	"thread-of-destiny/server/internal/ratelimit"
)

func (c *tripCouple) ask(u core.User) *httptest.ResponseRecorder {
	return c.request(u, c.HandleAskLocation, httptest.NewRequest(http.MethodPost, "/", nil))
}

// asked는 위치를 등록해 달라는 소식이 u에게 몇 개 왔는지 센다.
func (c *tripCouple) asked(t *testing.T, u core.User) int {
	t.Helper()
	var n int
	if err := c.DB.QueryRow(context.Background(), `select count(*) from inbox_items where user_id = $1 and kind = $2 and path = $3
		and body like '%님이 위치를 등록해 달라고 했어요%'`, u.ID, core.PushMap, registerPath).Scan(&n); err != nil {
		t.Fatal(err)
	}
	return n
}

func TestAskLocation(t *testing.T) {
	c := newTripCouple(t)
	c.AskLimiter = ratelimit.New(1, 24*time.Hour)
	if rec := c.ask(c.me); rec.Code != http.StatusConflict || c.asked(t, c.partner) != 0 {
		t.Fatalf("이미 등록한 상대에게는 보내지 않는다: %d %s", rec.Code, rec.Body)
	}
	c.moveTo(c.partner, "", "")

	if _, err := c.DB.Exec(context.Background(), `update users set quiet_mode = true where id = $1`, c.me.ID); err != nil {
		t.Fatal(err)
	}
	if rec := c.ask(c.me); rec.Code != http.StatusConflict || !strings.Contains(rec.Body.String(), "살금살금 모드") || c.asked(t, c.partner) != 0 {
		t.Fatalf("살금살금 모드면 보내지 않고 까닭을 말해야 한다: %d %s", rec.Code, rec.Body)
	}
	if _, err := c.DB.Exec(context.Background(), `update users set quiet_mode = false where id = $1`, c.me.ID); err != nil {
		t.Fatal(err)
	}

	if rec := c.ask(c.me); rec.Code != http.StatusNoContent || c.asked(t, c.partner) != 1 {
		t.Fatalf("보내지 못한 것은 횟수로 치지 않고, 상대의 받은 소식에 남겨야 한다: %d %s", rec.Code, rec.Body)
	}
	if rec := c.ask(c.me); rec.Code != http.StatusTooManyRequests || c.asked(t, c.partner) != 1 {
		t.Fatalf("하루에 한 번만 보낸다: %d %s", rec.Code, rec.Body)
	}
	c.now = c.now.Add(25 * time.Hour)
	if rec := c.ask(c.me); rec.Code != http.StatusNoContent || c.asked(t, c.partner) != 2 {
		t.Fatalf("하루가 지나면 다시 보낼 수 있어야 한다: %d %s", rec.Code, rec.Body)
	}
}

func TestRegisteringConnectsThread(t *testing.T) {
	const home = `{"label":"부산 해운대구","lat":35.1631,"lng":129.1636}`
	c := newTripCouple(t)
	connected := func(u core.User) int { return countOf(c.inbox(t, u), "운명의 실이 이어졌어요") }

	c.moveTo(c.partner, "", "")
	if rec := c.moveTo(c.partner, home, ""); rec.Code != http.StatusOK || connected(c.me) != 1 || connected(c.partner) != 0 {
		t.Fatalf("먼저 등록한 사람에게만 실이 이어졌다고 남겨야 한다: %d %d %d", rec.Code, connected(c.me), connected(c.partner))
	}
	c.moveTo(c.partner, `{"label":"제주시","lat":33.4996,"lng":126.5312}`, "")
	if got := connected(c.me); got != 1 {
		t.Fatalf("이어진 실에서 위치만 바꾸면 남기지 않는다: %d", got)
	}

	c.moveTo(c.me, "", "")
	c.moveTo(c.partner, "", "")
	c.moveTo(c.partner, home, "")
	if got := connected(c.me); got != 1 {
		t.Fatalf("상대가 등록하지 않았으면 실이 이어지지 않는다: %d", got)
	}
}
