package food

import (
	"context"
	"errors"
	"fmt"
	"net/http"
	"slices"
	"strings"
	"unicode/utf8"

	"github.com/jackc/pgx/v5"

	"thread-of-destiny/server/internal/core"
	"thread-of-destiny/server/internal/httpx"
)

const (
	categoryNameMaxRunes = 10
	// 커플마다 직접 추가할 수 있는 카테고리 수. 음식 폼과 위쪽 태그 줄이 카테고리로 덮이지 않게 막는다.
	categoriesMax = 20
)

const categoryNotFound = "카테고리를 찾지 못했어요"

var (
	errCategorySuperOnly = httpx.Error(http.StatusForbidden, "슈퍼 프리미엄에서만 쓸 수 있어요")
	errCategoryTaken     = httpx.Error(http.StatusConflict, "이미 있는 카테고리예요")
	errCategoriesFull    = httpx.Error(http.StatusConflict, fmt.Sprintf("카테고리는 %d개까지 추가할 수 있어요", categoriesMax))
)

// 늘 있는 카테고리가 화면에 보이는 이름. 직접 추가할 때 같은 이름을 막는 데 쓴다. 화면의 FOOD_CATEGORIES와 같다.
var fixedCategoryNames = []string{"한식", "양식", "중식", "일식", "아시안", "디저트"}

// Category는 두 사람이 먹도감에 직접 추가한 카테고리다. 추가하고 고치고 지우는 것은 슈퍼 프리미엄만 하고, 음식에 다는 것은 두 사람 모두 한다.
type Category struct {
	ID   string `json:"id"`
	Name string `json:"name"`
}

// FixedCategories는 화면이 보낸 sent 가운데 늘 있는 카테고리만 FoodCategories 순서로 고른다. sent가 nil이어도 빈 배열을 준다.
func FixedCategories(sent []string) []string {
	return slices.DeleteFunc(slices.Clone(FoodCategories), func(c string) bool { return !slices.Contains(sent, c) })
}

// PickCategories는 화면이 보낸 sent 가운데 그 커플이 직접 추가한 카테고리만 추가한 순서대로 고르는 SQL이다. couple과 sent에는 $1 같은 자리를 넘긴다.
// 음식을 고치는 사이 상대가 지운 카테고리는 조용히 빠진다. 음식을 다 쓸 때까지 줄을 잠가서, 지우기와 겹쳐도 지운 id가 음식에 남지 않는다.
func PickCategories(couple, sent string) string {
	return `array(select c.id from food_categories c where c.couple_id = ` + couple + ` and c.id::text = any(` + sent + `::text[]) order by c.created_at, c.id for key share)`
}

func (a *Service) categoriesOf(ctx context.Context, coupleID *string) ([]Category, error) {
	rows, err := a.DB.Query(ctx, `select id::text, name from food_categories where couple_id = $1 order by created_at, id`, coupleID)
	if err != nil {
		return nil, err
	}
	return pgx.CollectRows(rows, pgx.RowToStructByPos[Category])
}

// cleanCategoryName은 앞뒤와 사이의 공백을 ' ' 한 칸으로 줄인다. food_categories_couple_name_key가 ' '만 빼고 같은 이름인지 본다.
func cleanCategoryName(s string) (string, error) {
	s = strings.Join(strings.Fields(s), " ")
	if s == "" {
		return "", errors.New("카테고리 이름을 적어 주세요")
	}
	if utf8.RuneCountInString(s) > categoryNameMaxRunes {
		return "", fmt.Errorf("카테고리 이름은 %d자까지 쓸 수 있어요", categoryNameMaxRunes)
	}
	return s, nil
}

func readCategoryName(r *http.Request) (string, error) {
	var body struct {
		Name string `json:"name"`
	}
	if err := httpx.ReadJSON(r, &body, 1<<10); err != nil {
		return "", err
	}
	name, err := cleanCategoryName(body.Name)
	if err != nil {
		return "", httpx.BadRequest(err)
	}
	if slices.Contains(fixedCategoryNames, strings.ReplaceAll(name, " ", "")) {
		return "", errCategoryTaken
	}
	return name, nil
}

// POST /api/food-categories
func (a *Service) HandleCreateCategory(w http.ResponseWriter, r *http.Request) error {
	u := core.CurrentUser(r)
	if !u.PremiumLevel.AtLeast(core.LevelSuper) {
		return errCategorySuperOnly
	}
	name, err := readCategoryName(r)
	if err != nil {
		return err
	}
	c := Category{Name: name}
	err = a.DB.QueryRow(r.Context(), `insert into food_categories (couple_id, name)
		select $1, $2 where (select count(*) from food_categories where couple_id = $1) < $3 returning id::text`, u.CoupleID, name, categoriesMax).Scan(&c.ID)
	if errors.Is(err, pgx.ErrNoRows) {
		return errCategoriesFull
	}
	if isUniqueViolation(err) {
		return errCategoryTaken
	}
	if err != nil {
		return err
	}
	return httpx.WriteJSON(w, http.StatusCreated, c)
}

// PUT /api/food-categories/{id} — 이름만 바꾼다. 이미 단 음식에는 바뀐 이름으로 보인다.
func (a *Service) HandleRenameCategory(w http.ResponseWriter, r *http.Request) error {
	u := core.CurrentUser(r)
	if !u.PremiumLevel.AtLeast(core.LevelSuper) {
		return errCategorySuperOnly
	}
	name, err := readCategoryName(r)
	if err != nil {
		return err
	}
	c := Category{Name: name}
	err = a.DB.QueryRow(r.Context(), `update food_categories set name = $3 where id::text = $1 and couple_id = $2 returning id::text`,
		r.PathValue("id"), u.CoupleID, name).Scan(&c.ID)
	if isUniqueViolation(err) {
		return errCategoryTaken
	}
	if err != nil {
		return httpx.NotFound(err, categoryNotFound)
	}
	return httpx.WriteJSON(w, http.StatusOK, c)
}

// DELETE /api/food-categories/{id} — 이 카테고리를 단 음식은 남기고 카테고리만 뺀다.
func (a *Service) HandleDeleteCategory(w http.ResponseWriter, r *http.Request) error {
	ctx, u := r.Context(), core.CurrentUser(r)
	if !u.PremiumLevel.AtLeast(core.LevelSuper) {
		return errCategorySuperOnly
	}
	id := r.PathValue("id")
	tx, err := a.DB.Begin(ctx)
	if err != nil {
		return err
	}
	defer tx.Rollback(ctx)
	tag, err := tx.Exec(ctx, `delete from food_categories where id::text = $1 and couple_id = $2`, id, u.CoupleID)
	if err := httpx.Affected(tag, err, categoryNotFound); err != nil {
		return err
	}
	// 지우기를 먼저 해야, 이 카테고리를 잠그고 저장하던 음식이 다 쓰인 뒤에 여기서 같이 빠진다.
	if _, err := tx.Exec(ctx, `update food_items set custom_categories = array_remove(custom_categories, $1::uuid)
		where couple_id = $2 and $1::uuid = any(custom_categories)`, id, u.CoupleID); err != nil {
		return err
	}
	if err := tx.Commit(ctx); err != nil {
		return err
	}
	return httpx.NoContent(w)
}
