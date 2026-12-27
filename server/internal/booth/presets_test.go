package booth

import (
	"fmt"
	"net/http"
	"testing"

	"thread-of-destiny/server/internal/httpx"
)

func TestPresetsAreSharedDedupedAndLimited(t *testing.T) {
	a := newDBApp(t)
	me, partner := newTestCouple(t, a)
	create := httpx.Handler(a.HandleCreatePreset)
	list := httpx.Handler(a.HandleListPresets)
	remove := httpx.Handler(a.HandleDeletePreset)
	style := `{"v":1,"layout":"s4","frameId":"film","tone":1,"caption":{"kind":"custom","custom":"우리 둘"}}`

	rec := call(t, create, me, http.MethodPost, "/api/booth/presets", []byte(style), "")
	if rec.Code != http.StatusCreated {
		t.Fatalf("저장해야 한다: %d %s", rec.Code, rec.Body)
	}
	saved := decode[Preset](t, rec)
	// 키 순서가 달라도 같은 세팅이다.
	again := call(t, create, partner, http.MethodPost, "/api/booth/presets", []byte(`{"caption":{"custom":"우리 둘","kind":"custom"},"tone":1,"frameId":"film","layout":"s4","v":1}`), "")
	if again.Code != http.StatusOK || decode[Preset](t, again).ID != saved.ID {
		t.Fatalf("같은 세팅은 다시 넣지 않고 있던 것을 줘야 한다: %d %s", again.Code, again.Body)
	}
	got := decode[[]Preset](t, call(t, list, partner, http.MethodGet, "/api/booth/presets", nil, ""))
	if len(got) != 1 || got[0].AuthorID != me.ID {
		t.Fatalf("상대도 같은 세팅을 봐야 한다: %+v", got)
	}

	for _, bad := range []string{`not json`, `[1,2]`, `"text"`} {
		if rec := call(t, create, me, http.MethodPost, "/api/booth/presets", []byte(bad), ""); rec.Code != http.StatusBadRequest {
			t.Fatalf("객체가 아니면 막아야 한다 %q: %d", bad, rec.Code)
		}
	}
	for i := 1; i < maxPresets; i++ {
		if rec := call(t, create, me, http.MethodPost, "/api/booth/presets", []byte(fmt.Sprintf(`{"tone":%d}`, i)), ""); rec.Code != http.StatusCreated {
			t.Fatalf("%d번째 세팅 = %d %s", i+1, rec.Code, rec.Body)
		}
	}
	if rec := call(t, create, me, http.MethodPost, "/api/booth/presets", []byte(`{"tone":99}`), ""); rec.Code != http.StatusConflict {
		t.Fatalf("%d개를 넘으면 막아야 한다: %d", maxPresets, rec.Code)
	}

	if rec := call(t, remove, partner, http.MethodDelete, "/api/booth/presets/"+saved.ID, nil, saved.ID); rec.Code != http.StatusNoContent {
		t.Fatalf("상대가 저장한 세팅도 지워야 한다: %d %s", rec.Code, rec.Body)
	}
	if rec := call(t, remove, partner, http.MethodDelete, "/api/booth/presets/"+saved.ID, nil, saved.ID); rec.Code != http.StatusNotFound {
		t.Fatalf("이미 지운 세팅은 404여야 한다: %d", rec.Code)
	}
	stranger, _ := newTestCouple(t, a)
	if got := decode[[]Preset](t, call(t, list, stranger, http.MethodGet, "/api/booth/presets", nil, "")); len(got) != 0 {
		t.Fatalf("다른 커플의 세팅이 보였다: %+v", got)
	}
}
