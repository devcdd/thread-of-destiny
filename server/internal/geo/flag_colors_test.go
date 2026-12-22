package geo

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

func TestSetFlagColors(t *testing.T) {
	a := newDBApp(t)
	me, partner := newTestCouple(t, a)
	stranger, _ := newTestCouple(t, a)
	set := func(u core.User, body string) (int, flagColors) {
		t.Helper()
		r := httptest.NewRequest(http.MethodPut, "/api/map/flag-colors", strings.NewReader(body))
		rec := httptest.NewRecorder()
		httpx.Handler(a.HandleSetFlagColors).ServeHTTP(rec, r.WithContext(context.WithValue(r.Context(), core.CtxKey{}, u)))
		var state mapState
		if rec.Code == http.StatusOK {
			if err := json.Unmarshal(rec.Body.Bytes(), &state); err != nil {
				t.Fatal(err)
			}
		}
		return rec.Code, state.FlagColors
	}
	colorsOf := func(u core.User) flagColors {
		t.Helper()
		state, err := a.MapStateOf(context.Background(), a.DB, u)
		if err != nil {
			t.Fatal(err)
		}
		return state.FlagColors
	}

	if got := colorsOf(me); got != (flagColors{}) {
		t.Fatalf("고르지 않은 규칙은 빈 문자열이어야 한다: %+v", got)
	}
	for _, body := range []string{
		`{"rule":"mine","color":"#5B7FA6"}`,
		`{"rule":"partner","color":"#c4697c"}`,
		`{"rule":"visited","color":"#4f9c9c"}`,
		`{"rule":"revisited","color":"#8a6fb0"}`,
	} {
		if code, _ := set(me, body); code != http.StatusOK {
			t.Fatalf("%s: status = %d", body, code)
		}
	}
	if got, want := colorsOf(me), (flagColors{Mine: "#5b7fa6", Partner: "#c4697c", Visited: "#4f9c9c", Revisited: "#8a6fb0"}); got != want {
		t.Fatalf("got %+v, want %+v", got, want)
	}
	if got, want := colorsOf(partner), (flagColors{Mine: "#c4697c", Partner: "#5b7fa6", Visited: "#4f9c9c", Revisited: "#8a6fb0"}); got != want {
		t.Fatalf("상대 지도에서도 같은 사람의 깃발이 같은 색이어야 한다: got %+v, want %+v", got, want)
	}
	if got := colorsOf(stranger); got != (flagColors{}) {
		t.Fatalf("다른 커플의 색이 바뀌었다: %+v", got)
	}

	if code, got := set(partner, `{"rule":"visited","color":""}`); code != http.StatusOK || got.Visited != "" || got.Revisited != "#8a6fb0" {
		t.Fatalf("빈 색이면 그 규칙만 기본 색으로 되돌려야 한다: %d %+v", code, got)
	}
	for _, body := range []string{`{"rule":"visited","color":"green"}`, `{"rule":"star","color":"#5b7fa6"}`} {
		if code, _ := set(me, body); code != http.StatusBadRequest {
			t.Errorf("%s: status = %d, want 400", body, code)
		}
	}

	if _, err := a.DB.Exec(context.Background(), `update users set couple_id = null where id = $1`, partner.ID); err != nil {
		t.Fatal(err)
	}
	if code, _ := set(me, `{"rule":"partner","color":"#5b7fa6"}`); code != http.StatusNotFound {
		t.Fatalf("상대가 없으면 404여야 한다: %d", code)
	}
}
