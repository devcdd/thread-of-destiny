package pet

import (
	"fmt"
	"net/http"
	"sync"
	"testing"

	"thread-of-destiny/server/internal/core"
	"thread-of-destiny/server/internal/httpx"
)

// 두 사람이 같은 순간에 서로의 캐릭터를 돌보거나 꾸며도, 서로의 행을 기다리다 한쪽이 실패하지 않는다.
func TestBothActAtOnce(t *testing.T) {
	a := newDBApp(t)
	one, two := newTestCouple(t, a)
	couple := []core.User{one, two}
	for _, u := range couple {
		grantTestPoints(t, a, u.ID, 1_000_000)
		if rec := call(a.HandlePickPetGender, u, `{"gender":"female"}`); rec.Code != http.StatusOK {
			t.Fatalf("%d %s", rec.Code, rec.Body)
		}
	}
	for _, tt := range []struct {
		name    string
		handler httpx.Handler
		body    func(i int) string
	}{
		{"안아주기", a.HandlePetCare, func(int) string { return `{"action":"hug"}` }},
		{"사서 입히기", a.HandlePetCheckout, func(int) string { return `{"ids":["hat:cap"],"character":` + testCharacterWithCap + `}` }},
		{"이름 짓기", a.HandleRenamePet, func(i int) string { return fmt.Sprintf(`{"name":"별%d"}`, i) }},
		{"성별 바꾸기", a.HandleSwapPetGender, func(int) string { return "" }},
	} {
		for i := range 20 {
			var wg sync.WaitGroup
			for _, u := range couple {
				wg.Go(func() {
					if rec := call(tt.handler, u, tt.body(i)); rec.Code != http.StatusOK {
						t.Errorf("%s: %d %s", tt.name, rec.Code, rec.Body)
					}
				})
			}
			wg.Wait()
			if t.Failed() {
				break
			}
		}
	}
}
