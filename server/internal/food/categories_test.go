package food

import (
	"context"
	"encoding/json"
	"fmt"
	"net/http"
	"net/http/httptest"
	"slices"
	"strings"
	"testing"
	"time"

	"thread-of-destiny/server/internal/core"
	"thread-of-destiny/server/internal/httpx"
)

// sendAs는 u로 h를 부르고, 성공했으면 답을 out에 읽는다.
func sendAs(t *testing.T, h httpx.Handler, u core.User, method, id, body string, out any) int {
	t.Helper()
	r := httptest.NewRequest(method, "/", strings.NewReader(body))
	r.SetPathValue("id", id)
	rec := httptest.NewRecorder()
	h.ServeHTTP(rec, r.WithContext(context.WithValue(r.Context(), core.CtxKey{}, u)))
	if out != nil && rec.Code < 300 {
		if err := json.Unmarshal(rec.Body.Bytes(), out); err != nil {
			t.Fatal(err)
		}
	}
	return rec.Code
}

func TestCustomCategories(t *testing.T) {
	a := newDBApp(t)
	super, partner := newTestCouple(t, a)
	stranger, _ := newTestCouple(t, a)
	super.PremiumLevel, partner.PremiumLevel, stranger.PremiumLevel = core.LevelSuper, core.LevelPremium, core.LevelSuper
	list := func() (res struct {
		Items      []FoodItem
		Categories []Category
	}) {
		t.Helper()
		if code := sendAs(t, a.HandleListFoods, partner, http.MethodGet, "", "", &res); code != http.StatusOK {
			t.Fatalf("먹도감을 받지 못했습니다: %d", code)
		}
		return res
	}

	if code := sendAs(t, a.HandleCreateCategory, partner, http.MethodPost, "", `{"name":"주류"}`, nil); code != http.StatusForbidden {
		t.Fatalf("슈퍼 프리미엄이 아니면 카테고리를 추가하지 못해야 합니다: %d", code)
	}
	var alcohol, snack, theirs Category
	if code := sendAs(t, a.HandleCreateCategory, super, http.MethodPost, "", `{"name":" 주류 "}`, &alcohol); code != http.StatusCreated || alcohol.Name != "주류" {
		t.Fatalf("슈퍼 프리미엄은 카테고리를 추가할 수 있어야 합니다: %d %+v", code, alcohol)
	}
	sendAs(t, a.HandleCreateCategory, super, http.MethodPost, "", `{"name":"Snack bar"}`, &snack)
	sendAs(t, a.HandleCreateCategory, stranger, http.MethodPost, "", `{"name":"주류"}`, &theirs)
	for body, want := range map[string]int{
		`{"name":"주 류"}`:          http.StatusConflict,
		`{"name":"SNACKBAR"}`:     http.StatusConflict,
		`{"name":"디 저트"}`:         http.StatusConflict,
		`{"name":"  "}`:           http.StatusBadRequest,
		`{"name":"열한 글자가 넘는 이름"}`: http.StatusBadRequest,
	} {
		if code := sendAs(t, a.HandleCreateCategory, super, http.MethodPost, "", body, nil); code != want {
			t.Errorf("%s: %d여야 하는데 %d입니다", body, want, code)
		}
	}
	if got := list().Categories; !slices.Equal(got, []Category{alcohol, snack}) {
		t.Fatalf("상대에게도 추가한 순서대로 보여야 합니다: %+v", got)
	}

	var wine FoodItem
	code := sendAs(t, a.HandleCreateFood, partner, http.MethodPost, "", `{"name":"와인","categories":["`+snack.ID+`","`+alcohol.ID+`","`+theirs.ID+`","western","없는 카테고리"]}`, &wine)
	if want := []string{"western", alcohol.ID, snack.ID}; code != http.StatusCreated || !slices.Equal(wine.Categories, want) {
		t.Fatalf("등급과 상관없이 우리 커플의 카테고리만 순서대로 달려야 합니다: %d %v", code, wine.Categories)
	}
	sendAs(t, a.HandleUpdateFood, partner, http.MethodPut, wine.ID, `{"name":"레드 와인"}`, &wine)
	if want := []string{"western", alcohol.ID, snack.ID}; wine.Name != "레드 와인" || !slices.Equal(wine.Categories, want) {
		t.Fatalf("카테고리를 보내지 않으면 그대로 두어야 합니다: %+v", wine)
	}
	sendAs(t, a.HandleUpdateFood, partner, http.MethodPut, wine.ID, `{"name":"레드 와인","categories":[]}`, &wine)
	if len(wine.Categories) != 0 {
		t.Fatalf("모두 뺄 수 있어야 합니다: %v", wine.Categories)
	}
	sendAs(t, a.HandleUpdateFood, partner, http.MethodPut, wine.ID, `{"name":"레드 와인","categories":["`+alcohol.ID+`","western"]}`, &wine)
	if !slices.Equal(wine.Categories, []string{"western", alcohol.ID}) {
		t.Fatalf("뺀 카테고리를 다시 달 수 있어야 합니다: %v", wine.Categories)
	}

	if code := sendAs(t, a.HandleRenameCategory, partner, http.MethodPut, alcohol.ID, `{"name":"술"}`, nil); code != http.StatusForbidden {
		t.Errorf("슈퍼 프리미엄이 아니면 이름을 고치지 못해야 합니다: %d", code)
	}
	if code := sendAs(t, a.HandleRenameCategory, super, http.MethodPut, alcohol.ID, `{"name":"snack BAR"}`, nil); code != http.StatusConflict {
		t.Errorf("다른 카테고리와 같은 이름으로 고치지 못해야 합니다: %d", code)
	}
	if code := sendAs(t, a.HandleRenameCategory, stranger, http.MethodPut, alcohol.ID, `{"name":"술"}`, nil); code != http.StatusNotFound {
		t.Errorf("다른 커플의 이름은 고치지 못해야 합니다: %d", code)
	}
	if code := sendAs(t, a.HandleRenameCategory, super, http.MethodPut, alcohol.ID, `{"name":"술"}`, &alcohol); code != http.StatusOK || alcohol.Name != "술" {
		t.Errorf("이름을 고칠 수 있어야 합니다: %d %+v", code, alcohol)
	}

	if code := sendAs(t, a.HandleDeleteCategory, partner, http.MethodDelete, alcohol.ID, "", nil); code != http.StatusForbidden {
		t.Errorf("슈퍼 프리미엄이 아니면 지우지 못해야 합니다: %d", code)
	}
	if code := sendAs(t, a.HandleDeleteCategory, stranger, http.MethodDelete, alcohol.ID, "", nil); code != http.StatusNotFound {
		t.Errorf("다른 커플의 카테고리는 지우지 못해야 합니다: %d", code)
	}
	if code := sendAs(t, a.HandleDeleteCategory, super, http.MethodDelete, alcohol.ID, "", nil); code != http.StatusNoContent {
		t.Fatalf("지울 수 있어야 합니다: %d", code)
	}
	if got := list(); !slices.Equal(got.Categories, []Category{snack}) || len(got.Items) != 1 || !slices.Equal(got.Items[0].Categories, []string{"western"}) {
		t.Fatalf("지우면 음식은 남고 그 카테고리만 빠져야 합니다: %+v", got)
	}
	code = sendAs(t, a.HandleUpdateFood, partner, http.MethodPut, wine.ID, `{"name":"레드 와인","categories":["`+alcohol.ID+`","western"]}`, &wine)
	if code != http.StatusOK || !slices.Equal(wine.Categories, []string{"western"}) {
		t.Fatalf("그 사이 지워진 카테고리를 보내도 음식은 저장돼야 합니다: %d %v", code, wine.Categories)
	}
}

func TestDeleteCategoryWaitsForFoodBeingSaved(t *testing.T) {
	a := newDBApp(t)
	super, _ := newTestCouple(t, a)
	super.PremiumLevel = core.LevelSuper
	ctx := context.Background()
	var alcohol Category
	sendAs(t, a.HandleCreateCategory, super, http.MethodPost, "", `{"name":"주류"}`, &alcohol)

	tx, err := a.DB.Begin(ctx)
	if err != nil {
		t.Fatal(err)
	}
	defer tx.Rollback(ctx)
	if _, err := tx.Exec(ctx, `insert into food_items (couple_id, author_id, name, custom_categories) values ($1, $2, '와인', `+pickCategories("$1", "$3")+`)`,
		super.CoupleID, super.ID, []string{alcohol.ID}); err != nil {
		t.Fatal(err)
	}
	deleted := make(chan int, 1)
	go func() { deleted <- sendAs(t, a.HandleDeleteCategory, super, http.MethodDelete, alcohol.ID, "", nil) }()
	select {
	case code := <-deleted:
		t.Fatalf("음식을 다 쓰기 전에 지워졌습니다: %d", code)
	case <-time.After(200 * time.Millisecond):
	}
	if err := tx.Commit(ctx); err != nil {
		t.Fatal(err)
	}
	if code := <-deleted; code != http.StatusNoContent {
		t.Fatalf("음식을 다 쓴 뒤에는 지워져야 합니다: %d", code)
	}
	var left int
	if err := a.DB.QueryRow(ctx, `select cardinality(custom_categories) from food_items`).Scan(&left); err != nil || left != 0 {
		t.Fatalf("지운 카테고리가 음식에 남았습니다: %d %v", left, err)
	}
}

func TestCategoriesFull(t *testing.T) {
	a := newDBApp(t)
	super, _ := newTestCouple(t, a)
	super.PremiumLevel = core.LevelSuper
	for i := range categoriesMax {
		if code := sendAs(t, a.HandleCreateCategory, super, http.MethodPost, "", fmt.Sprintf(`{"name":"카테고리 %d"}`, i), nil); code != http.StatusCreated {
			t.Fatalf("%d번째 카테고리를 추가하지 못했습니다: %d", i+1, code)
		}
	}
	if code := sendAs(t, a.HandleCreateCategory, super, http.MethodPost, "", `{"name":"하나 더"}`, nil); code != http.StatusConflict {
		t.Fatalf("%d개를 넘기지 못해야 합니다: %d", categoriesMax, code)
	}
}

func TestSchemaMovesAlcohol(t *testing.T) {
	a := newDBApp(t)
	first, _ := newTestCouple(t, a)
	second, _ := newTestCouple(t, a)
	third, _ := newTestCouple(t, a)
	ctx := context.Background()
	exec := func(sql string, args ...any) {
		t.Helper()
		if _, err := a.DB.Exec(ctx, sql, args...); err != nil {
			t.Fatal(err)
		}
	}
	// 주류가 늘 있는 카테고리였던 DB의 제약
	exec(`alter table food_items drop constraint food_items_categories_check`)
	exec(`alter table food_items add constraint food_items_categories_check check (categories <@ array['korean', 'western', 'chinese', 'japanese', 'asian', 'dessert', 'alcohol'])`)
	exec(`insert into food_items (couple_id, author_id, name, categories) values ($1, $2, '와인', '{western,alcohol}'), ($1, $2, '하이볼', '{alcohol}'), ($1, $2, '파스타', '{western}')`, first.CoupleID, first.ID)
	exec(`insert into food_categories (couple_id, name) values ($1, '주 류')`, second.CoupleID)
	exec(`insert into food_items (couple_id, author_id, name, categories) values ($1, $2, '막걸리', '{alcohol}')`, second.CoupleID, second.ID)
	// 이전 버전으로 되돌린 사이에 주류를 다시 단 음식은 양쪽에 다 있다.
	exec(`insert into food_items (couple_id, author_id, name, categories, custom_categories) values ($1, $2, '소주', '{alcohol}', array(select id from food_categories where couple_id = $1))`, second.CoupleID, second.ID)
	exec(`insert into food_items (couple_id, author_id, name) values ($1, $2, '쌀국수')`, third.CoupleID, third.ID)

	// 서버가 뜰 때마다 스키마를 다시 돌린다.
	exec(core.SchemaSQL)
	exec(core.SchemaSQL)

	want := map[string]string{"와인": "western,주류", "하이볼": "주류", "파스타": "western", "막걸리": "주 류", "소주": "주 류", "쌀국수": ""}
	rows, err := a.DB.Query(ctx, `select f.name, array_to_string(f.categories || array(select c.name from unnest(f.custom_categories) picked join food_categories c on c.id = picked and c.couple_id = f.couple_id), ',') from food_items f`)
	if err != nil {
		t.Fatal(err)
	}
	defer rows.Close()
	for rows.Next() {
		var name, got string
		if err := rows.Scan(&name, &got); err != nil {
			t.Fatal(err)
		}
		if got != want[name] {
			t.Errorf("%s: %q여야 하는데 %q입니다", name, want[name], got)
		}
	}
	var categories int
	if err := a.DB.QueryRow(ctx, `select count(*) from food_categories`).Scan(&categories); err != nil || categories != 2 {
		t.Errorf("주류를 단 커플마다 하나씩만 있어야 합니다: %d %v", categories, err)
	}
}
