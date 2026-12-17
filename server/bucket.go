package main

import (
	"context"
	"encoding/json"
	"errors"
	"net/http"
	"slices"
	"time"

	"github.com/jackc/pgx/v5"
)

const bucketTitleMaxRunes = 60

// 화면이 이 순서로 칩을 보여 준다. 이름은 apps/web/src/features/bucket/bucket.ts와 같다.
var bucketCategories = []string{"eat", "go", "do"}

var errBucketNotFound = errors.New("버킷리스트를 찾지 못했습니다")

type bucketItem struct {
	ID         string     `json:"id"`
	AuthorID   string     `json:"authorId"`
	Title      string     `json:"title"`
	Categories []string   `json:"categories"`
	CreatedAt  time.Time  `json:"createdAt"`
	DoneAt     *time.Time `json:"doneAt"`
	DoneBy     *string    `json:"doneBy"`
	// 이은 먹도감 음식. 없으면 null이다. 먹은 날은 먹도감이 따로 들고 있어서 버킷리스트 체크와 같이 움직이지 않는다.
	Food *bucketFood `json:"food"`
	// 가기에 붙인 위치. 지도의 깃발 하나와 이어져 있고 없으면 null이다.
	Place *bucketPlace `json:"place"`
}

type bucketFood struct {
	ID   string `json:"id"`
	Name string `json:"name"`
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
	bucketCols  = `b.id::text, b.author_id::text, b.title, b.categories, b.created_at, b.done_at, b.done_by::text, f.id::text, f.name, g.id::text, g.name, g.address, g.lat, g.lng, g.hidden`
	bucketLinks = ` left join food_items f on f.id = b.food_id left join map_flags g on g.id = b.flag_id`
)

// bucketWritten은 고친 줄을 이은 음식, 깃발과 같이 읽는 질의를 만든다. write는 returning *로 끝나야 한다.
func bucketWritten(write string) string {
	return `with b as (` + write + `) select ` + bucketCols + ` from b` + bucketLinks
}

func scanBucket(row pgx.Row) (bucketItem, error) {
	var (
		b                bucketItem
		foodID, foodName *string
		flagID, label    *string
		address          *string
		lat, lng         *float64
		hidden           *bool
	)
	err := row.Scan(&b.ID, &b.AuthorID, &b.Title, &b.Categories, &b.CreatedAt, &b.DoneAt, &b.DoneBy, &foodID, &foodName, &flagID, &label, &address, &lat, &lng, &hidden)
	if foodID != nil && foodName != nil {
		b.Food = &bucketFood{ID: *foodID, Name: *foodName}
	}
	if flagID != nil && label != nil && address != nil && lat != nil && lng != nil {
		b.Place = &bucketPlace{FlagID: *flagID, Label: *label, Address: *address, Lat: *lat, Lng: *lng, Hidden: hidden != nil && *hidden}
	}
	return b, err
}

// cleanCategories는 allowed에 없는 카테고리를 막고 중복을 없앤다. 순서는 allowed를 따른다.
func cleanCategories(in, allowed []string) ([]string, error) {
	for _, c := range in {
		if !slices.Contains(allowed, c) {
			return nil, errors.New("카테고리가 올바르지 않습니다")
		}
	}
	out := []string{}
	for _, c := range allowed {
		if slices.Contains(in, c) {
			out = append(out, c)
		}
	}
	return out, nil
}

type bucketInput struct {
	Title      string   `json:"title"`
	Categories []string `json:"categories"`
	// 있으면 이 이름의 음식을 먹도감에도 담고 잇는다. categories에 eat이 있어야 한다. 이미 음식과 이은 버킷리스트를 고칠 때는 보지 않는다.
	FoodName *string `json:"foodName"`
	// 장소 검색에서 고른 곳. 안 보내면 붙여 둔 위치를 그대로 두고, null이면 뗀다. 붙이려면 categories에 go가 있어야 한다.
	Place json.RawMessage `json:"place"`

	placeSent bool
	place     *pickedPlace
}

// readBucketInput은 다듬은 값을 돌려준다. 실패하면 답을 쓰고 false를 돌려준다.
func readBucketInput(w http.ResponseWriter, r *http.Request) (in bucketInput, ok bool) {
	if err := readJSON(r, &in, 4<<10); err != nil {
		writeError(w, http.StatusBadRequest, "요청을 읽지 못했습니다")
		return in, false
	}
	var err error
	if in.Title, err = cleanBody(in.Title, bucketTitleMaxRunes); err == nil {
		in.Categories, err = cleanCategories(in.Categories, bucketCategories)
	}
	if err == nil && in.FoodName != nil && !slices.Contains(in.Categories, "eat") {
		err = errors.New("먹기를 고른 버킷리스트만 먹도감에 담을 수 있습니다")
	}
	if err == nil && in.FoodName != nil {
		var name string
		name, err = cleanFoodName(*in.FoodName)
		in.FoodName = &name
	}
	if err == nil {
		in.placeSent = len(in.Place) > 0
		in.place, err = cleanPickedPlace(in.Place)
	}
	if err == nil && in.place != nil && !slices.Contains(in.Categories, "go") {
		err = errors.New("가기를 고른 버킷리스트에만 위치를 붙일 수 있습니다")
	}
	if err != nil {
		writeError(w, http.StatusBadRequest, err.Error())
		return in, false
	}
	return in, true
}

// GET /api/bucket — 아직 안 한 것은 최근에 넣은 것부터, 다 한 것은 최근에 한 것부터 뒤에 둔다.
func (a *app) handleListBucket(w http.ResponseWriter, r *http.Request) {
	rows, err := a.db.Query(r.Context(), `select `+bucketCols+` from bucket_items b`+bucketLinks+` where b.couple_id = $1
		order by b.done_at is not null, b.done_at desc, b.created_at desc`, currentUser(r).CoupleID)
	if err != nil {
		a.internalError(w, r, err)
		return
	}
	items, err := pgx.CollectRows(rows, func(row pgx.CollectableRow) (bucketItem, error) { return scanBucket(row) })
	if err != nil {
		a.internalError(w, r, err)
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"items": items})
}

// 담거나 고친 답. foodAdded는 foodName을 받아 먹도감을 살폈을 때만 있고, 새로 담았으면 true, 있던 음식이면 false다.
type bucketSaved struct {
	bucketItem
	FoodAdded *bool `json:"foodAdded,omitempty"`
}

// bucketFoodID는 name인 음식을 먹도감에 아직 안 먹은 음식으로 담고 그 id를 준다.
// 이미 있는 음식이면 담지 않고, 다른 버킷리스트와 잇지 않은 음식일 때만 id를 준다.
func bucketFoodID(ctx context.Context, tx pgx.Tx, u user, name string) (id *string, added bool, err error) {
	var found string
	err = tx.QueryRow(ctx, `insert into food_items (couple_id, author_id, name) values ($1, $2, $3)
		on conflict (couple_id, lower(replace(name, ' ', ''))) do nothing returning id::text`, u.CoupleID, u.ID, name).Scan(&found)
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
	return &found, false, nil
}

// bucketFlagID는 p에 꽂힌 깃발의 id를 준다. 같은 자리에 다른 버킷리스트와 잇지 않은 깃발이 있으면 그것을 쓰고,
// 없으면 가보고 싶은 곳 깃발을 새로 꽂는다. 깃발이 꽉 찼으면 errFlagsFull이다.
func bucketFlagID(ctx context.Context, tx pgx.Tx, u user, p pickedPlace) (string, error) {
	var id string
	err := tx.QueryRow(ctx, `select g.id::text from map_flags g
		where g.couple_id = $1 and g.lat = $2 and g.lng = $3 and not exists (select 1 from bucket_items b where b.flag_id = g.id)
		order by g.created_at limit 1`, u.CoupleID, p.Lat, p.Lng).Scan(&id)
	if err == nil || !errors.Is(err, pgx.ErrNoRows) {
		return id, err
	}
	name := p.Label
	if runes := []rune(name); len(runes) > flagNameMaxRunes {
		name = string(runes[:flagNameMaxRunes])
	}
	err = tx.QueryRow(ctx, `insert into map_flags (couple_id, user_id, name, address, lat, lng, marks)
		select $1, $2, $3, $4, $5, $6, array['star'] where (select count(*) from map_flags where couple_id = $1 and not hidden) < $7 returning id::text`,
		u.CoupleID, u.ID, name, p.Address, p.Lat, p.Lng, mapFlagsMax).Scan(&id)
	if errors.Is(err, pgx.ErrNoRows) {
		return "", errFlagsFull
	}
	return id, err
}

// POST /api/bucket — foodName을 같이 보내면 먹도감에도 아직 안 먹은 음식으로 담고 그 음식과 잇는다.
// 먹도감에 이미 있는 음식이면 새로 담지 않고 foodAdded를 false로 알린다. 그 음식이 다른 버킷리스트와 이어져 있으면 잇지 않는다.
// place를 같이 보내면 그 자리에 깃발을 꽂고 잇는다. 상대에게는 버킷리스트 알림만 보내고 깃발 알림은 따로 보내지 않는다.
func (a *app) handleCreateBucket(w http.ResponseWriter, r *http.Request) {
	in, ok := readBucketInput(w, r)
	if !ok {
		return
	}
	u := currentUser(r)
	ctx := r.Context()
	tx, err := a.db.Begin(ctx)
	if err != nil {
		a.internalError(w, r, err)
		return
	}
	defer tx.Rollback(ctx)
	var (
		foodID, flagID *string
		foodAdded      *bool
	)
	if in.FoodName != nil {
		id, added, err := bucketFoodID(ctx, tx, u, *in.FoodName)
		if err != nil {
			a.internalError(w, r, err)
			return
		}
		foodID, foodAdded = id, &added
	}
	if in.place != nil {
		id, err := bucketFlagID(ctx, tx, u, *in.place)
		if !a.respondBucketFlagError(w, r, err) {
			return
		}
		flagID = &id
	}
	item, err := scanBucket(tx.QueryRow(ctx, bucketWritten(`insert into bucket_items (couple_id, author_id, title, categories, food_id, flag_id)
		values ($1, $2, $3, $4, $5::uuid, $6::uuid) returning *`), u.CoupleID, u.ID, in.Title, in.Categories, foodID, flagID))
	if err != nil {
		a.internalError(w, r, err)
		return
	}
	if err := tx.Commit(ctx); err != nil {
		a.internalError(w, r, err)
		return
	}
	a.notifyPartner(u, pushNote{Kind: pushBucket, Title: u.Nickname + "님의 새 버킷리스트", Body: clip(in.Title), Path: "/decide/bucket", Thread: "bucket"})
	writeJSON(w, http.StatusCreated, bucketSaved{item, foodAdded})
}

// respondBucketFlagError는 err가 있으면 답을 쓰고 false를 돌려준다.
func (a *app) respondBucketFlagError(w http.ResponseWriter, r *http.Request, err error) bool {
	switch {
	case err == nil:
		return true
	case errors.Is(err, errFlagsFull):
		writeError(w, http.StatusConflict, errFlagsFull.Error())
	default:
		a.internalError(w, r, err)
	}
	return false
}

// PUT /api/bucket/{id} — 제목과 카테고리를 고친다. 누가 넣었든 두 사람 모두 고칠 수 있다.
// place를 보내면 위치를 붙이거나 바꾸고, null이면 뗀다. 떼거나 바꿔도 먼저 꽂은 깃발은 지도에 남는다.
func (a *app) handleUpdateBucket(w http.ResponseWriter, r *http.Request) {
	in, ok := readBucketInput(w, r)
	if !ok {
		return
	}
	u := currentUser(r)
	ctx := r.Context()
	tx, err := a.db.Begin(ctx)
	if err != nil {
		a.internalError(w, r, err)
		return
	}
	defer tx.Rollback(ctx)
	var (
		linkedFood, linkedFlag *string
		lat, lng               *float64
	)
	err = tx.QueryRow(ctx, `select b.food_id::text, g.id::text, g.lat, g.lng from bucket_items b left join map_flags g on g.id = b.flag_id
		where b.id::text = $1 and b.couple_id = $2 for update of b`, r.PathValue("id"), u.CoupleID).Scan(&linkedFood, &linkedFlag, &lat, &lng)
	if err != nil {
		a.respondBucket(w, r, bucketItem{}, err)
		return
	}
	var (
		foodID, flagID *string
		foodAdded      *bool
	)
	// 이미 이은 음식이 있으면 그대로 둔다. 음식 하나에 버킷리스트 하나만 이어서 바꿔 잇지 않는다.
	if in.FoodName != nil && linkedFood == nil {
		id, added, err := bucketFoodID(ctx, tx, u, *in.FoodName)
		if err != nil {
			a.internalError(w, r, err)
			return
		}
		foodID, foodAdded = id, &added
	}
	if in.place != nil {
		// 같은 자리를 다시 보냈으면 이어 둔 깃발을 그대로 둔다.
		if linkedFlag != nil && lat != nil && lng != nil && *lat == in.place.Lat && *lng == in.place.Lng {
			flagID = linkedFlag
		} else {
			id, err := bucketFlagID(ctx, tx, u, *in.place)
			if !a.respondBucketFlagError(w, r, err) {
				return
			}
			flagID = &id
		}
	}
	item, err := scanBucket(tx.QueryRow(ctx, bucketWritten(`update bucket_items set title = $3, categories = $4,
			flag_id = case when $5 then $6::uuid else flag_id end, food_id = coalesce($7::uuid, food_id)
		where id::text = $1 and couple_id = $2 returning *`), r.PathValue("id"), u.CoupleID, in.Title, in.Categories, in.placeSent, flagID, foodID))
	if err == nil {
		err = dropOrphanFlags(ctx, tx, *u.CoupleID)
	}
	if err == nil {
		err = tx.Commit(ctx)
	}
	if err != nil {
		a.respondBucket(w, r, item, err)
		return
	}
	writeJSON(w, http.StatusOK, bucketSaved{item, foodAdded})
}

// PUT /api/bucket/{id}/done — done이 true면 지금 사용자가 다 한 것으로 적고, false면 되돌린다.
// 이미 다 한 것을 다시 체크하면 처음 한 때와 사람을 그대로 두고 알림도 다시 보내지 않는다.
func (a *app) handleDoneBucket(w http.ResponseWriter, r *http.Request) {
	var body struct {
		Done bool `json:"done"`
	}
	if err := readJSON(r, &body, 1<<10); err != nil {
		writeError(w, http.StatusBadRequest, "요청을 읽지 못했습니다")
		return
	}
	u := currentUser(r)
	ctx := r.Context()
	var (
		item    bucketItem
		changed bool
		err     error
	)
	if body.Done {
		item, changed, err = a.markBucketDone(ctx, r.PathValue("id"), u)
	} else {
		item, err = scanBucket(a.db.QueryRow(ctx, bucketWritten(`update bucket_items set done_at = null, done_by = null
			where id::text = $1 and couple_id = $2 returning *`), r.PathValue("id"), u.CoupleID))
	}
	if changed {
		a.notifyPartner(u, pushNote{Kind: pushBucket, Title: u.Nickname + "님이 버킷리스트를 이뤘어요", Body: clip(item.Title), Path: "/decide/bucket", Thread: "bucket"})
	}
	a.respondBucket(w, r, item, err)
}

func (a *app) markBucketDone(ctx context.Context, id string, u user) (bucketItem, bool, error) {
	item, err := scanBucket(a.db.QueryRow(ctx, bucketWritten(`update bucket_items set done_at = now(), done_by = $3
		where id::text = $1 and couple_id = $2 and done_at is null returning *`), id, u.CoupleID, u.ID))
	if err == nil {
		return item, true, nil
	}
	if !errors.Is(err, pgx.ErrNoRows) {
		return item, false, err
	}
	item, err = scanBucket(a.db.QueryRow(ctx, `select `+bucketCols+` from bucket_items b`+bucketLinks+` where b.id::text = $1 and b.couple_id = $2`, id, u.CoupleID))
	return item, false, err
}

func (a *app) respondBucket(w http.ResponseWriter, r *http.Request, item bucketItem, err error) {
	if errors.Is(err, pgx.ErrNoRows) {
		writeError(w, http.StatusNotFound, errBucketNotFound.Error())
		return
	}
	if err != nil {
		a.internalError(w, r, err)
		return
	}
	writeJSON(w, http.StatusOK, item)
}

// DELETE /api/bucket/{id} — 이은 먹도감 음식과 깃발은 지우지 않고 남긴다.
func (a *app) handleDeleteBucket(w http.ResponseWriter, r *http.Request) {
	tag, err := a.db.Exec(r.Context(), `delete from bucket_items where id::text = $1 and couple_id = $2`, r.PathValue("id"), currentUser(r).CoupleID)
	if err != nil {
		a.internalError(w, r, err)
		return
	}
	if tag.RowsAffected() == 0 {
		writeError(w, http.StatusNotFound, errBucketNotFound.Error())
		return
	}
	if err := dropOrphanFlags(r.Context(), a.db, *currentUser(r).CoupleID); err != nil {
		a.internalError(w, r, err)
		return
	}
	w.WriteHeader(http.StatusNoContent)
}
