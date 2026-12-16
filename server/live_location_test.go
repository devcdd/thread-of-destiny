package main

import (
	"context"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"
)

func liveRequest(t *testing.T, a *app, u user, method, body string) int {
	t.Helper()
	r := httptest.NewRequest(method, "/api/map/live", strings.NewReader(body))
	r = r.WithContext(context.WithValue(r.Context(), ctxKey{}, u))
	rec := httptest.NewRecorder()
	if method == http.MethodDelete {
		a.handleStopLive(rec, r)
	} else {
		a.handleShareLive(rec, r)
	}
	return rec.Code
}

func TestLiveLocation(t *testing.T) {
	a := newDBApp(t)
	now := time.Now()
	a.now = func() time.Time { return now }
	me, partner := newTestCouple(t, a)
	stranger, _ := newTestCouple(t, a)
	partnerSub := a.changes.subscribe(*partner.CoupleID, "", partner.ID)
	mySub := a.changes.subscribe(*me.CoupleID, "", me.ID)

	if code := liveRequest(t, a, me, http.MethodPut, `{"lat":37.5665,"lng":126.978,"heading":120}`); code != http.StatusNoContent {
		t.Fatalf("위치를 공유하지 못했다: %d", code)
	}
	select {
	case data := <-partnerSub.live:
		if !strings.Contains(string(data), `"heading":120`) {
			t.Fatalf("상대 스트림에 위치가 와야 한다: %s", data)
		}
	default:
		t.Fatal("상대 스트림에 위치가 오지 않았다")
	}
	select {
	case data := <-mySub.live:
		t.Fatalf("내 스트림에는 내 위치를 보내지 않는다: %s", data)
	default:
	}

	state, err := a.mapStateOf(context.Background(), a.db, partner)
	if err != nil {
		t.Fatal(err)
	}
	if state.PartnerLive == nil || state.PartnerLive.Lat != 37.5665 || *state.PartnerLive.Heading != 120 {
		t.Fatalf("상대 지도에 내 위치가 보여야 한다: %+v", state.PartnerLive)
	}
	if mine, _ := a.mapStateOf(context.Background(), a.db, me); mine.PartnerLive != nil {
		t.Fatalf("내 지도에 내 위치를 상대 위치로 보이면 안 된다: %+v", mine.PartnerLive)
	}
	if other, _ := a.mapStateOf(context.Background(), a.db, stranger); other.PartnerLive != nil {
		t.Fatalf("다른 커플에게 위치가 보인다: %+v", other.PartnerLive)
	}
	if code := liveRequest(t, a, me, http.MethodPut, `{"lat":95,"lng":126}`); code != http.StatusBadRequest {
		t.Fatalf("잘못된 좌표는 400이어야 한다: %d", code)
	}

	now = now.Add(liveLocationStale + time.Second)
	if state, _ := a.mapStateOf(context.Background(), a.db, partner); state.PartnerLive != nil {
		t.Fatalf("오래된 위치는 보이면 안 된다: %+v", state.PartnerLive)
	}
	a.sweepLiveLocations(context.Background())
	if data := <-partnerSub.live; string(data) != "null" {
		t.Fatalf("지운 공유는 null로 알려야 한다: %s", data)
	}

	liveRequest(t, a, me, http.MethodPut, `{"lat":37.5,"lng":127}`)
	<-partnerSub.live
	if code := liveRequest(t, a, me, http.MethodDelete, ""); code != http.StatusNoContent {
		t.Fatalf("공유를 멈추지 못했다: %d", code)
	}
	if data := <-partnerSub.live; string(data) != "null" {
		t.Fatalf("멈춘 공유는 null로 알려야 한다: %s", data)
	}
	if state, _ := a.mapStateOf(context.Background(), a.db, partner); state.PartnerLive != nil {
		t.Fatalf("멈춘 뒤에도 위치가 남았다: %+v", state.PartnerLive)
	}
}
