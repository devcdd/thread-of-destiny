package food

import (
	"encoding/json"
	"errors"
	"fmt"
	"net/http"
	"slices"
	"strings"
	"time"
	"unicode/utf8"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"

	"thread-of-destiny/server/internal/core"
	"thread-of-destiny/server/internal/httpx"
	"thread-of-destiny/server/internal/imaging"
	"thread-of-destiny/server/internal/media"
)

const (
	foodNameMaxRunes = 30
	foodMemoMaxRunes = 100
)

const foodNotFound = "음식을 찾지 못했어요"

// 늘 있는 카테고리. 편집 화면에 보이는 순서이고, apps/web/src/features/foods/foods.ts의 FOOD_CATEGORIES와 같다.
var FoodCategories = []string{"korean", "western", "chinese", "japanese", "asian", "dessert"}

type FoodItem struct {
	ID        string    `json:"id"`
	AuthorID  string    `json:"authorId"`
	Name      string    `json:"name"`
	Memo      string    `json:"memo"`
	CreatedAt time.Time `json:"createdAt"`
	// 마지막으로 고친 때. 고칠 때 baseUpdatedAt으로 되돌려 받아 그사이 바뀌었는지 본다.
	UpdatedAt time.Time `json:"updatedAt"`
	// 같이 먹은 날(YYYY-MM-DD). 아직 안 먹었으면 null
	EatenOn *string      `json:"eatenOn"`
	Photo   *media.Photo `json:"photo"`
	// FoodCategories 가운데 고른 것 뒤에, 직접 추가한 카테고리의 id가 추가한 순서대로 온다.
	Categories []string `json:"categories"`
	// 먹었거나 먹으러 갈 곳. 안 골랐으면 null
	Place *core.PickedPlace `json:"place"`
	// 지도에서 뽑은 음식이면 true다. 장소는 그대로 있다.
	MapHidden bool `json:"mapHidden"`
	// 이 음식과 이은 버킷리스트. 없으면 null
	Bucket *core.LinkedBucket `json:"bucket"`
}

// 버킷리스트는 returning에도 쓸 수 있게 join 대신 하위 질의로 읽는다. bucket_items_food_key가 음식마다 하나만 있게 막는다.
const foodCols = `f.id::text, f.author_id::text, f.name, f.memo, f.created_at, f.updated_at, f.eaten_on::text, f.photo_id::text, f.photo_width, f.photo_height, f.categories || f.custom_categories::text[], f.place_label, f.place_address, f.place_lat, f.place_lng, f.map_hidden,
	(select b.id::text from bucket_items b where b.food_id = f.id), (select b.title from bucket_items b where b.food_id = f.id),
	coalesce((select b.done_at is not null from bucket_items b where b.food_id = f.id), false)`

type foodScanned struct {
	photoID             *string
	width, height       *int
	placeLabel, address *string
	lat, lng            *float64
	bucketID, bucket    *string
	bucketDone          bool
}

func foodDest(f *FoodItem, x *foodScanned) []any {
	return []any{&f.ID, &f.AuthorID, &f.Name, &f.Memo, &f.CreatedAt, &f.UpdatedAt, &f.EatenOn, &x.photoID, &x.width, &x.height, &f.Categories, &x.placeLabel, &x.address, &x.lat, &x.lng, &f.MapHidden, &x.bucketID, &x.bucket, &x.bucketDone}
}

// scanFood는 foodCols 뒤에 더 고른 열이 있으면 extra에 받는다.
func scanFood(row pgx.Row, extra ...any) (FoodItem, error) {
	var (
		f FoodItem
		x foodScanned
	)
	if err := row.Scan(append(foodDest(&f, &x), extra...)...); err != nil {
		return f, err
	}
	f.Place = core.PickedPlaceOf(x.placeLabel, x.address, x.lat, x.lng)
	if x.bucketID != nil && x.bucket != nil {
		f.Bucket = &core.LinkedBucket{ID: *x.bucketID, Title: *x.bucket, Done: x.bucketDone}
	}
	if x.photoID != nil && x.width != nil && x.height != nil {
		p := media.Photo{ID: *x.photoID, Width: *x.width, Height: *x.height}
		p.URL, p.ThumbURL = media.PhotoURLs(p.ID)
		f.Photo = &p
	}
	return f, nil
}

// CleanFoodName은 앞뒤와 사이의 공백을 ' ' 한 칸으로 줄인다. food_items_couple_name_key가 ' '만 빼고 같은 이름인지 봐서, 탭이나 줄바꿈을 남기면 안 된다.
func CleanFoodName(s string) (string, error) {
	s = strings.Join(strings.Fields(s), " ")
	if s == "" {
		return "", errors.New("음식 이름을 적어 주세요")
	}
	if utf8.RuneCountInString(s) > foodNameMaxRunes {
		return "", fmt.Errorf("음식 이름은 %d자까지 쓸 수 있어요", foodNameMaxRunes)
	}
	return s, nil
}

func cleanFoodMemo(s string) (string, error) {
	s = strings.Join(strings.Fields(s), " ")
	if utf8.RuneCountInString(s) > foodMemoMaxRunes {
		return "", fmt.Errorf("메모는 %d자까지 쓸 수 있어요", foodMemoMaxRunes)
	}
	return s, nil
}

// parseEatenOn은 먹은 날이 오늘이나 그 전인지 본다. nil이면 아직 안 먹은 음식이다.
func parseEatenOn(s *string, today core.Day) (*core.Day, error) {
	if s == nil {
		return nil, nil
	}
	d, err := core.ParseDay(*s)
	if err != nil {
		return nil, err
	}
	if d.After(today) {
		return nil, errors.New("먹은 날은 오늘까지만 고를 수 있어요")
	}
	return &d, nil
}

func parseEatenDays(days []string, today core.Day) ([]core.Day, error) {
	var parsed []core.Day
	for _, s := range days {
		d, err := parseEatenOn(&s, today)
		if err != nil {
			return nil, err
		}
		parsed = append(parsed, *d)
	}
	return parsed, nil
}

type foodInput struct {
	Name    string  `json:"name"`
	Memo    string  `json:"memo"`
	EatenOn *string `json:"eatenOn"`
	// 카테고리를 모르는 예전 화면은 보내지 않는다. 그때 고치면 원래 카테고리를 그대로 둔다.
	Categories *[]string `json:"categories"`
	// 장소를 모르는 예전 화면은 보내지 않아서 원래 장소를 둔다. null이면 장소를 뺀다.
	Place json.RawMessage `json:"place"`
	// 수정 창을 연 때의 updatedAt. 예전 화면은 보내지 않아서 그때는 그사이 바뀌었는지 보지 않는다.
	BaseUpdatedAt *time.Time `json:"baseUpdatedAt"`
}

type cleanFood struct {
	name, memo string
	eatenOn    *core.Day
	// 화면이 보낸 그대로다. nil이면 보내지 않은 것이다. 직접 추가한 카테고리는 저장할 때 pickCategories가 여기서 고른다.
	categories []string
	// categories 가운데 늘 있는 카테고리
	fixedCategories []string
	// placeSent가 false면 원래 장소를 그대로 두고, true인데 place가 nil이면 장소를 뺀다.
	placeSent     bool
	place         *core.PickedPlace
	baseUpdatedAt *time.Time
}

func (a *Service) readFoodInput(r *http.Request) (in cleanFood, err error) {
	var body foodInput
	if err := httpx.ReadJSON(r, &body, 4<<10); err != nil {
		return in, err
	}
	in.baseUpdatedAt = body.BaseUpdatedAt
	in.name, err = CleanFoodName(body.Name)
	if err == nil {
		in.memo, err = cleanFoodMemo(body.Memo)
	}
	if err == nil {
		in.eatenOn, err = parseEatenOn(body.EatenOn, core.DayOf(a.Now()))
	}
	if body.Categories != nil {
		in.categories = *body.Categories
		in.fixedCategories = slices.DeleteFunc(slices.Clone(FoodCategories), func(c string) bool { return !slices.Contains(in.categories, c) })
	}
	if err == nil {
		in.placeSent = len(body.Place) > 0
		in.place, err = core.CleanPickedPlace(body.Place)
	}
	if err != nil {
		return in, httpx.BadRequest(err)
	}
	return in, nil
}

func isUniqueViolation(err error) bool {
	var pgErr *pgconn.PgError
	return errors.As(err, &pgErr) && pgErr.Code == "23505"
}

// foodPath는 먹도감 알림 주소다. 화면이 그 음식까지 내려가 잠깐 강조한다.
func foodPath(id string) string {
	return "/gifts/foods?item=" + id
}

func foodEatenNote(u core.User, item FoodItem) core.PushNote {
	return core.PushNote{Kind: core.PushFood, Title: u.Nickname + "님이 먹도감 한 칸을 채웠어요", Body: core.Clip(item.Name), Path: foodPath(item.ID), Thread: "food"}
}

// GET /api/foods — 담은 순서대로 준다. 화면이 이 순서로 도감 번호를 매긴다. 직접 추가한 카테고리도 같이 준다.
func (a *Service) HandleListFoods(w http.ResponseWriter, r *http.Request) error {
	ctx, coupleID := r.Context(), core.CurrentUser(r).CoupleID
	categories, err := a.categoriesOf(ctx, coupleID)
	if err != nil {
		return err
	}
	rows, err := a.DB.Query(ctx, `select `+foodCols+` from food_items f where f.couple_id = $1 order by f.created_at, f.id`, coupleID)
	if err != nil {
		return err
	}
	items, err := pgx.CollectRows(rows, func(row pgx.CollectableRow) (FoodItem, error) { return scanFood(row) })
	if err != nil {
		return err
	}
	return httpx.WriteJSON(w, http.StatusOK, map[string]any{"items": items, "categories": categories})
}

// POST /api/foods — 먹은 날을 같이 보내면 이미 먹은 음식으로 담는다.
func (a *Service) HandleCreateFood(w http.ResponseWriter, r *http.Request) error {
	in, err := a.readFoodInput(r)
	if err != nil {
		return err
	}
	name, eatenOn := in.name, in.eatenOn
	u := core.CurrentUser(r)
	item, err := scanFood(a.DB.QueryRow(r.Context(), `insert into food_items as f (couple_id, author_id, name, memo, eaten_on, categories, custom_categories, place_label, place_address, place_lat, place_lng)
		values ($1, $2, $3, $4, $5, coalesce($6::text[], '{}'), `+pickCategories("$1", "$7")+`, $8, $9, $10, $11) returning `+foodCols,
		append([]any{u.CoupleID, u.ID, name, in.memo, eatenOn, in.fixedCategories, in.categories}, in.place.Args()...)...))
	if err != nil {
		return foodError(err)
	}
	note := core.PushNote{Kind: core.PushFood, Title: u.Nickname + "님이 먹도감에 먹을 음식을 추가했어요", Body: core.Clip(name), Path: foodPath(item.ID), Thread: "food"}
	if eatenOn != nil {
		note = foodEatenNote(u, item)
	}
	a.NotifyPartner(u, note)
	return httpx.WriteJSON(w, http.StatusCreated, item)
}

// PUT /api/foods/{id} — 누가 담았든 두 사람 모두 고칠 수 있다. 안 먹은 음식에 먹은 날을 처음 적을 때만 상대에게 알린다.
// 창을 연 뒤에 누가 고쳤거나 체크나 사진을 바꿨으면 덮어쓰지 않고 409로 답한다.
func (a *Service) HandleUpdateFood(w http.ResponseWriter, r *http.Request) error {
	in, err := a.readFoodInput(r)
	if err != nil {
		return err
	}
	name := in.name
	u := core.CurrentUser(r)
	var newlyEaten bool
	item, err := scanFood(a.DB.QueryRow(r.Context(), `update food_items f set name = $3, memo = $4, eaten_on = $5, categories = coalesce($6::text[], f.categories),
			custom_categories = case when $7::text[] is null then f.custom_categories else `+pickCategories("$2", "$7")+` end,
			place_label = case when $8 then $9 else f.place_label end, place_address = case when $8 then $10 else f.place_address end,
			place_lat = case when $8 then $11 else f.place_lat end, place_lng = case when $8 then $12 else f.place_lng end,
			map_hidden = case when $8 then false else f.map_hidden end, updated_at = now()
		from (select id, eaten_on, updated_at from food_items where id::text = $1 and couple_id = $2 for update) old
		where f.id = old.id and ($13::timestamptz is null or old.updated_at = $13)
		returning `+foodCols+`, old.eaten_on is null and f.eaten_on is not null`,
		append(append([]any{r.PathValue("id"), u.CoupleID, name, in.memo, in.eatenOn, in.fixedCategories, in.categories, in.placeSent}, in.place.Args()...), in.baseUpdatedAt)...), &newlyEaten)
	if errors.Is(err, pgx.ErrNoRows) {
		return core.MissingOrChanged(r.Context(), a.DB, "food_items", r.PathValue("id"), u, foodNotFound, "그 사이 이 음식이 수정됐어요. 바뀐 내용을 보고 다시 수정해 주세요")
	}
	if err != nil {
		return foodError(err)
	}
	if newlyEaten {
		a.NotifyPartner(u, foodEatenNote(u, item))
	}
	return httpx.WriteJSON(w, http.StatusOK, item)
}

// PUT /api/foods/{id}/eaten — 카드의 체크로 먹었는지만 바꾼다. 장소와 지도에서 뽑은 표시는 건드리지 않는다.
// 먹었다고 하면 먹은 날이 없을 때만 오늘을 넣고 상대에게 알린다. 안 먹었다고 하면 먹은 날을 비운다.
// 체크를 푼 것을 되돌릴 때는 eatenOn에 풀기 전 먹은 날을 같이 보낸다. 그 날을 다시 적고 알림은 보내지 않는다.
// 체크를 풀 때는 화면에 보이던 먹은 날을 days에 같이 보낸다. 그사이 상대가 다른 날로 고쳤으면 지우지 않고 409로 답한다. 예전 화면은 days를 보내지 않는다.
func (a *Service) HandleSetFoodEaten(w http.ResponseWriter, r *http.Request) error {
	var body struct {
		Eaten   bool     `json:"eaten"`
		EatenOn *string  `json:"eatenOn"`
		Days    []string `json:"days"`
	}
	if err := httpx.ReadJSON(r, &body, 1<<10); err != nil {
		return err
	}
	today := core.DayOf(a.Now())
	eatenOn, err := parseEatenOn(body.EatenOn, today)
	if err != nil {
		return httpx.BadRequest(err)
	}
	shownDays, err := parseEatenDays(body.Days, today)
	if err != nil {
		return httpx.BadRequest(err)
	}
	u := core.CurrentUser(r)
	var newlyEaten bool
	item, err := scanFood(a.DB.QueryRow(r.Context(), `update food_items f set eaten_on = case when $3 then coalesce($4, f.eaten_on, $5) end, updated_at = now()
		from (select id, eaten_on from food_items where id::text = $1 and couple_id = $2 for update) old
		where f.id = old.id and ($3 or $6::date[] is null or old.eaten_on is null or old.eaten_on = any($6::date[]))
		returning `+foodCols+`, old.eaten_on is null and f.eaten_on is not null`,
		r.PathValue("id"), u.CoupleID, body.Eaten, eatenOn, today, shownDays), &newlyEaten)
	if errors.Is(err, pgx.ErrNoRows) {
		return core.MissingOrChanged(r.Context(), a.DB, "food_items", r.PathValue("id"), u, foodNotFound, "그 사이 먹은 날이 바뀌었어요. 바뀐 날을 보고 다시 눌러 주세요")
	}
	if err != nil {
		return err
	}
	if newlyEaten && eatenOn == nil {
		a.NotifyPartner(u, foodEatenNote(u, item))
	}
	return httpx.WriteJSON(w, http.StatusOK, item)
}

// foodError는 음식을 쓰다 난 오류를 화면에 보여 줄 답으로 바꾼다.
func foodError(err error) error {
	if isUniqueViolation(err) {
		return httpx.Error(http.StatusConflict, "이미 먹도감에 있는 음식이에요")
	}
	return httpx.NotFound(err, foodNotFound)
}

// DELETE /api/foods/{id}
func (a *Service) HandleDeleteFood(w http.ResponseWriter, r *http.Request) error {
	var photoID *string
	err := a.DB.QueryRow(r.Context(), `delete from food_items where id::text = $1 and couple_id = $2 returning photo_id::text`,
		r.PathValue("id"), core.CurrentUser(r).CoupleID).Scan(&photoID)
	if err != nil {
		return foodError(err)
	}
	if photoID != nil {
		a.Media.RemovePhotoFiles(*photoID)
	}
	return httpx.NoContent(w)
}

// POST /api/foods/{id}/photo — 본문은 사진 원본 바이트 그대로다. 사진은 한 장이라 이미 있으면 바꾼다.
func (a *Service) HandlePutFoodPhoto(w http.ResponseWriter, r *http.Request) error {
	ctx := r.Context()
	id, coupleID := r.PathValue("id"), core.CurrentUser(r).CoupleID
	// 20MB를 다 받고 변환까지 한 뒤에 막으면 아까워서, 음식이 있는지와 먹었는지 먼저 본다.
	var eaten bool
	err := a.DB.QueryRow(ctx, `select eaten_on is not null from food_items where id::text = $1 and couple_id = $2`, id, coupleID).Scan(&eaten)
	if err != nil {
		return httpx.NotFound(err, foodNotFound)
	}
	// 사진은 같이 먹은 기록이라 아직 안 먹은 음식에는 넣지 않는다.
	if !eaten {
		return httpx.Error(http.StatusBadRequest, "먹은 음식에만 사진을 넣을 수 있어요")
	}
	processed, err := a.Media.ReceivePhoto(w, r, imaging.GradeFood)
	if err != nil {
		return err
	}

	tx, err := a.DB.Begin(ctx)
	if err != nil {
		return err
	}
	defer tx.Rollback(ctx)
	var oldPhotoID *string
	item, err := scanFood(tx.QueryRow(ctx, `update food_items f set photo_id = gen_random_uuid(), photo_width = $3, photo_height = $4, photo_bytes = $5, updated_at = now()
		from (select id, photo_id from food_items where id::text = $1 and couple_id = $2 for update) old
		where f.id = old.id returning `+foodCols+`, old.photo_id::text`,
		id, coupleID, processed.Width, processed.Height, processed.Size()), &oldPhotoID)
	if err != nil {
		return foodError(err)
	}
	if err := a.Media.WritePhotoFiles(item.Photo.ID, processed); err != nil {
		return err
	}
	if err := tx.Commit(ctx); err != nil {
		a.Media.RemovePhotoFiles(item.Photo.ID)
		return err
	}
	if oldPhotoID != nil {
		a.Media.RemovePhotoFiles(*oldPhotoID)
	}
	return httpx.WriteJSON(w, http.StatusOK, item)
}

// DELETE /api/foods/{id}/photo
func (a *Service) HandleDeleteFoodPhoto(w http.ResponseWriter, r *http.Request) error {
	var oldPhotoID *string
	item, err := scanFood(a.DB.QueryRow(r.Context(), `update food_items f set photo_id = null, photo_width = null, photo_height = null, photo_bytes = null, updated_at = now()
		from (select id, photo_id from food_items where id::text = $1 and couple_id = $2 for update) old
		where f.id = old.id returning `+foodCols+`, old.photo_id::text`, r.PathValue("id"), core.CurrentUser(r).CoupleID), &oldPhotoID)
	if err != nil {
		return foodError(err)
	}
	if oldPhotoID != nil {
		a.Media.RemovePhotoFiles(*oldPhotoID)
	}
	return httpx.WriteJSON(w, http.StatusOK, item)
}
