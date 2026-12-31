package seed

import (
	"context"
	"encoding/json"
	"fmt"
	"net/http"
	"net/http/httptest"
	"slices"
	"strings"
	"testing"

	"thread-of-destiny/server/internal/chat"
	"thread-of-destiny/server/internal/core"
	"thread-of-destiny/server/internal/httpx"
	"thread-of-destiny/server/internal/pet"
)

// 시드의 두 집에 놓인 가구가 자유 배치로 저장한 뒤에도 빠지지 않고 다시 읽힌다.
func TestSeedHomesKeepFurniture(t *testing.T) {
	a := newSeededApp(t)
	ctx := context.Background()
	pets := &pet.Service{App: a.App, Chat: &chat.Service{App: a.App}}
	request := func(h httpx.Handler, u core.User, body string) (room struct {
		Home      map[string]any   `json:"home"`
		HomeItems []map[string]any `json:"homeItems"`
	}) {
		t.Helper()
		r := httptest.NewRequest(http.MethodPost, "/", strings.NewReader(body))
		rec := httptest.NewRecorder()
		h.ServeHTTP(rec, r.WithContext(context.WithValue(r.Context(), core.CtxKey{}, u)))
		if rec.Code != http.StatusOK {
			t.Fatalf("%d %s", rec.Code, rec.Body)
		}
		if err := json.Unmarshal(rec.Body.Bytes(), &room); err != nil {
			t.Fatal(err)
		}
		return room
	}
	for caretaker, want := range map[string][]string{"female": {"lamp", "shelf"}, "male": {"frame", "plant", "rug"}} {
		u, err := core.ScanUser(a.DB.QueryRow(ctx, `select `+core.UserCols+` from users where dev_key = $1`, caretaker))
		if err != nil {
			t.Fatal(err)
		}
		before := request(pets.HandleGetPet, u, "")
		if before.HomeItems != nil {
			t.Fatalf("%s: 자유 배치로 저장한 적이 없는데 homeItems가 있습니다: %v", caretaker, before.HomeItems)
		}
		home, _ := json.Marshal(before.Home)
		var items []string
		for i, name := range want {
			items = append(items, fmt.Sprintf(`{"name":%q,"x":%d,"y":210}`, name, i*50))
		}
		request(pets.HandlePutPartnerHome, u, `{"home":`+string(home)+`,"homeItems":[`+strings.Join(items, ",")+`]}`)
		var got []string
		for _, item := range request(pets.HandleGetPet, u, "").HomeItems {
			got = append(got, item["name"].(string))
		}
		if !slices.Equal(got, want) {
			t.Errorf("%s가 꾸미는 방: %v, 기대 %v", caretaker, got, want)
		}
	}
}
