package schedule

import (
	"context"
	"encoding/json"
	"fmt"
	"net/http"
	"net/http/httptest"
	"slices"
	"strings"
	"testing"

	"github.com/jackc/pgx/v5"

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
		"id":      `{"id":"1","kind":"tape","style":"pink","startsOn":"2026-12-01","endsOn":"2026-12-01"}`,
		"종류":      `{"id":"` + testDecoID + `","kind":"frame","style":"pink","startsOn":"2026-12-01","endsOn":"2026-12-01"}`,
		"무늬":      `{"id":"` + testDecoID + `","kind":"tape","style":"url(x)","startsOn":"2026-12-01","endsOn":"2026-12-01"}`,
		"거꾸로":     `{"id":"` + testDecoID + `","kind":"tape","style":"pink","startsOn":"2026-12-02","endsOn":"2026-12-01"}`,
		"테이프 투명도": `{"id":"` + testDecoID + `","kind":"tape","style":"pink","startsOn":"2026-12-01","endsOn":"2026-12-01","color":"#f0899d","opacity":15}`,
		"테이프 색 꼴": `{"id":"` + testDecoID + `","kind":"tape","style":"check","startsOn":"2026-12-01","endsOn":"2026-12-01","color":"red"}`,
		"색만":      `{"id":"` + testDecoID + `","kind":"fill","style":"solid","startsOn":"2026-12-01","endsOn":"2026-12-01","color":"#f0899d"}`,
		"너무 긴 것":  `{"id":"` + testDecoID + `","kind":"tape","style":"pink","startsOn":"2026-12-01","endsOn":"2027-01-12"}`,
	} {
		if rec := decoRequest(a, me, a.HandleCreateDeco, http.MethodPost, "/api/calendar-decos", "", body); rec.Code != http.StatusBadRequest {
			t.Errorf("%s: 400이어야 한다: %d", name, rec.Code)
		}
	}
}

func TestSaveDecoChanges(t *testing.T) {
	a := newDBApp(t)
	me, partner := newTestCouple(t, a)
	stranger, _ := newTestCouple(t, a)
	id := func(n int) string { return fmt.Sprintf("0b7e9d64-3c1f-4a52-8d3e-5f6a7b8c9d%02d", n) }
	tape := func(n int, start, end string) string {
		return `{"id":"` + id(n) + `","kind":"tape","style":"pink-check","startsOn":"` + start + `","endsOn":"` + end + `"}`
	}
	piece := func(n int, start, end string) string {
		return `{"id":"` + id(n) + `","startsOn":"` + start + `","endsOn":"` + end + `"}`
	}
	save := func(u core.User, added, cutPieces string) int {
		body := `{"added":[` + added + `],"cuts":[{"id":"` + id(50) + `","pieces":[` + cutPieces + `]}]}`
		return decoRequest(a, u, a.HandleSaveDecoChanges, http.MethodPost, "/api/calendar-decos/changes", "", body).Code
	}
	expect := func(want ...string) {
		t.Helper()
		rows, err := a.DB.Query(context.Background(), `select right(id::text, 2) || ' ' || to_char(starts_on, 'DD') || '-' || to_char(ends_on, 'DD') || case when created_by = $2 then ' me' else ' partner' end
			from calendar_decos where couple_id = $1 order by created_at, id`, me.CoupleID, me.ID)
		if err != nil {
			t.Fatal(err)
		}
		got, err := pgx.CollectRows(rows, pgx.RowTo[string])
		if err != nil {
			t.Fatal(err)
		}
		if !slices.Equal(got, want) {
			t.Fatalf("저장된 것이 다르다: %v, 바란 것 %v", got, want)
		}
	}

	if code := save(stranger, `{"id":"`+id(1)+`","kind":"tape","style":"check","color":"#d9544d","startsOn":"2026-12-07","endsOn":"2026-12-07"}`, ""); code != http.StatusNoContent {
		t.Fatalf("테이프는 색만 골라 붙일 수 있어야 한다: %d", code)
	}

	// id 순서와 반대로 보내서, 붙인 순서가 id가 아니라 보낸 순서로 남는지 본다.
	if code := save(me, tape(50, "2026-12-07", "2026-12-20")+`,`+tape(40, "2026-12-15", "2026-12-16"), ""); code != http.StatusNoContent {
		t.Fatalf("붙이지 못했다: %d", code)
	}
	expect("50 07-20 me", "40 15-16 me")

	left, right := piece(61, "2026-12-07", "2026-12-09"), piece(62, "2026-12-11", "2026-12-20")
	for name, c := range map[string]struct {
		added, pieces string
		code          int
	}{
		"밖으로 나간 조각":  {"", piece(61, "2026-12-06", "2026-12-09"), http.StatusBadRequest},
		"겹친 조각":      {"", left + `,` + piece(62, "2026-12-09", "2026-12-20"), http.StatusBadRequest},
		"이미 쓰는 id":   {"", left + `,` + piece(40, "2026-12-11", "2026-12-20"), http.StatusConflict},
		"붙일 수 없는 기간": {tape(70, "2026-12-05", "2026-12-04"), left, http.StatusBadRequest},
	} {
		if code := save(me, c.added, c.pieces); code != c.code {
			t.Errorf("%s: %d이어야 한다: %d", name, c.code, code)
		}
	}
	if code := save(stranger, "", left); code != http.StatusNoContent {
		t.Fatalf("없는 꾸미기는 넘어가야 한다: %d", code)
	}
	expect("50 07-20 me", "40 15-16 me")

	// 응답을 받지 못해 같은 것을 다시 보내도 결과가 같다.
	for range 2 {
		if code := save(partner, tape(30, "2026-12-25", "2026-12-26"), left+`,`+right); code != http.StatusNoContent {
			t.Fatalf("상대가 붙인 것도 자를 수 있어야 한다: %d", code)
		}
		expect("61 07-09 me", "62 11-20 me", "40 15-16 me", "30 25-26 partner")
	}
}

func TestPrivateDecos(t *testing.T) {
	a := newDBApp(t)
	me, partner := newTestCouple(t, a)
	const target = "/api/calendar-decos"
	id := func(n int) string { return fmt.Sprintf("0b7e9d64-3c1f-4a52-8d3e-5f6a7b8c9d%02d", n) }
	deco := func(n int, isPrivate bool) string {
		return fmt.Sprintf(`{"id":"%s","kind":"tape","style":"check","startsOn":"2026-12-07","endsOn":"2026-12-10","isPrivate":%t}`, id(n), isPrivate)
	}
	change := func(u core.User, body string) {
		t.Helper()
		if rec := decoRequest(a, u, a.HandleSaveDecoChanges, http.MethodPost, target+"/changes", "", body); rec.Code != http.StatusNoContent {
			t.Fatalf("저장해야 한다: %d %s", rec.Code, rec.Body)
		}
	}
	expect := func(u core.User, want ...string) {
		t.Helper()
		var out struct {
			Decos []Deco `json:"decos"`
		}
		rec := decoRequest(a, u, a.HandleListDecos, http.MethodGet, target+"?from=2026-12-01&to=2026-12-31", "", "")
		if err := json.Unmarshal(rec.Body.Bytes(), &out); err != nil {
			t.Fatal(err)
		}
		var got []string
		for _, d := range out.Decos {
			owner := "shared"
			if d.OwnerID != nil && *d.OwnerID == me.ID {
				owner = "mine"
			}
			got = append(got, d.ID[len(d.ID)-2:]+" "+owner)
		}
		if !slices.Equal(got, want) {
			t.Fatalf("보이는 것이 다르다: %v, 바란 것 %v", got, want)
		}
	}

	change(me, `{"added":[`+deco(10, true)+`,`+deco(20, false)+`]}`)
	expect(me, "10 mine", "20 shared")
	expect(partner, "20 shared")

	// 상대가 id를 알아도 지우거나 자르거나 받아 볼 수 없다.
	if rec := decoRequest(a, partner, a.HandleDeleteDeco, http.MethodDelete, target+"/"+id(10), id(10), ""); rec.Code != http.StatusNotFound {
		t.Fatalf("상대의 개인 꾸미기는 지울 수 없어야 한다: %d", rec.Code)
	}
	if rec := decoRequest(a, partner, a.HandleCreateDeco, http.MethodPost, target, "", deco(10, true)); rec.Code != http.StatusConflict {
		t.Fatalf("상대의 개인 꾸미기를 돌려주면 안 된다: %d", rec.Code)
	}
	change(partner, `{"cuts":[{"id":"`+id(10)+`","pieces":[]}]}`)
	expect(me, "10 mine", "20 shared")

	// 자르고 남은 조각도 개인 것이다.
	change(me, `{"cuts":[{"id":"`+id(10)+`","pieces":[{"id":"`+id(11)+`","startsOn":"2026-12-07","endsOn":"2026-12-08"}]}]}`)
	expect(me, "11 mine", "20 shared")
	expect(partner, "20 shared")
}
