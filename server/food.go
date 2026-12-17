package main

import (
	"bytes"
	"encoding/json"
	"errors"
	"fmt"
	"net/http"
	"strings"
	"time"
	"unicode/utf8"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"
)

const (
	foodNameMaxRunes = 30
	foodMemoMaxRunes = 100
)

var errFoodNotFound = errors.New("음식을 찾지 못했습니다")

// 편집 화면에 보이는 순서. apps/web/src/features/foods/foods.ts의 FOOD_CATEGORIES와 같다.
var foodCategories = []string{"korean", "western", "chinese", "japanese", "asian", "dessert"}

type foodItem struct {
	ID        string    `json:"id"`
	AuthorID  string    `json:"authorId"`
	Name      string    `json:"name"`
	Memo      string    `json:"memo"`
	CreatedAt time.Time `json:"createdAt"`
	// 같이 먹은 날(YYYY-MM-DD). 아직 안 먹었으면 null
	EatenOn    *string  `json:"eatenOn"`
	Photo      *photo   `json:"photo"`
	Categories []string `json:"categories"`
	// 먹었거나 먹으러 갈 곳. 안 골랐으면 null
	Place *pickedPlace `json:"place"`
	// 지도에서 뽑은 음식이면 true다. 장소는 그대로 있다.
	MapHidden bool `json:"mapHidden"`
	// 이 음식과 이은 버킷리스트. 없으면 null
	Bucket *linkedBucket `json:"bucket"`
}

// 먹도감 음식이나 깃발과 이은 버킷리스트. 체크는 버킷리스트가 따로 들고 있어서 이름만 준다.
type linkedBucket struct {
	ID    string `json:"id"`
	Title string `json:"title"`
}

// 장소 검색(/api/location/search)에서 고른 곳이다.
type pickedPlace struct {
	Label   string  `json:"label"`
	Address string  `json:"address"`
	Lat     float64 `json:"lat"`
	Lng     float64 `json:"lng"`
}

// 버킷리스트는 returning에도 쓸 수 있게 join 대신 하위 질의로 읽는다. bucket_items_food_key가 음식마다 하나만 있게 막는다.
const foodCols = `f.id::text, f.author_id::text, f.name, f.memo, f.created_at, f.eaten_on::text, f.photo_id::text, f.photo_width, f.photo_height, f.categories, f.place_label, f.place_address, f.place_lat, f.place_lng, f.map_hidden,
	(select b.id::text from bucket_items b where b.food_id = f.id), (select b.title from bucket_items b where b.food_id = f.id)`

type foodScanned struct {
	photoID             *string
	width, height       *int
	placeLabel, address *string
	lat, lng            *float64
	bucketID, bucket    *string
}

func foodDest(f *foodItem, x *foodScanned) []any {
	return []any{&f.ID, &f.AuthorID, &f.Name, &f.Memo, &f.CreatedAt, &f.EatenOn, &x.photoID, &x.width, &x.height, &f.Categories, &x.placeLabel, &x.address, &x.lat, &x.lng, &f.MapHidden, &x.bucketID, &x.bucket}
}

// scanFood는 foodCols 뒤에 더 고른 열이 있으면 extra에 받는다.
func scanFood(row pgx.Row, extra ...any) (foodItem, error) {
	var (
		f foodItem
		x foodScanned
	)
	if err := row.Scan(append(foodDest(&f, &x), extra...)...); err != nil {
		return f, err
	}
	if x.placeLabel != nil && x.lat != nil && x.lng != nil {
		f.Place = &pickedPlace{Label: *x.placeLabel, Lat: *x.lat, Lng: *x.lng}
		if x.address != nil {
			f.Place.Address = *x.address
		}
	}
	if x.bucketID != nil && x.bucket != nil {
		f.Bucket = &linkedBucket{ID: *x.bucketID, Title: *x.bucket}
	}
	if x.photoID != nil && x.width != nil && x.height != nil {
		p := photo{ID: *x.photoID, Width: *x.width, Height: *x.height}
		p.URL, p.ThumbURL = photoURLs(p.ID)
		f.Photo = &p
	}
	return f, nil
}

// cleanFoodName은 앞뒤와 사이의 공백을 ' ' 한 칸으로 줄인다. food_items_couple_name_key가 ' '만 빼고 같은 이름인지 봐서, 탭이나 줄바꿈을 남기면 안 된다.
func cleanFoodName(s string) (string, error) {
	s = strings.Join(strings.Fields(s), " ")
	if s == "" {
		return "", errors.New("음식 이름을 적어 주세요")
	}
	if utf8.RuneCountInString(s) > foodNameMaxRunes {
		return "", fmt.Errorf("음식 이름은 %d자까지 쓸 수 있습니다", foodNameMaxRunes)
	}
	return s, nil
}

func cleanFoodMemo(s string) (string, error) {
	s = strings.Join(strings.Fields(s), " ")
	if utf8.RuneCountInString(s) > foodMemoMaxRunes {
		return "", fmt.Errorf("메모는 %d자까지 쓸 수 있습니다", foodMemoMaxRunes)
	}
	return s, nil
}

// parseEatenOn은 먹은 날이 오늘이나 그 전인지 본다. nil이면 아직 안 먹은 음식이다.
func parseEatenOn(s *string, today day) (*day, error) {
	if s == nil {
		return nil, nil
	}
	d, err := parseDay(*s)
	if err != nil {
		return nil, err
	}
	if d.After(today) {
		return nil, errors.New("먹은 날은 오늘까지만 고를 수 있습니다")
	}
	return &d, nil
}

type foodInput struct {
	Name    string  `json:"name"`
	Memo    string  `json:"memo"`
	EatenOn *string `json:"eatenOn"`
	// 카테고리를 모르는 예전 화면은 보내지 않는다. 그때 고치면 원래 카테고리를 그대로 둔다.
	Categories *[]string `json:"categories"`
	// 장소를 모르는 예전 화면은 보내지 않아서 원래 장소를 둔다. null이면 장소를 뺀다.
	Place json.RawMessage `json:"place"`
}

type cleanFood struct {
	name, memo string
	eatenOn    *day
	// nil이면 보내지 않은 것이다.
	categories []string
	// placeSent가 false면 원래 장소를 그대로 두고, true인데 place가 nil이면 장소를 뺀다.
	placeSent bool
	place     *pickedPlace
}

// cleanPickedPlace는 보낸 장소 JSON을 읽는다. 없거나 null이면 nil이다.
func cleanPickedPlace(raw json.RawMessage) (*pickedPlace, error) {
	if len(raw) == 0 || bytes.Equal(bytes.TrimSpace(raw), []byte("null")) {
		return nil, nil
	}
	var p pickedPlace
	if err := json.Unmarshal(raw, &p); err != nil {
		return nil, errors.New("장소를 읽지 못했습니다")
	}
	p.Label, p.Address = strings.TrimSpace(p.Label), strings.TrimSpace(p.Address)
	if p.Label == "" || utf8.RuneCountInString(p.Label) > locationLabelMaxRunes || utf8.RuneCountInString(p.Address) > locationLabelMaxRunes || !validCoordinate(p.Lat, p.Lng) {
		return nil, errors.New("장소가 올바르지 않습니다")
	}
	p.Lat, p.Lng = roundCoordinate(p.Lat), roundCoordinate(p.Lng)
	return &p, nil
}

// placeArgs는 장소 네 열에 넣을 값이다. 장소가 없으면 모두 NULL이다.
func (c cleanFood) placeArgs() []any {
	if c.place == nil {
		return []any{nil, nil, nil, nil}
	}
	return []any{c.place.Label, c.place.Address, c.place.Lat, c.place.Lng}
}

func (a *app) readFoodInput(w http.ResponseWriter, r *http.Request) (in cleanFood, ok bool) {
	var body foodInput
	if err := readJSON(r, &body, 4<<10); err != nil {
		writeError(w, http.StatusBadRequest, "요청을 읽지 못했습니다")
		return in, false
	}
	var err error
	in.name, err = cleanFoodName(body.Name)
	if err == nil {
		in.memo, err = cleanFoodMemo(body.Memo)
	}
	if err == nil {
		in.eatenOn, err = parseEatenOn(body.EatenOn, dayOf(a.now()))
	}
	if err == nil && body.Categories != nil {
		in.categories, err = cleanCategories(*body.Categories, foodCategories)
	}
	if err == nil {
		in.placeSent = len(body.Place) > 0
		in.place, err = cleanPickedPlace(body.Place)
	}
	if err != nil {
		writeError(w, http.StatusBadRequest, err.Error())
		return in, false
	}
	return in, true
}

func isUniqueViolation(err error) bool {
	var pgErr *pgconn.PgError
	return errors.As(err, &pgErr) && pgErr.Code == "23505"
}

func foodEatenNote(u user, name string) pushNote {
	return pushNote{Kind: pushFood, Title: u.Nickname + "님이 먹도감 한 칸을 채웠어요", Body: clip(name), Path: "/gifts/foods", Thread: "food"}
}

// GET /api/foods — 담은 순서대로 준다. 화면이 이 순서로 도감 번호를 매긴다.
func (a *app) handleListFoods(w http.ResponseWriter, r *http.Request) {
	rows, err := a.db.Query(r.Context(), `select `+foodCols+` from food_items f where f.couple_id = $1 order by f.created_at, f.id`, currentUser(r).CoupleID)
	if err != nil {
		a.internalError(w, r, err)
		return
	}
	items, err := pgx.CollectRows(rows, func(row pgx.CollectableRow) (foodItem, error) { return scanFood(row) })
	if err != nil {
		a.internalError(w, r, err)
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"items": items})
}

// POST /api/foods — 먹은 날을 같이 보내면 이미 먹은 음식으로 담는다.
func (a *app) handleCreateFood(w http.ResponseWriter, r *http.Request) {
	in, ok := a.readFoodInput(w, r)
	if !ok {
		return
	}
	name, eatenOn := in.name, in.eatenOn
	u := currentUser(r)
	item, err := scanFood(a.db.QueryRow(r.Context(), `insert into food_items as f (couple_id, author_id, name, memo, eaten_on, categories, place_label, place_address, place_lat, place_lng)
		values ($1, $2, $3, $4, $5, coalesce($6::text[], '{}'), $7, $8, $9, $10) returning `+foodCols,
		append([]any{u.CoupleID, u.ID, name, in.memo, eatenOn, in.categories}, in.placeArgs()...)...))
	if !a.respondFoodError(w, r, err) {
		return
	}
	note := pushNote{Kind: pushFood, Title: u.Nickname + "님이 먹고 싶은 음식을 담았어요", Body: clip(name), Path: "/gifts/foods", Thread: "food"}
	if eatenOn != nil {
		note = foodEatenNote(u, name)
	}
	a.notifyPartner(u, note)
	writeJSON(w, http.StatusCreated, item)
}

// PUT /api/foods/{id} — 누가 담았든 두 사람 모두 고칠 수 있다. 안 먹은 음식에 먹은 날을 처음 적을 때만 상대에게 알린다.
func (a *app) handleUpdateFood(w http.ResponseWriter, r *http.Request) {
	in, ok := a.readFoodInput(w, r)
	if !ok {
		return
	}
	name := in.name
	u := currentUser(r)
	var newlyEaten bool
	item, err := scanFood(a.db.QueryRow(r.Context(), `update food_items f set name = $3, memo = $4, eaten_on = $5, categories = coalesce($6::text[], f.categories),
			place_label = case when $7 then $8 else f.place_label end, place_address = case when $7 then $9 else f.place_address end,
			place_lat = case when $7 then $10 else f.place_lat end, place_lng = case when $7 then $11 else f.place_lng end,
			map_hidden = case when $7 then false else f.map_hidden end
		from (select id, eaten_on from food_items where id::text = $1 and couple_id = $2 for update) old
		where f.id = old.id returning `+foodCols+`, old.eaten_on is null and f.eaten_on is not null`,
		append([]any{r.PathValue("id"), u.CoupleID, name, in.memo, in.eatenOn, in.categories, in.placeSent}, in.placeArgs()...)...), &newlyEaten)
	if !a.respondFoodError(w, r, err) {
		return
	}
	if newlyEaten {
		a.notifyPartner(u, foodEatenNote(u, name))
	}
	writeJSON(w, http.StatusOK, item)
}

// respondFoodError는 err가 있으면 답을 쓰고 false를 돌려준다.
func (a *app) respondFoodError(w http.ResponseWriter, r *http.Request, err error) bool {
	switch {
	case err == nil:
		return true
	case errors.Is(err, pgx.ErrNoRows):
		writeError(w, http.StatusNotFound, errFoodNotFound.Error())
	case isUniqueViolation(err):
		writeError(w, http.StatusConflict, "이미 먹도감에 있는 음식입니다")
	default:
		a.internalError(w, r, err)
	}
	return false
}

// DELETE /api/foods/{id}
func (a *app) handleDeleteFood(w http.ResponseWriter, r *http.Request) {
	var photoID *string
	err := a.db.QueryRow(r.Context(), `delete from food_items where id::text = $1 and couple_id = $2 returning photo_id::text`,
		r.PathValue("id"), currentUser(r).CoupleID).Scan(&photoID)
	if !a.respondFoodError(w, r, err) {
		return
	}
	if photoID != nil {
		a.removePhotoFiles(*photoID)
	}
	w.WriteHeader(http.StatusNoContent)
}

// POST /api/foods/{id}/photo — 본문은 사진 원본 바이트 그대로다. 사진은 한 장이라 이미 있으면 바꾼다.
func (a *app) handlePutFoodPhoto(w http.ResponseWriter, r *http.Request) {
	ctx := r.Context()
	id, coupleID := r.PathValue("id"), currentUser(r).CoupleID
	// 20MB를 다 받고 변환까지 한 뒤에 막으면 아까워서, 음식이 있는지와 먹었는지 먼저 본다.
	var eaten bool
	err := a.db.QueryRow(ctx, `select eaten_on is not null from food_items where id::text = $1 and couple_id = $2`, id, coupleID).Scan(&eaten)
	if errors.Is(err, pgx.ErrNoRows) {
		writeError(w, http.StatusNotFound, errFoodNotFound.Error())
		return
	}
	if err != nil {
		a.internalError(w, r, err)
		return
	}
	// 사진은 같이 먹은 기록이라 아직 안 먹은 음식에는 넣지 않는다.
	if !eaten {
		writeError(w, http.StatusBadRequest, "먹은 음식에만 사진을 넣을 수 있습니다")
		return
	}
	processed, ok := a.receivePhoto(w, r, foodPhotoSide)
	if !ok {
		return
	}

	tx, err := a.db.Begin(ctx)
	if err != nil {
		a.internalError(w, r, err)
		return
	}
	defer tx.Rollback(ctx)
	var oldPhotoID *string
	item, err := scanFood(tx.QueryRow(ctx, `update food_items f set photo_id = gen_random_uuid(), photo_width = $3, photo_height = $4, photo_bytes = $5
		from (select id, photo_id from food_items where id::text = $1 and couple_id = $2 for update) old
		where f.id = old.id returning `+foodCols+`, old.photo_id::text`,
		id, coupleID, processed.width, processed.height, len(processed.full)+len(processed.thumb)), &oldPhotoID)
	if !a.respondFoodError(w, r, err) {
		return
	}
	if err := a.writePhotoFiles(item.Photo.ID, processed); err != nil {
		a.internalError(w, r, err)
		return
	}
	if err := tx.Commit(ctx); err != nil {
		a.removePhotoFiles(item.Photo.ID)
		a.internalError(w, r, err)
		return
	}
	if oldPhotoID != nil {
		a.removePhotoFiles(*oldPhotoID)
	}
	writeJSON(w, http.StatusOK, item)
}

// DELETE /api/foods/{id}/photo
func (a *app) handleDeleteFoodPhoto(w http.ResponseWriter, r *http.Request) {
	var oldPhotoID *string
	item, err := scanFood(a.db.QueryRow(r.Context(), `update food_items f set photo_id = null, photo_width = null, photo_height = null, photo_bytes = null
		from (select id, photo_id from food_items where id::text = $1 and couple_id = $2 for update) old
		where f.id = old.id returning `+foodCols+`, old.photo_id::text`, r.PathValue("id"), currentUser(r).CoupleID), &oldPhotoID)
	if !a.respondFoodError(w, r, err) {
		return
	}
	if oldPhotoID != nil {
		a.removePhotoFiles(*oldPhotoID)
	}
	writeJSON(w, http.StatusOK, item)
}
