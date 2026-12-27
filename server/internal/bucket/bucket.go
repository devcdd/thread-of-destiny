package bucket

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"net/http"
	"slices"
	"strings"
	"time"
	"unicode/utf8"

	"github.com/jackc/pgx/v5"

	"thread-of-destiny/server/internal/core"
	"thread-of-destiny/server/internal/food"
	"thread-of-destiny/server/internal/geo"
	"thread-of-destiny/server/internal/httpx"
	"thread-of-destiny/server/internal/media"
)

const (
	bucketTitleMaxRunes = 60
	bucketMemoMaxRunes  = 100
)

// 화면이 이 순서로 칩을 보여 준다. 이름은 apps/web/src/features/bucket/bucket.ts와 같다.
var bucketCategories = []string{"eat", "go", "do"}

const bucketNotFound = "버킷리스트를 찾지 못했어요"

type bucketItem struct {
	ID         string     `json:"id"`
	AuthorID   string     `json:"authorId"`
	Title      string     `json:"title"`
	Categories []string   `json:"categories"`
	CreatedAt  time.Time  `json:"createdAt"`
	DoneAt     *time.Time `json:"doneAt"`
	DoneBy     *string    `json:"doneBy"`
	// 마지막으로 고친 때. 고칠 때 baseUpdatedAt으로 되돌려 받아 그사이 바뀌었는지 본다.
	UpdatedAt time.Time    `json:"updatedAt"`
	Memo      string       `json:"memo"`
	Photo     *media.Photo `json:"photo"`
	// 이은 먹도감 음식. 없으면 null이다. 먹은 날은 먹도감이 따로 들고 있어서 버킷리스트 체크와 같이 움직이지 않는다.
	Food *bucketFood `json:"food"`
	// 가기에 붙인 위치. 지도의 깃발 하나와 이어져 있고 없으면 null이다. 같은 자리를 고른 버킷리스트들은 한 깃발에 같이 이어진다.
	Place *bucketPlace `json:"place"`
}

type bucketFood struct {
	ID   string `json:"id"`
	Name string `json:"name"`
	// 같이 먹은 날(YYYY-MM-DD). 아직 안 먹었으면 null
	EatenOn *string `json:"eatenOn"`
}

// 이은 깃발의 이름과 자리. 깃발 이름을 고치면 label도 따라 바뀐다.
type bucketPlace struct {
	FlagID  string  `json:"flagId"`
	Label   string  `json:"label"`
	Address string  `json:"address"`
	Lat     float64 `json:"lat"`
	Lng     float64 `json:"lng"`
	// 지도에서 뽑은 깃발이면 true다. 버킷리스트에서 다시 꽂을 수 있다.
	Hidden bool `json:"hidden"`
}

const (
	bucketCols  = `b.id::text, b.author_id::text, b.title, b.categories, b.created_at, b.done_at, b.done_by::text, b.updated_at, b.memo, b.photo_id::text, b.photo_width, b.photo_height, f.id::text, f.name, f.eaten_on::text, g.id::text, g.name, g.address, g.lat, g.lng, g.hidden`
	bucketLinks = ` left join food_items f on f.id = b.food_id left join map_flags g on g.id = b.flag_id`
)

// bucketWritten은 고친 줄을 이은 음식, 깃발과 같이 읽는 질의를 만든다. write는 returning *로 끝나야 한다.
func bucketWritten(write string) string {
	return `with b as (` + write + `) select ` + bucketCols + ` from b` + bucketLinks
}

func scanBucket(row pgx.Row) (bucketItem, error) {
	var (
		b                bucketItem
		photoID          *string
		width, height    *int
		foodID, foodName *string
		eatenOn          *string
		flagID, label    *string
		address          *string
		lat, lng         *float64
		hidden           *bool
	)
	err := row.Scan(&b.ID, &b.AuthorID, &b.Title, &b.Categories, &b.CreatedAt, &b.DoneAt, &b.DoneBy, &b.UpdatedAt, &b.Memo, &photoID, &width, &height, &foodID, &foodName, &eatenOn, &flagID, &label, &address, &lat, &lng, &hidden)
	if foodID != nil && foodName != nil {
		b.Food = &bucketFood{ID: *foodID, Name: *foodName, EatenOn: eatenOn}
	}
	if photoID != nil && width != nil && height != nil {
		p := media.Photo{ID: *photoID, Width: *width, Height: *height}
		p.URL, p.ThumbURL = media.PhotoURLs(p.ID)
		b.Photo = &p
	}
	if flagID != nil && label != nil && address != nil && lat != nil && lng != nil {
		b.Place = &bucketPlace{FlagID: *flagID, Label: *label, Address: *address, Lat: *lat, Lng: *lng, Hidden: hidden != nil && *hidden}
	}
	return b, err
}

type bucketInput struct {
	Title      string   `json:"title"`
	Categories []string `json:"categories"`
	// 있으면 이 이름의 음식을 먹도감에도 담고 잇는다. categories에 eat이 있어야 한다. 이미 음식과 이은 버킷리스트를 고칠 때는 보지 않는다.
	FoodName *string `json:"foodName"`
	// foodName으로 먹도감에 새로 담는 음식의 카테고리. 이미 있는 음식이면 보지 않는다.
	FoodCategories []string `json:"foodCategories"`
	// 장소 검색에서 고른 곳. 안 보내면 붙여 둔 위치를 그대로 두고, null이면 뗀다. 붙이려면 categories에 go가 있어야 한다.
	Place json.RawMessage `json:"place"`
	// 수정 창을 연 때의 updatedAt. 예전 화면은 보내지 않아서 그때는 그사이 바뀌었는지 보지 않는다.
	BaseUpdatedAt *time.Time `json:"baseUpdatedAt"`
	// 한 줄 메모. 메모를 모르는 예전 화면은 보내지 않아서 그때 고치면 원래 메모를 둔다.
	Memo *string `json:"memo"`
	// 이룬 날(YYYY-MM-DD). 이룬 것을 고칠 때만 본다. 안 보내면 원래 날을 둔다.
	DoneOn *string `json:"doneOn"`

	placeSent bool
	place     *core.PickedPlace
	doneOn    *core.Day
}

// cleanBucketMemo는 메모를 한 줄로 다듬는다. nil이면 보내지 않은 것이다.
func cleanBucketMemo(s *string) (*string, error) {
	if s == nil {
		return nil, nil
	}
	memo := strings.Join(strings.Fields(*s), " ")
	if utf8.RuneCountInString(memo) > bucketMemoMaxRunes {
		return nil, fmt.Errorf("메모는 %d자까지 쓸 수 있어요", bucketMemoMaxRunes)
	}
	return &memo, nil
}

// parseDoneOn은 이룬 날이 오늘이나 그 전인지 본다. nil이면 보내지 않은 것이다.
func parseDoneOn(s *string, today core.Day) (*core.Day, error) {
	if s == nil {
		return nil, nil
	}
	d, err := core.ParseDay(*s)
	if err != nil {
		return nil, err
	}
	if d.After(today) {
		return nil, errors.New("이룬 날은 오늘까지만 고를 수 있어요")
	}
	return &d, nil
}

// doneTime은 이룬 날을 done_at에 적을 때로 바꾼다. 오늘이면 지금이고, 지난 날은 몇 시인지 모르니 그날 낮 12시로 둔다.
func doneTime(day core.Day, now time.Time) time.Time {
	if day.Equal(core.DayOf(now)) {
		return now
	}
	return time.Date(day.Year(), day.Month(), day.Day(), 12, 0, 0, 0, core.KST)
}

// readBucketInput은 다듬은 값을 돌려준다.
func (a *Service) readBucketInput(r *http.Request) (in bucketInput, err error) {
	if err := httpx.ReadJSON(r, &in, 4<<10); err != nil {
		return in, err
	}
	if in.Title, err = core.CleanBody(in.Title, bucketTitleMaxRunes); err == nil {
		in.Categories, err = core.CleanCategories(in.Categories, bucketCategories)
	}
	if err == nil {
		in.Memo, err = cleanBucketMemo(in.Memo)
	}
	if err == nil {
		in.doneOn, err = parseDoneOn(in.DoneOn, core.DayOf(a.Now()))
	}
	if err == nil && in.FoodName != nil && !slices.Contains(in.Categories, "eat") {
		err = errors.New("먹기를 고른 버킷리스트만 먹도감에 담을 수 있어요")
	}
	if err == nil && in.FoodName != nil {
		var name string
		name, err = food.CleanFoodName(*in.FoodName)
		in.FoodName = &name
	}
	if err == nil {
		in.placeSent = len(in.Place) > 0
		in.place, err = core.CleanPickedPlace(in.Place)
	}
	if err == nil && in.place != nil && !slices.Contains(in.Categories, "go") {
		err = errors.New("가기를 고른 버킷리스트에만 위치를 붙일 수 있어요")
	}
	if err != nil {
		return in, httpx.BadRequest(err)
	}
	return in, nil
}

// GET /api/bucket — 아직 안 한 것은 최근에 넣은 것부터, 다 한 것은 최근에 한 것부터 뒤에 둔다.
func (a *Service) HandleListBucket(w http.ResponseWriter, r *http.Request) error {
	rows, err := a.DB.Query(r.Context(), `select `+bucketCols+` from bucket_items b`+bucketLinks+` where b.couple_id = $1
		order by b.done_at is not null, b.done_at desc, b.created_at desc`, core.CurrentUser(r).CoupleID)
	if err != nil {
		return err
	}
	items, err := pgx.CollectRows(rows, func(row pgx.CollectableRow) (bucketItem, error) { return scanBucket(row) })
	if err != nil {
		return err
	}
	return httpx.WriteJSON(w, http.StatusOK, map[string]any{"items": items})
}

// 담거나 고친 답. foodAdded는 foodName을 받아 먹도감을 살폈을 때만 있고, 새로 담았으면 true, 있던 음식이면 false다.
type bucketSaved struct {
	bucketItem
	FoodAdded *bool `json:"foodAdded,omitempty"`
}

// bucketFoodID는 name인 음식을 먹도감에 아직 안 먹은 음식으로 담고 그 id를 준다.
// 이미 있는 음식이면 담지 않고, 다른 버킷리스트와 잇지 않은 음식일 때만 id를 준다.
// categories는 새로 담는 음식에만 단다.
// place는 버킷리스트의 갈 곳이다. 새로 담는 음식과 장소가 없던 음식에 먹으러 갈 곳으로 넣고, 이미 장소가 있는 음식은 그대로 둔다.
func bucketFoodID(ctx context.Context, tx pgx.Tx, u core.User, name string, categories []string, place *core.PickedPlace) (id *string, added bool, err error) {
	var found string
	// 이미 있는 이름이면 도감 번호를 올리지 않는다. 올리면 넣지도 않은 번호가 빈다.
	err = tx.QueryRow(ctx, `with numbered as (
			update couples set food_no = food_no + 1
			where id = $1 and not exists (select 1 from food_items where couple_id = $1 and lower(replace(name, ' ', '')) = lower(replace($3, ' ', '')))
			returning food_no)
		insert into food_items (couple_id, author_id, name, categories, custom_categories, place_label, place_address, place_lat, place_lng, no)
		select $1, $2, $3, $4::text[], `+food.PickCategories("$1", "$5")+`, $6, $7, $8::double precision, $9::double precision, food_no from numbered
		on conflict (couple_id, lower(replace(name, ' ', ''))) do nothing returning id::text`,
		append([]any{u.CoupleID, u.ID, name, food.FixedCategories(categories), categories}, place.Args()...)...).Scan(&found)
	if err == nil {
		return &found, true, nil
	}
	if !errors.Is(err, pgx.ErrNoRows) {
		return nil, false, err
	}
	err = tx.QueryRow(ctx, `select f.id::text from food_items f
		where f.couple_id = $1 and lower(replace(f.name, ' ', '')) = lower(replace($2, ' ', ''))
			and not exists (select 1 from bucket_items b where b.food_id = f.id)`, u.CoupleID, name).Scan(&found)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, false, nil
	}
	if err != nil {
		return nil, false, err
	}
	if place != nil {
		_, err = tx.Exec(ctx, `update food_items set place_label = $2, place_address = $3, place_lat = $4, place_lng = $5, map_hidden = false, updated_at = now()
			where id::text = $1 and place_label is null`, append([]any{found}, place.Args()...)...)
		if err != nil {
			return nil, false, err
		}
	}
	return &found, false, nil
}

// shownFlagPlace는 깃발의 이름과 자리를 장소로 준다. 지도에서 뽑은 깃발이면 nil이다.
func shownFlagPlace(ctx context.Context, tx pgx.Tx, flagID string) (*core.PickedPlace, error) {
	var p core.PickedPlace
	err := tx.QueryRow(ctx, `select name, coalesce(address, ''), lat, lng from map_flags where id::text = $1 and not hidden`, flagID).Scan(&p.Label, &p.Address, &p.Lat, &p.Lng)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, nil
	}
	return &p, err
}

// bucketFlagID는 p에 꽂힌 깃발의 id를 준다. 같은 자리에 깃발이 있으면 다른 버킷리스트와 이어져 있어도 그것을 쓰고, 뽑아 둔 깃발이면 다시 띄운다.
// 없으면 가보고 싶은 곳 깃발을 새로 꽂는다. 깃발이 꽉 찼으면 geo.ErrFlagsFull이고, 슈퍼 프리미엄은 꽉 차지 않는다.
func bucketFlagID(ctx context.Context, tx pgx.Tx, u core.User, p core.PickedPlace) (string, error) {
	var id string
	// 깃발 하나에 버킷리스트 하나만 잇던 때에 같은 자리에 꽂힌 깃발이 둘 남아 있을 수 있어서 보이는 것, 먼저 꽂은 것 순으로 고른다.
	err := tx.QueryRow(ctx, `update map_flags set hidden = false
		where id = (select id from map_flags where couple_id = $1 and lat = $3 and lng = $4 order by hidden, created_at, id limit 1) and (not hidden or `+geo.FlagRoom+`)
		returning id::text`, u.CoupleID, geo.FlagsLimit(u), p.Lat, p.Lng).Scan(&id)
	if err == nil || !errors.Is(err, pgx.ErrNoRows) {
		return id, err
	}
	name := p.Label
	if runes := []rune(name); len(runes) > geo.FlagNameMaxRunes {
		name = string(runes[:geo.FlagNameMaxRunes])
	}
	err = tx.QueryRow(ctx, `insert into map_flags (couple_id, user_id, name, address, lat, lng, marks)
		select $1, $3, $4, $5, $6, $7, array['star'] where `+geo.FlagRoom+` returning id::text`,
		u.CoupleID, geo.FlagsLimit(u), u.ID, name, p.Address, p.Lat, p.Lng).Scan(&id)
	if errors.Is(err, pgx.ErrNoRows) {
		return "", geo.ErrFlagsFull
	}
	return id, err
}

// POST /api/bucket — foodName을 같이 보내면 먹도감에도 아직 안 먹은 음식으로 담고 그 음식과 잇는다.
// 먹도감에 이미 있는 음식이면 새로 담지 않고 foodAdded를 false로 알린다. 그 음식이 다른 버킷리스트와 이어져 있으면 잇지 않는다.
// place를 같이 보내면 그 자리의 깃발과 잇고, 깃발이 없으면 꽂아서 잇는다. 상대에게는 버킷리스트 알림만 보내고 깃발 알림은 따로 보내지 않는다.
// foodName과 place를 같이 보내면 그 자리를 음식의 먹으러 갈 곳으로도 넣는다. 이미 장소가 있는 음식은 그대로 둔다.
func (a *Service) HandleCreateBucket(w http.ResponseWriter, r *http.Request) error {
	in, err := a.readBucketInput(r)
	if err != nil {
		return err
	}
	u := core.CurrentUser(r)
	ctx := r.Context()
	tx, err := a.DB.Begin(ctx)
	if err != nil {
		return err
	}
	defer tx.Rollback(ctx)
	var (
		foodID, flagID *string
		foodAdded      *bool
	)
	if in.FoodName != nil {
		id, added, err := bucketFoodID(ctx, tx, u, *in.FoodName, in.FoodCategories, in.place)
		if err != nil {
			return err
		}
		foodID, foodAdded = id, &added
	}
	if in.place != nil {
		id, err := bucketFlagID(ctx, tx, u, *in.place)
		if err != nil {
			return err
		}
		flagID = &id
	}
	item, err := scanBucket(tx.QueryRow(ctx, bucketWritten(`insert into bucket_items (couple_id, author_id, title, categories, food_id, flag_id, memo)
		values ($1, $2, $3, $4, $5::uuid, $6::uuid, coalesce($7, '')) returning *`), u.CoupleID, u.ID, in.Title, in.Categories, foodID, flagID, in.Memo))
	if err != nil {
		return err
	}
	if err := tx.Commit(ctx); err != nil {
		return err
	}
	a.queuePush(ctx, u, core.ItemPush{ID: item.ID, IsNew: true})
	return httpx.WriteJSON(w, http.StatusCreated, bucketSaved{item, foodAdded})
}

// PUT /api/bucket/{id} — 제목과 카테고리, 메모를 고친다. 누가 넣었든 두 사람 모두 고칠 수 있고, 바뀐 것이 있으면 상대에게 알린다.
// 이룬 것이면 doneOn으로 이룬 날도 고친다. 체크한 사람은 그대로 둔다.
// place를 보내면 위치를 붙이거나 바꾸고, null이면 뗀다. 떼거나 바꿔도 먼저 꽂은 깃발은 지도에 남는다.
// foodName으로 음식을 새로 이을 때는 이 버킷리스트의 갈 곳을 음식의 먹으러 갈 곳으로도 넣는다. 이미 장소가 있는 음식은 그대로 둔다.
// 창을 연 뒤에 누가 고쳤거나 체크를 바꿨으면 덮어쓰지 않고 409로 답한다.
func (a *Service) HandleUpdateBucket(w http.ResponseWriter, r *http.Request) error {
	in, err := a.readBucketInput(r)
	if err != nil {
		return err
	}
	u := core.CurrentUser(r)
	ctx := r.Context()
	tx, err := a.DB.Begin(ctx)
	if err != nil {
		return err
	}
	defer tx.Rollback(ctx)
	var (
		linkedFood, linkedFlag *string
		lat, lng               *float64
		updatedAt              time.Time
		doneAt                 *time.Time
		fields                 string
	)
	err = tx.QueryRow(ctx, `select b.food_id::text, g.id::text, g.lat, g.lng, b.updated_at, b.done_at, `+bucketFields+` from bucket_items b left join map_flags g on g.id = b.flag_id
		where b.id::text = $1 and b.couple_id = $2 for update of b`, r.PathValue("id"), u.CoupleID).Scan(&linkedFood, &linkedFlag, &lat, &lng, &updatedAt, &doneAt, &fields)
	if err != nil {
		return httpx.NotFound(err, bucketNotFound)
	}
	if in.BaseUpdatedAt != nil && !in.BaseUpdatedAt.Equal(updatedAt) {
		return httpx.Error(http.StatusConflict, "그 사이 이 버킷리스트가 수정됐어요. 바뀐 내용을 보고 다시 수정해 주세요")
	}
	var (
		foodID, flagID *string
		foodAdded      *bool
	)
	// 이미 이은 음식이 있으면 그대로 둔다. 음식 하나에 버킷리스트 하나만 이어서 바꿔 잇지 않는다.
	if in.FoodName != nil && linkedFood == nil {
		place := in.place
		// place를 안 보냈으면 붙여 둔 위치가 그대로 갈 곳이다. 가기를 끄면 화면이 null을 보내 위치를 뗀다.
		if !in.placeSent && linkedFlag != nil && slices.Contains(in.Categories, "go") {
			if place, err = shownFlagPlace(ctx, tx, *linkedFlag); err != nil {
				return err
			}
		}
		id, added, err := bucketFoodID(ctx, tx, u, *in.FoodName, in.FoodCategories, place)
		if err != nil {
			return err
		}
		foodID, foodAdded = id, &added
	}
	if in.place != nil {
		// 같은 자리를 다시 보냈으면 이어 둔 깃발을 그대로 둔다.
		if linkedFlag != nil && lat != nil && lng != nil && *lat == in.place.Lat && *lng == in.place.Lng {
			flagID = linkedFlag
		} else {
			id, err := bucketFlagID(ctx, tx, u, *in.place)
			if err != nil {
				return err
			}
			flagID = &id
		}
	}
	if doneAt != nil && in.doneOn != nil && !core.DayOf(*doneAt).Equal(*in.doneOn) {
		doneAt = new(doneTime(*in.doneOn, a.Now()))
	}
	item, err := scanBucket(tx.QueryRow(ctx, bucketWritten(`update bucket_items set title = $3, categories = $4,
			flag_id = case when $5 then $6::uuid else flag_id end, food_id = coalesce($7::uuid, food_id), memo = coalesce($8, memo), done_at = $9, updated_at = now()
		where id::text = $1 and couple_id = $2 returning *`), r.PathValue("id"), u.CoupleID, in.Title, in.Categories, in.placeSent, flagID, foodID, in.Memo, doneAt))
	if err == nil {
		err = tx.Commit(ctx)
	}
	if err != nil {
		return httpx.NotFound(err, bucketNotFound)
	}
	a.queuePush(ctx, u, core.ItemPush{ID: item.ID, EditedFrom: fields})
	return httpx.WriteJSON(w, http.StatusOK, bucketSaved{item, foodAdded})
}

// PUT /api/bucket/{id}/done — done이 true면 지금 사용자가 다 한 것으로 적고, false면 되돌린다.
// 이미 다 한 것을 다시 체크하면 처음 한 때와 사람을 그대로 두고 알림도 다시 보내지 않는다.
// 체크를 푼 것을 되돌릴 때는 doneAt과 doneBy에 풀기 전 값을 같이 보낸다. 그 값을 그대로 다시 적고 알림은 보내지 않는다.
// doneOn을 보내면 그날 이룬 것으로 적고, 안 보내면 지금 이룬 것이다. memo를 보내면 메모도 같이 바꾼다. 체크하면서 적은 메모를 되돌릴 때도 쓴다.
// 체크를 풀 때는 화면에 보이던 이룬 때를 doneAt에 같이 보낸다. 그사이 상대가 다른 때로 고쳤으면 지우지 않고 409로 답한다. 예전 화면은 보내지 않는다.
func (a *Service) HandleDoneBucket(w http.ResponseWriter, r *http.Request) error {
	var body struct {
		Done   bool       `json:"done"`
		DoneAt *time.Time `json:"doneAt"`
		DoneBy *string    `json:"doneBy"`
		DoneOn *string    `json:"doneOn"`
		Memo   *string    `json:"memo"`
	}
	if err := httpx.ReadJSON(r, &body, 4<<10); err != nil {
		return err
	}
	memo, err := cleanBucketMemo(body.Memo)
	if err != nil {
		return httpx.BadRequest(err)
	}
	doneOn, err := parseDoneOn(body.DoneOn, core.DayOf(a.Now()))
	if err != nil {
		return httpx.BadRequest(err)
	}
	u := core.CurrentUser(r)
	ctx := r.Context()
	var (
		item             bucketItem
		changed, wasDone bool
	)
	switch {
	case body.Done && body.DoneAt != nil:
		item, err = a.restoreBucketDone(ctx, r.PathValue("id"), u, *body.DoneAt, body.DoneBy)
	case body.Done:
		doneAt := a.Now()
		if doneOn != nil {
			doneAt = doneTime(*doneOn, doneAt)
		}
		item, changed, err = a.markBucketDone(ctx, r.PathValue("id"), u, doneAt, memo)
	default:
		if err := a.DB.QueryRow(ctx, `select done_at is not null from bucket_items where id::text = $1 and couple_id = $2`, r.PathValue("id"), u.CoupleID).Scan(&wasDone); err != nil {
			return httpx.NotFound(err, bucketNotFound)
		}
		item, err = scanBucket(a.DB.QueryRow(ctx, bucketWritten(`update bucket_items set done_at = null, done_by = null, memo = coalesce($4, memo), updated_at = now()
			where id::text = $1 and couple_id = $2 and ($3::timestamptz is null or done_at is null or done_at = $3) returning *`), r.PathValue("id"), u.CoupleID, body.DoneAt, memo))
		if errors.Is(err, pgx.ErrNoRows) {
			return core.MissingOrChanged(ctx, a.DB, "bucket_items", r.PathValue("id"), u, bucketNotFound, "그 사이 이룬 날이 바뀌었어요. 바뀐 날을 보고 다시 눌러 주세요")
		}
	}
	if err != nil {
		return httpx.NotFound(err, bucketNotFound)
	}
	if changed {
		a.queuePush(ctx, u, core.ItemPush{ID: item.ID, IsDone: true})
	}
	if wasDone {
		a.queuePush(ctx, u, core.ItemPush{ID: item.ID, IsUndone: true, DaysBefore: 1})
	}
	return httpx.WriteJSON(w, http.StatusOK, item)
}

// bucketPath는 버킷리스트 알림 주소다. 화면이 그 항목까지 내려가 잠깐 강조한다.
func bucketPath(id string) string {
	return "/gifts/bucket?item=" + id
}

func (a *Service) markBucketDone(ctx context.Context, id string, u core.User, doneAt time.Time, memo *string) (bucketItem, bool, error) {
	item, err := scanBucket(a.DB.QueryRow(ctx, bucketWritten(`update bucket_items set done_at = $4, done_by = $3, memo = coalesce($5, memo), updated_at = now()
		where id::text = $1 and couple_id = $2 and done_at is null returning *`), id, u.CoupleID, u.ID, doneAt, memo))
	if err == nil {
		return item, true, nil
	}
	if !errors.Is(err, pgx.ErrNoRows) {
		return item, false, err
	}
	item, err = a.bucketByID(ctx, id, u)
	return item, false, err
}

func (a *Service) bucketByID(ctx context.Context, id string, u core.User) (bucketItem, error) {
	return scanBucket(a.DB.QueryRow(ctx, `select `+bucketCols+` from bucket_items b`+bucketLinks+` where b.id::text = $1 and b.couple_id = $2`, id, u.CoupleID))
}

// restoreBucketDone은 체크를 풀기 전의 doneAt과 doneBy를 다시 적는다. doneBy는 탈퇴해서 비었으면 nil이다.
// 그사이 누가 다시 체크했으면 그 기록을 그대로 둔다.
func (a *Service) restoreBucketDone(ctx context.Context, id string, u core.User, doneAt time.Time, doneBy *string) (bucketItem, error) {
	// 기기 시계가 조금 빠를 수 있어서 1분까지는 받는다.
	if doneAt.After(a.Now().Add(time.Minute)) {
		return bucketItem{}, httpx.Error(http.StatusBadRequest, "이룬 때가 올바르지 않아요")
	}
	if doneBy != nil {
		var isMember bool
		if err := a.DB.QueryRow(ctx, `select exists (select 1 from users where id::text = $1 and couple_id = $2)`, *doneBy, u.CoupleID).Scan(&isMember); err != nil {
			return bucketItem{}, err
		}
		if !isMember {
			return bucketItem{}, httpx.Error(http.StatusBadRequest, "이룬 사람이 올바르지 않아요")
		}
	}
	item, err := scanBucket(a.DB.QueryRow(ctx, bucketWritten(`update bucket_items set done_at = $3, done_by = $4::uuid, updated_at = now()
		where id::text = $1 and couple_id = $2 and done_at is null returning *`), id, u.CoupleID, doneAt, doneBy))
	if errors.Is(err, pgx.ErrNoRows) {
		return a.bucketByID(ctx, id, u)
	}
	return item, err
}

// DELETE /api/bucket/{id} — 이은 먹도감 음식과 깃발은 지우지 않고 남기고, 상대에게 알린다.
func (a *Service) HandleDeleteBucket(w http.ResponseWriter, r *http.Request) error {
	var (
		photoID *string
		removed core.PushedItem
	)
	u := core.CurrentUser(r)
	err := a.DB.QueryRow(r.Context(), `delete from bucket_items where id::text = $1 and couple_id = $2 returning photo_id::text, id::text, title`, r.PathValue("id"), u.CoupleID).Scan(&photoID, &removed.ID, &removed.Name)
	if err != nil {
		return httpx.NotFound(err, bucketNotFound)
	}
	if photoID != nil {
		a.Media.RemovePhotoFiles(*photoID)
	}
	a.queuePush(r.Context(), u, core.ItemPush{ID: removed.ID, Removed: &removed})
	return httpx.NoContent(w)
}
