package schedule

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"thread-of-destiny/server/internal/core"
	"thread-of-destiny/server/internal/httpx"
)

const testDecoID = "0b7e9d64-3c1f-4a52-8d3e-5f6a7b8c9d01"

func decoRequest(a *Service, u core.User, h httpx.Handler, method, target, id, body string) *httptest.ResponseRecorder {
	r := httptest.NewRequest(method, target, strings.NewReader(body))
	r.SetPathValue("id", id)
	r = r.WithContext(context.WithValue(r.Context(), core.CtxKey{}, u))
	rec := httptest.NewRecorder()
	h.ServeHTTP(rec, r)
	return rec
}

func TestDecosAreShared(t *testing.T) {
	a := newDBApp(t)
	me, partner := newTestCouple(t, a)
	stranger, _ := newTestCouple(t, a)
	post := func(u core.User, body string) int {
		return decoRequest(a, u, a.HandleCreateDeco, http.MethodPost, "/api/calendar-decos", "", body).Code
	}
	list := func(u core.User, from, to string) []Deco {
		t.Helper()
		rec := decoRequest(a, u, a.HandleListDecos, http.MethodGet, "/api/calendar-decos?from="+from+"&to="+to, "", "")
		var out struct {
			Decos []Deco `json:"decos"`
		}
		if err := json.Unmarshal(rec.Body.Bytes(), &out); err != nil || rec.Code != http.StatusOK {
			t.Fatalf("목록을 받지 못했다: %d %v", rec.Code, err)
		}
		return out.Decos
	}
	remove := func(u core.User) int {
		return decoRequest(a, u, a.HandleDeleteDeco, http.MethodDelete, "/api/calendar-decos/"+testDecoID, testDecoID, "").Code
	}

	body := `{"id":"` + testDecoID + `","kind":"tape","style":"pink-check","startsOn":"2026-12-30","endsOn":"2027-01-02"}`
	for range 2 {
		if code := post(me, body); code != http.StatusCreated {
			t.Fatalf("같은 id로 다시 보내도 붙인 것을 줘야 한다: %d", code)
		}
	}
	if code := post(stranger, body); code != http.StatusConflict {
		t.Fatalf("다른 커플이 쓴 id면 409여야 한다: %d", code)
	}
	if got := list(partner, "2027-01-01", "2027-01-31"); len(got) != 1 || got[0].OwnerID != nil || got[0].StartsOn != "2026-12-30" {
		t.Fatalf("앞 달부터 이어진 것이 상대에게 공용으로 보여야 한다: %+v", got)
	}
	if got := list(me, "2027-01-03", "2027-01-31"); len(got) != 0 {
		t.Fatalf("기간 밖의 것은 오지 않아야 한다: %+v", got)
	}
	if got := list(stranger, "2026-12-01", "2027-01-31"); len(got) != 0 {
		t.Fatalf("다른 커플에게 보이면 안 된다: %+v", got)
	}

	if code := remove(stranger); code != http.StatusNotFound {
		t.Fatalf("다른 커플의 것은 지울 수 없어야 한다: %d", code)
	}
	if code := remove(partner); code != http.StatusNoContent {
		t.Fatalf("상대가 붙인 것도 지울 수 있어야 한다: %d", code)
	}
	if code := remove(me); code != http.StatusNotFound {
		t.Fatalf("이미 지운 것이면 404여야 한다: %d", code)
	}
}

func TestCreateDecoRejectsBadInput(t *testing.T) {
	a := newDBApp(t)
	me, _ := newTestCouple(t, a)
	for name, body := range map[string]string{
		"id":     `{"id":"1","kind":"tape","style":"pink","startsOn":"2026-12-01","endsOn":"2026-12-01"}`,
		"종류":     `{"id":"` + testDecoID + `","kind":"frame","style":"pink","startsOn":"2026-12-01","endsOn":"2026-12-01"}`,
		"무늬":     `{"id":"` + testDecoID + `","kind":"tape","style":"url(x)","startsOn":"2026-12-01","endsOn":"2026-12-01"}`,
		"거꾸로":    `{"id":"` + testDecoID + `","kind":"tape","style":"pink","startsOn":"2026-12-02","endsOn":"2026-12-01"}`,
		"테이프 색":  `{"id":"` + testDecoID + `","kind":"tape","style":"pink","startsOn":"2026-12-01","endsOn":"2026-12-01","color":"#f0899d","opacity":15}`,
		"색만":     `{"id":"` + testDecoID + `","kind":"fill","style":"solid","startsOn":"2026-12-01","endsOn":"2026-12-01","color":"#f0899d"}`,
		"너무 긴 것": `{"id":"` + testDecoID + `","kind":"tape","style":"pink","startsOn":"2026-12-01","endsOn":"2027-01-12"}`,
	} {
		if rec := decoRequest(a, me, a.HandleCreateDeco, http.MethodPost, "/api/calendar-decos", "", body); rec.Code != http.StatusBadRequest {
			t.Errorf("%s: 400이어야 한다: %d", name, rec.Code)
		}
	}
}
