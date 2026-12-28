package geo

import (
	"context"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"thread-of-destiny/server/internal/core"
	"thread-of-destiny/server/internal/httpx"
)

func liveRequest(t *testing.T, a *Service, u core.User, method, body string) int {
	t.Helper()
	return liveRequestFrom(t, a, u, "", method, body)
}

func liveRequestFrom(t *testing.T, a *Service, u core.User, device, method, body string) int {
	t.Helper()
	r := httptest.NewRequest(method, "/api/map/live", strings.NewReader(body))
	r.Header.Set("X-Client-Id", device)
	r = r.WithContext(context.WithValue(r.Context(), core.CtxKey{}, u))
	rec := httptest.NewRecorder()
	if method == http.MethodDelete {
		httpx.Handler(a.HandleStopLive).ServeHTTP(rec, r)
	} else {
		httpx.Handler(a.HandleShareLive).ServeHTTP(rec, r)
	}
	return rec.Code
}

func TestLiveLocation(t *testing.T) {
	a := newDBApp(t)
	now := time.Now()
	a.Now = func() time.Time { return now }
	me, partner := newTestCouple(t, a)
	stranger, _ := newTestCouple(t, a)
	partnerSub := a.Changes.Subscribe(*partner.CoupleID, "", partner.ID, false)
	mySub := a.Changes.Subscribe(*me.CoupleID, "", me.ID, false)

	if code := liveRequest(t, a, me, http.MethodPut, `{"lat":37.5665,"lng":126.978,"heading":120}`); code != http.StatusNoContent {
		t.Fatalf("위치를 공유하지 못했다: %d", code)
	}
	select {
	case data := <-partnerSub.Live:
		if !strings.Contains(string(data), `"heading":120`) {
			t.Fatalf("상대 스트림에 위치가 와야 한다: %s", data)
		}
	default:
		t.Fatal("상대 스트림에 위치가 오지 않았다")
	}
	select {
	case data := <-mySub.Live:
		t.Fatalf("내 스트림에는 내 위치를 보내지 않는다: %s", data)
	default:
	}

	state, err := a.MapStateOf(context.Background(), a.DB, partner)
	if err != nil {
		t.Fatal(err)
	}
	if state.PartnerLive == nil || state.PartnerLive.Lat != 37.5665 || *state.PartnerLive.Heading != 120 {
		t.Fatalf("상대 지도에 내 위치가 보여야 한다: %+v", state.PartnerLive)
	}
	if mine, _ := a.MapStateOf(context.Background(), a.DB, me); mine.PartnerLive != nil {
		t.Fatalf("내 지도에 내 위치를 상대 위치로 보이면 안 된다: %+v", mine.PartnerLive)
	}
	if other, _ := a.MapStateOf(context.Background(), a.DB, stranger); other.PartnerLive != nil {
		t.Fatalf("다른 커플에게 위치가 보인다: %+v", other.PartnerLive)
	}
	if code := liveRequest(t, a, me, http.MethodPut, `{"lat":95,"lng":126}`); code != http.StatusBadRequest {
		t.Fatalf("잘못된 좌표는 400이어야 한다: %d", code)
	}

	now = now.Add(liveLocationStale + time.Second)
	if state, _ := a.MapStateOf(context.Background(), a.DB, partner); state.PartnerLive != nil {
		t.Fatalf("오래된 위치는 보이면 안 된다: %+v", state.PartnerLive)
	}
	if err := a.SweepLiveLocations(context.Background()); err != nil {
		t.Fatal(err)
	}
	if data := <-partnerSub.Live; string(data) != "null" {
		t.Fatalf("지운 공유는 null로 알려야 한다: %s", data)
	}

	liveRequest(t, a, me, http.MethodPut, `{"lat":37.5,"lng":127}`)
	<-partnerSub.Live
	if code := liveRequest(t, a, me, http.MethodDelete, ""); code != http.StatusNoContent {
		t.Fatalf("공유를 멈추지 못했다: %d", code)
	}
	if data := <-partnerSub.Live; string(data) != "null" {
		t.Fatalf("멈춘 공유는 null로 알려야 한다: %s", data)
	}
	if state, _ := a.MapStateOf(context.Background(), a.DB, partner); state.PartnerLive != nil {
		t.Fatalf("멈춘 뒤에도 위치가 남았다: %+v", state.PartnerLive)
	}
}

func TestLiveLocationLastStartedDeviceWins(t *testing.T) {
	a := newDBApp(t)
	now := time.Now()
	a.Now = func() time.Time { return now }
	me, partner := newTestCouple(t, a)
	partnerLat := func() float64 {
		t.Helper()
		state, err := a.MapStateOf(context.Background(), a.DB, partner)
		if err != nil {
			t.Fatal(err)
		}
		if state.PartnerLive == nil {
			return 0
		}
		return state.PartnerLive.Lat
	}

	if code := liveRequestFrom(t, a, me, "phone", http.MethodPut, `{"lat":37.5,"lng":127,"start":true}`); code != http.StatusNoContent {
		t.Fatalf("처음 켠 기기의 위치를 받지 못했다: %d", code)
	}
	if code := liveRequestFrom(t, a, me, "tablet", http.MethodPut, `{"lat":35.1,"lng":129,"start":true}`); code != http.StatusNoContent {
		t.Fatalf("나중에 켠 기기가 공유를 가져가지 못했다: %d", code)
	}
	if code := liveRequestFrom(t, a, me, "phone", http.MethodPut, `{"lat":37.6,"lng":127}`); code != http.StatusConflict {
		t.Fatalf("공유를 빼앗긴 기기의 위치는 409여야 한다: %d", code)
	}
	if lat := partnerLat(); lat != 35.1 {
		t.Fatalf("마지막으로 켠 기기의 위치가 보여야 한다: %v", lat)
	}
	if code := liveRequestFrom(t, a, me, "phone", http.MethodDelete, ""); code != http.StatusNoContent {
		t.Fatalf("멈추기가 실패했다: %d", code)
	}
	if lat := partnerLat(); lat != 35.1 {
		t.Fatalf("빼앗긴 기기가 멈춰도 다른 기기의 공유는 남아야 한다: %v", lat)
	}
	if code := liveRequestFrom(t, a, me, "tablet", http.MethodPut, `{"lat":35.2,"lng":129}`); code != http.StatusNoContent {
		t.Fatalf("공유 중인 기기의 다음 위치를 받지 못했다: %d", code)
	}
	if code := liveRequestFrom(t, a, me, "tablet", http.MethodDelete, ""); code != http.StatusNoContent {
		t.Fatalf("멈추기가 실패했다: %d", code)
	}
	if lat := partnerLat(); lat != 0 {
		t.Fatalf("공유 중인 기기가 멈추면 위치가 지워져야 한다: %v", lat)
	}
}
