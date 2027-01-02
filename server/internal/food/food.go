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
	ID       string `json:"id"`
	AuthorID string `json:"authorId"`
	// 도감 번호. 추가할 때 정하고, 앞의 음식을 지워도 바뀌지 않는다.
	No        int       `json:"no"`
	Name      string    `json:"name"`
	Memo      string    `json:"memo"`
	CreatedAt time.Time `json:"createdAt"`
	// 마지막으로 고친 때. 고칠 때 baseUpdatedAt으로 되돌려 받아 그사이 바뀌었는지 본다.
	UpdatedAt time.Time `json:"updatedAt"`
	// 가장 최근에 같이 먹은 날(YYYY-MM-DD). 아직 안 먹었으면 null
	EatenOn *string `json:"eatenOn"`
	// 같이 먹은 날을 최근 것부터 하루에 하나씩. 아직 안 먹었으면 비어 있다.
	EatenDays []EatenDay `json:"eatenDays"`
	// 대표 사진. Photos의 첫 장이고, 사진이 없으면 null
	Photo  *media.Photo  `json:"photo"`
	Photos []media.Photo `json:"photos"`
	// 두 사람이 저마다 마지막으로 매긴 별점의 평균. 아무도 안 매겼거나 보는 사람에게 가린 댓글이 있으면 null. seenBy가 채운다.
	Rating *float64 `json:"rating"`
	// 상대는 별점을 매겼는데 보는 사람이 아직 댓글을 안 남겨서 Rating을 가렸으면 true. seenBy가 채운다.
	RatingLocked bool `json:"ratingLocked"`
	CommentCount int  `json:"commentCount"`
	average      *float64
	commenters   []string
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
const foodCols = `f.id::text, f.author_id::text, f.no, f.name, f.memo, f.created_at, f.updated_at, f.eaten_on::text,
	(select coalesce(json_agg(json_build_object('day', d.day::text, 'time', to_char(d.eaten_time, 'HH24:MI'), 'by', d.checked_by::text, 'at', d.checked_at) order by d.day desc), '[]') from food_eaten_days d where d.food_id = f.id),
	(select coalesce(json_agg(json_build_object('id', p.id::text, 'width', p.width, 'height', p.height) order by p.position, p.id), '[]') from food_photos p where p.food_id = f.id),
	(select avg(x.rating)::double precision from (select distinct on (c.user_id) c.rating from food_comments c where c.food_id = f.id and c.rating is not null order by c.user_id, c.created_at desc, c.id) x),
	(select count(*) from food_comments c where c.food_id = f.id),
	array(select distinct c.user_id::text from food_comments c where c.food_id = f.id),
	f.categories || f.custom_categories::text[], f.place_label, f.place_address, f.place_lat, f.place_lng, f.map_hidden,
	(select b.id::text from bucket_items b where b.food_id = f.id), (select b.title from bucket_items b where b.food_id = f.id),
	coalesce((select b.done_at is not null from bucket_items b where b.food_id = f.id), false), (select b.photo_id::text from bucket_items b where b.food_id = f.id)`

type foodScanned struct {
	placeLabel, address *string
	lat, lng            *float64
	bucketID, bucket    *string
	bucketDone          bool
	bucketPhotoID       *string
}

func foodDest(f *FoodItem, x *foodScanned) []any {
	return []any{&f.ID, &f.AuthorID, &f.No, &f.Name, &f.Memo, &f.CreatedAt, &f.UpdatedAt, &f.EatenOn, &f.EatenDays, &f.Photos, &f.average, &f.CommentCount, &f.commenters, &f.Categories, &x.placeLabel, &x.address, &x.lat, &x.lng, &f.MapHidden, &x.bucketID, &x.bucket, &x.bucketDone, &x.bucketPhotoID}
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
		f.Bucket = &core.LinkedBucket{ID: *x.bucketID, Title: *x.bucket, Done: x.bucketDone, ThumbURL: media.ThumbURLOf(x.bucketPhotoID)}
	}
	for i := range f.Photos {
		f.Photos[i].URL, f.Photos[i].ThumbURL = media.PhotoURLs(f.Photos[i].ID)
	}
	if len(f.Photos) > 0 {
		f.Photo = &f.Photos[0]
	}
	return f, nil
}

// seenBy는 u에게 보여도 되는 별점만 채운다. 상대가 먼저 남긴 점수에 끌리지 않게 내 댓글을 남기기 전에는 가린다.
// 부르는 것을 잊어도 점수가 새지 않게 scanFood는 Rating을 비워 둔다.
func (f FoodItem) seenBy(u core.User) FoodItem {
	f.Rating = nil
	hasCommented := slices.Contains(f.commenters, u.ID)
	if hasCommented {
		f.Rating = f.average
	}
	f.RatingLocked = f.average != nil && !hasCommented
	return f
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

type foodInput struct {
	Name    string  `json:"name"`
	Memo    string  `json:"memo"`
	EatenOn *string `json:"eatenOn"`
	// 저장한 뒤에 남을 먹은 날 전부. 먹은 날을 하나만 아는 예전 화면은 보내지 않아서 그때는 eatenOn을 본다.
	EatenDays *[]string `json:"eatenDays"`
	// eatenDays의 날마다 먹은 시각(HH:MM). 없는 날은 시각을 뺀다. 예전 화면은 아예 보내지 않아서 그때는 원래 시각을 둔다.
	EatenTimes map[string]string `json:"eatenTimes"`
	// 카테고리를 모르는 예전 화면은 보내지 않는다. 그때 고치면 원래 카테고리를 그대로 둔다.
	Categories *[]string `json:"categories"`
	// 장소를 모르는 예전 화면은 보내지 않아서 원래 장소를 둔다. null이면 장소를 뺀다.
	Place json.RawMessage `json:"place"`
	// 수정 창을 연 때의 updatedAt. 예전 화면은 보내지 않아서 그때는 그사이 바뀌었는지 보지 않는다.
	BaseUpdatedAt *time.Time `json:"baseUpdatedAt"`
}

type cleanFood struct {
	name, memo string
	// daysSent가 false면 eatenOn만 온 것이다.
	eatenOn   *core.Day
	eatenDays []core.Day
	daysSent  bool
	// eatenDays와 짝이 맞는 먹은 시각. nil이면 보내지 않은 것이다.
	eatenTimes []*string
	// 화면이 보낸 그대로다. nil이면 보내지 않은 것이다. 직접 추가한 카테고리는 저장할 때 PickCategories가 여기서 고른다.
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
	if err := httpx.ReadJSON(r, &body, eatenDaysMaxBytes); err != nil {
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
	if err == nil && body.EatenDays != nil {
		in.daysSent = true
		in.eatenDays, err = parseEatenDays(*body.EatenDays, core.DayOf(a.Now()))
		if err == nil && body.EatenTimes != nil {
			in.eatenTimes, err = parseEatenTimes(in.eatenDays, body.EatenTimes)
		}
	}
	if body.Categories != nil {
		in.categories = *body.Categories
		in.fixedCategories = FixedCategories(in.categories)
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

// daysAfter는 저장한 뒤에 남을 먹은 날을 준다. before는 지금 적힌 날이고 최근 것부터다.
// 예전 화면이 보낸 eatenOn은 그 화면에 보이던 가장 최근 날을 고친 것으로 본다.
func (in cleanFood) daysAfter(before []core.Day) ([]core.Day, error) {
	if in.daysSent {
		return in.eatenDays, nil
	}
	if in.eatenOn == nil {
		if len(before) > 1 {
			return nil, httpx.Error(http.StatusConflict, eatenDaysHidden)
		}
		return nil, nil
	}
	older := before[min(1, len(before)):]
	return append(daysNotIn(older, []core.Day{*in.eatenOn}), *in.eatenOn), nil
}

func isUniqueViolation(err error) bool {
	var pgErr *pgconn.PgError
	return errors.As(err, &pgErr) && pgErr.Code == "23505"
}

// foodPath는 먹도감 알림 주소다. 화면이 그 음식까지 내려가 잠깐 강조한다.
func foodPath(id string) string {
	return "/gifts/foods?item=" + id
}

// GET /api/foods — 추가한 순서대로 준다. 직접 추가한 카테고리도 같이 준다.
func (a *Service) HandleListFoods(w http.ResponseWriter, r *http.Request) error {
	ctx, u := r.Context(), core.CurrentUser(r)
	categories, err := a.categoriesOf(ctx, u.CoupleID)
	if err != nil {
		return err
	}
	rows, err := a.DB.Query(ctx, `select `+foodCols+` from food_items f where f.couple_id = $1 order by f.created_at, f.id`, u.CoupleID)
	if err != nil {
		return err
	}
	items, err := pgx.CollectRows(rows, func(row pgx.CollectableRow) (FoodItem, error) { return scanFood(row) })
	if err != nil {
		return err
	}
	for i := range items {
		items[i] = items[i].seenBy(u)
	}
	return httpx.WriteJSON(w, http.StatusOK, map[string]any{"items": items, "categories": categories})
}

// POST /api/foods — 먹은 날을 같이 보내면 이미 먹은 음식으로 담는다.
func (a *Service) HandleCreateFood(w http.ResponseWriter, r *http.Request) error {
	in, err := a.readFoodInput(r)
	if err != nil {
		return err
	}
	days, err := in.daysAfter(nil)
	if err != nil {
		return err
	}
	ctx, u := r.Context(), core.CurrentUser(r)
	tx, err := a.DB.Begin(ctx)
	if err != nil {
		return err
	}
	defer tx.Rollback(ctx)
	var id string
	err = tx.QueryRow(ctx, `with numbered as (update couples set food_no = food_no + 1 where id = $1 returning food_no)
		insert into food_items (couple_id, author_id, name, memo, categories, custom_categories, place_label, place_address, place_lat, place_lng, no)
		select $1, $2, $3, $4, coalesce($5::text[], '{}'), `+PickCategories("$1", "$6")+`, $7, $8, $9::double precision, $10::double precision, food_no from numbered returning id::text`,
		append([]any{u.CoupleID, u.ID, in.name, in.memo, in.fixedCategories, in.categories}, in.place.Args()...)...).Scan(&id)
	if err != nil {
		return foodError(err)
	}
	if err := writeEatenDays(ctx, tx, id, u, nil, days); err != nil {
		return err
	}
	if err := writeEatenTimes(ctx, tx, id, in.eatenDays, in.eatenTimes); err != nil {
		return err
	}
	item, err := touchFood(ctx, tx, id)
	if err != nil {
		return err
	}
	if err := tx.Commit(ctx); err != nil {
		return err
	}
	a.queuePush(ctx, u, core.ItemPush{ID: item.ID, IsNew: true, IsDone: len(days) > 0})
	return httpx.WriteJSON(w, http.StatusCreated, item.seenBy(core.CurrentUser(r)))
}

// PUT /api/foods/{id} — 누가 담았든 두 사람 모두 고칠 수 있다. 먹은 날이 늘었거나 바뀐 것이 있으면 상대에게 알린다.
// 창을 연 뒤에 누가 고쳤거나 체크나 사진을 바꿨으면 덮어쓰지 않고 409로 답한다.
func (a *Service) HandleUpdateFood(w http.ResponseWriter, r *http.Request) error {
	in, err := a.readFoodInput(r)
	if err != nil {
		return err
	}
	ctx, id, u := r.Context(), r.PathValue("id"), core.CurrentUser(r)
	tx, err := a.DB.Begin(ctx)
	if err != nil {
		return err
	}
	defer tx.Rollback(ctx)
	updatedAt, fields, before, err := lockFood(ctx, tx, id, u)
	if err != nil {
		return err
	}
	if in.baseUpdatedAt != nil && !in.baseUpdatedAt.Equal(updatedAt) {
		return httpx.Error(http.StatusConflict, "그 사이 이 음식이 수정됐어요. 바뀐 내용을 보고 다시 수정해 주세요")
	}
	after, err := in.daysAfter(before)
	if err != nil {
		return err
	}
	if err := writeEatenDays(ctx, tx, id, u, before, after); err != nil {
		return err
	}
	if err := writeEatenTimes(ctx, tx, id, in.eatenDays, in.eatenTimes); err != nil {
		return err
	}
	_, err = tx.Exec(ctx, `update food_items f set name = $3, memo = $4, categories = coalesce($5::text[], f.categories),
			custom_categories = case when $6::text[] is null then f.custom_categories else `+PickCategories("$2", "$6")+` end,
			place_label = case when $7 then $8 else f.place_label end, place_address = case when $7 then $9 else f.place_address end,
			place_lat = case when $7 then $10 else f.place_lat end, place_lng = case when $7 then $11 else f.place_lng end,
			map_hidden = case when $7 then false else f.map_hidden end
		where f.id::text = $1 and f.couple_id = $2`,
		append([]any{id, u.CoupleID, in.name, in.memo, in.fixedCategories, in.categories, in.placeSent}, in.place.Args()...)...)
	if err != nil {
		return foodError(err)
	}
	item, err := touchFood(ctx, tx, id)
	if err != nil {
		return err
	}
	if err := tx.Commit(ctx); err != nil {
		return err
	}
	a.queuePush(ctx, u, core.ItemPush{ID: item.ID, EditedFrom: fields})
	a.notifyEaten(ctx, u, item, len(before))
	return httpx.WriteJSON(w, http.StatusOK, item.seenBy(core.CurrentUser(r)))
}

// foodError는 음식을 쓰다 난 오류를 화면에 보여 줄 답으로 바꾼다.
func foodError(err error) error {
	if isUniqueViolation(err) {
		return httpx.Error(http.StatusConflict, "이미 먹도감에 있는 음식이에요")
	}
	return httpx.NotFound(err, foodNotFound)
}

// DELETE /api/foods/{id} — 사진과 댓글까지 지우고 상대에게 알린다.
func (a *Service) HandleDeleteFood(w http.ResponseWriter, r *http.Request) error {
	ctx, id, u := r.Context(), r.PathValue("id"), core.CurrentUser(r)
	tx, err := a.DB.Begin(ctx)
	if err != nil {
		return err
	}
	defer tx.Rollback(ctx)
	if _, _, _, err := lockFood(ctx, tx, id, u); err != nil {
		return err
	}
	// 사진과 댓글 행은 음식과 함께 지워져서 파일 이름을 먼저 챙긴다.
	photoRows, err := tx.Query(ctx, `select id::text from food_photos where food_id::text = $1`, id)
	if err != nil {
		return err
	}
	photoIDs, err := pgx.CollectRows(photoRows, pgx.RowTo[string])
	if err != nil {
		return err
	}
	voices, err := media.CollectVoiceFiles(tx.Query(ctx, `select voice_id::text, voice_ext from food_comments where food_id::text = $1 and voice_id is not null`, id))
	if err != nil {
		return err
	}
	var removed core.PushedItem
	if err := tx.QueryRow(ctx, `delete from food_items where id::text = $1 returning id::text, name`, id).Scan(&removed.ID, &removed.Name); err != nil {
		return foodError(err)
	}
	if err := tx.Commit(ctx); err != nil {
		return err
	}
	for _, photoID := range photoIDs {
		a.Media.RemovePhotoFiles(photoID)
	}
	a.Media.RemoveVoiceFiles(voices)
	a.queuePush(ctx, u, core.ItemPush{ID: removed.ID, Removed: &removed})
	return httpx.NoContent(w)
}
