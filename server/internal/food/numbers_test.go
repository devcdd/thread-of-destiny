package food

import (
	"context"
	"encoding/json"
	"maps"
	"net/http"
	"net/http/httptest"
	"testing"

	"thread-of-destiny/server/internal/core"
	"thread-of-destiny/server/internal/httpx"
)

func listedNumbers(t *testing.T, a *Service, u core.User) map[string]int {
	t.Helper()
	r := httptest.NewRequest(http.MethodGet, "/api/foods", nil)
	r = r.WithContext(context.WithValue(r.Context(), core.CtxKey{}, u))
	rec := httptest.NewRecorder()
	httpx.Handler(a.HandleListFoods).ServeHTTP(rec, r)
	var list struct{ Items []FoodItem }
	if err := json.Unmarshal(rec.Body.Bytes(), &list); err != nil {
		t.Fatal(err)
	}
	numbers := map[string]int{}
	for _, item := range list.Items {
		numbers[item.Name] = item.No
	}
	return numbers
}

func TestFoodNumbersStay(t *testing.T) {
	a := newDBApp(t)
	me, partner := newTestCouple(t, a)
	other, _ := newTestCouple(t, a)
	create := func(u core.User, name string) (int, FoodItem) {
		t.Helper()
		return sendDay(t, a.HandleCreateFood, u, http.MethodPost, "", "", `{"name":"`+name+`","memo":""}`)
	}

	create(me, "마라탕")
	_, second := create(partner, "소금빵")
	if code, _ := create(me, "소금 빵"); code != http.StatusConflict {
		t.Fatalf("같은 이름은 막아야 합니다: %d", code)
	}
	create(me, "양꼬치")
	if code := sendAs(t, a.HandleDeleteFood, me, http.MethodDelete, second.ID, "", nil); code != http.StatusNoContent {
		t.Fatalf("지우기 %d", code)
	}
	if _, fourth := create(partner, "딤섬"); fourth.No != 4 {
		t.Fatalf("지운 번호를 다시 쓰지 않아야 합니다: %d", fourth.No)
	}
	if got, want := listedNumbers(t, a, me), map[string]int{"마라탕": 1, "양꼬치": 3, "딤섬": 4}; !maps.Equal(got, want) {
		t.Fatalf("앞의 음식을 지워도 번호가 그대로여야 합니다: %v, want %v", got, want)
	}
	if _, first := create(other, "마라탕"); first.No != 1 {
		t.Fatalf("번호는 커플마다 1부터 세야 합니다: %d", first.No)
	}
}

func TestSchemaNumbersFoods(t *testing.T) {
	a := newDBApp(t)
	me, _ := newTestCouple(t, a)
	other, _ := newTestCouple(t, a)
	ctx := context.Background()
	exec := func(sql string, args ...any) {
		t.Helper()
		if _, err := a.DB.Exec(ctx, sql, args...); err != nil {
			t.Fatal(err)
		}
	}
	// 번호를 저장하기 전에는 추가한 순서가 곧 화면에 보이는 번호였다.
	exec(`insert into food_items (couple_id, author_id, name, created_at) values
		($1, $2, '둘째', now() - interval '2 days'), ($1, $2, '첫째', now() - interval '3 days'), ($1, $2, '셋째', now() - interval '1 day')`, me.CoupleID, me.ID)
	exec(`insert into food_items (couple_id, author_id, name) values ($1, $2, '첫째')`, other.CoupleID, other.ID)
	exec(core.SchemaSQL)
	exec(core.SchemaSQL)
	if got, want := listedNumbers(t, a, me), map[string]int{"첫째": 1, "둘째": 2, "셋째": 3}; !maps.Equal(got, want) {
		t.Fatalf("지금 보이는 번호로 채워야 합니다: %v, want %v", got, want)
	}
	if got := listedNumbers(t, a, other); got["첫째"] != 1 {
		t.Fatalf("번호는 커플마다 1부터 세야 합니다: %v", got)
	}

	// 번호를 모르는 버전으로 되돌린 사이에 하나를 지우고 하나를 추가했다.
	exec(`delete from food_items where couple_id = $1 and name = '셋째'`, me.CoupleID)
	exec(`insert into food_items (couple_id, author_id, name) values ($1, $2, '넷째')`, me.CoupleID, me.ID)
	exec(core.SchemaSQL)
	if got, want := listedNumbers(t, a, me), map[string]int{"첫째": 1, "둘째": 2, "넷째": 4}; !maps.Equal(got, want) {
		t.Fatalf("번호가 없는 것만 뒤에 이어 붙여야 합니다: %v, want %v", got, want)
	}
	if _, next := sendDay(t, a.HandleCreateFood, me, http.MethodPost, "", "", `{"name":"다섯째","memo":""}`); next.No != 5 {
		t.Fatalf("새로 추가한 것은 그다음 번호여야 합니다: %d", next.No)
	}
}
