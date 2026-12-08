package main

import (
	"context"
	"errors"
	"net/http"
	"slices"
	"time"

	"github.com/jackc/pgx/v5"
)

const bucketTitleMaxRunes = 60

// 화면이 이 순서로 칩을 보여 준다. 이름은 apps/web/src/bucket.ts와 같다.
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
}

const bucketCols = `id::text, author_id::text, title, categories, created_at, done_at, done_by::text`

func scanBucket(row pgx.Row) (bucketItem, error) {
	var b bucketItem
	err := row.Scan(&b.ID, &b.AuthorID, &b.Title, &b.Categories, &b.CreatedAt, &b.DoneAt, &b.DoneBy)
	return b, err
}

// cleanBucketCategories는 모르는 카테고리를 막고 중복을 없앤다. 순서는 bucketCategories를 따른다.
func cleanBucketCategories(in []string) ([]string, error) {
	for _, c := range in {
		if !slices.Contains(bucketCategories, c) {
			return nil, errors.New("카테고리가 올바르지 않습니다")
		}
	}
	out := []string{}
	for _, c := range bucketCategories {
		if slices.Contains(in, c) {
			out = append(out, c)
		}
	}
	return out, nil
}

type bucketInput struct {
	Title      string   `json:"title"`
	Categories []string `json:"categories"`
	// 새로 담을 때만 본다. 있으면 이 이름의 음식을 먹도감에도 담는다. categories에 eat이 있어야 한다.
	FoodName *string `json:"foodName"`
}

// readBucketInput은 다듬은 값을 돌려준다. 실패하면 답을 쓰고 false를 돌려준다.
func readBucketInput(w http.ResponseWriter, r *http.Request) (in bucketInput, ok bool) {
	if err := readJSON(r, &in, 4<<10); err != nil {
		writeError(w, http.StatusBadRequest, "요청을 읽지 못했습니다")
		return in, false
	}
	var err error
	if in.Title, err = cleanBody(in.Title, bucketTitleMaxRunes); err == nil {
		in.Categories, err = cleanBucketCategories(in.Categories)
	}
	if err == nil && in.FoodName != nil && !slices.Contains(in.Categories, "eat") {
		err = errors.New("먹기를 고른 버킷리스트만 먹도감에 담을 수 있습니다")
	}
	if err == nil && in.FoodName != nil {
		var name string
		name, err = cleanFoodName(*in.FoodName)
		in.FoodName = &name
	}
	if err != nil {
		writeError(w, http.StatusBadRequest, err.Error())
		return in, false
	}
	return in, true
}

// GET /api/bucket — 아직 안 한 것은 최근에 넣은 것부터, 다 한 것은 최근에 한 것부터 뒤에 둔다.
func (a *app) handleListBucket(w http.ResponseWriter, r *http.Request) {
	rows, err := a.db.Query(r.Context(), `select `+bucketCols+` from bucket_items where couple_id = $1
		order by done_at is not null, done_at desc, created_at desc`, currentUser(r).CoupleID)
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

// POST /api/bucket — foodName을 같이 보내면 먹도감에도 아직 안 먹은 음식으로 담는다.
// 먹도감에 이미 있는 음식이면 버킷리스트만 담고 foodAdded를 false로 알린다.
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
	item, err := scanBucket(tx.QueryRow(ctx, `insert into bucket_items (couple_id, author_id, title, categories)
		values ($1, $2, $3, $4) returning `+bucketCols, u.CoupleID, u.ID, in.Title, in.Categories))
	if err != nil {
		a.internalError(w, r, err)
		return
	}
	var foodAdded *bool
	if in.FoodName != nil {
		tag, err := tx.Exec(ctx, `insert into food_items (couple_id, author_id, name) values ($1, $2, $3)
			on conflict (couple_id, lower(replace(name, ' ', ''))) do nothing`, u.CoupleID, u.ID, *in.FoodName)
		if err != nil {
			a.internalError(w, r, err)
			return
		}
		added := tag.RowsAffected() > 0
		foodAdded = &added
	}
	if err := tx.Commit(ctx); err != nil {
		a.internalError(w, r, err)
		return
	}
	a.notifyPartner(u, pushNote{Kind: pushBucket, Title: u.Nickname + "님의 새 버킷리스트", Body: clip(in.Title), Path: "/decide/bucket", Thread: "bucket"})
	writeJSON(w, http.StatusCreated, struct {
		bucketItem
		FoodAdded *bool `json:"foodAdded,omitempty"`
	}{item, foodAdded})
}

// PUT /api/bucket/{id} — 제목과 카테고리를 고친다. 누가 넣었든 두 사람 모두 고칠 수 있다.
func (a *app) handleUpdateBucket(w http.ResponseWriter, r *http.Request) {
	in, ok := readBucketInput(w, r)
	if !ok {
		return
	}
	item, err := scanBucket(a.db.QueryRow(r.Context(), `update bucket_items set title = $3, categories = $4
		where id::text = $1 and couple_id = $2 returning `+bucketCols, r.PathValue("id"), currentUser(r).CoupleID, in.Title, in.Categories))
	a.respondBucket(w, r, item, err)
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
		item, err = scanBucket(a.db.QueryRow(ctx, `update bucket_items set done_at = null, done_by = null
			where id::text = $1 and couple_id = $2 returning `+bucketCols, r.PathValue("id"), u.CoupleID))
	}
	if changed {
		a.notifyPartner(u, pushNote{Kind: pushBucket, Title: u.Nickname + "님이 버킷리스트를 이뤘어요", Body: clip(item.Title), Path: "/decide/bucket", Thread: "bucket"})
	}
	a.respondBucket(w, r, item, err)
}

func (a *app) markBucketDone(ctx context.Context, id string, u user) (bucketItem, bool, error) {
	item, err := scanBucket(a.db.QueryRow(ctx, `update bucket_items set done_at = now(), done_by = $3
		where id::text = $1 and couple_id = $2 and done_at is null returning `+bucketCols, id, u.CoupleID, u.ID))
	if err == nil {
		return item, true, nil
	}
	if !errors.Is(err, pgx.ErrNoRows) {
		return item, false, err
	}
	item, err = scanBucket(a.db.QueryRow(ctx, `select `+bucketCols+` from bucket_items where id::text = $1 and couple_id = $2`, id, u.CoupleID))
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

// DELETE /api/bucket/{id}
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
	w.WriteHeader(http.StatusNoContent)
}
