package schedule

import (
	"encoding/json"
	"net/http"
	"testing"

	"thread-of-destiny/server/internal/core"
)

func TestDecoPresets(t *testing.T) {
	a := newDBApp(t)
	me, partner := newTestCouple(t, a)
	stranger, _ := newTestCouple(t, a)
	const target = "/api/calendar-deco-presets"
	put := func(u core.User, body string) int {
		return decoRequest(a, u, a.HandlePutDecoPreset, http.MethodPut, target+"/"+testDecoID, testDecoID, body).Code
	}
	list := func(u core.User) []DecoPreset {
		t.Helper()
		var out struct {
			Presets []DecoPreset `json:"presets"`
		}
		if err := json.Unmarshal(decoRequest(a, u, a.HandleListDecoPresets, http.MethodGet, target, "", "").Body.Bytes(), &out); err != nil {
			t.Fatal(err)
		}
		return out.Presets
	}

	if code := put(me, `{"style":"solid","color":"#f0899d","opacity":15}`); code != http.StatusNoContent {
		t.Fatalf("저장해야 한다: %d", code)
	}
	if code := put(partner, `{"style":"dot","color":"#7fb2e5","opacity":30}`); code != http.StatusNoContent {
		t.Fatalf("상대가 저장한 것도 고칠 수 있어야 한다: %d", code)
	}
	if code := put(stranger, `{"style":"solid","color":"#000000","opacity":100}`); code != http.StatusNotFound {
		t.Fatalf("다른 커플의 것은 고칠 수 없어야 한다: %d", code)
	}
	if got := list(me); len(got) != 1 || got[0].Style != "dot" || got[0].Color != "#7fb2e5" || got[0].Opacity != 30 || got[0].OwnerID != nil {
		t.Fatalf("고친 값이 공용으로 보여야 한다: %+v", got)
	}
	if got := list(stranger); len(got) != 0 {
		t.Fatalf("다른 커플에게 보이면 안 된다: %+v", got)
	}
	for _, body := range []string{`{"style":"solid","color":"red","opacity":15}`, `{"style":"solid","color":"#f0899d","opacity":4}`, `{"style":"solid","color":"#f0899d","opacity":101}`} {
		if code := put(me, body); code != http.StatusBadRequest {
			t.Errorf("%s: 400이어야 한다: %d", body, code)
		}
	}

	// 저장한 배경으로 깐 것은 저장한 배경을 지워도 남는다.
	deco := `{"id":"` + testDecoID + `","kind":"fill","style":"dot","startsOn":"2026-12-01","endsOn":"2026-12-02","color":"#7fb2e5","opacity":30}`
	if rec := decoRequest(a, me, a.HandleCreateDeco, http.MethodPost, "/api/calendar-decos", "", deco); rec.Code != http.StatusCreated {
		t.Fatalf("직접 고른 색으로 깔 수 있어야 한다: %d", rec.Code)
	}
	if rec := decoRequest(a, partner, a.HandleDeleteDecoPreset, http.MethodDelete, target+"/"+testDecoID, testDecoID, ""); rec.Code != http.StatusNoContent {
		t.Fatalf("상대가 저장한 것도 지울 수 있어야 한다: %d", rec.Code)
	}
	var decos struct {
		Decos []Deco `json:"decos"`
	}
	rec := decoRequest(a, me, a.HandleListDecos, http.MethodGet, "/api/calendar-decos?from=2026-12-01&to=2026-12-31", "", "")
	if err := json.Unmarshal(rec.Body.Bytes(), &decos); err != nil || len(decos.Decos) != 1 || decos.Decos[0].Color == nil || *decos.Decos[0].Opacity != 30 {
		t.Fatalf("깐 배경에 색과 투명도가 남아야 한다: %v %s", err, rec.Body)
	}
}
