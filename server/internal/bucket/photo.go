package bucket

import (
	"net/http"

	"thread-of-destiny/server/internal/core"
	"thread-of-destiny/server/internal/httpx"
	"thread-of-destiny/server/internal/imaging"
)

// POST /api/bucket/{id}/photo — 본문은 사진 원본 바이트 그대로다. 사진은 한 장이라 이미 있으면 바꾼다. 이루기 전에도 넣을 수 있다.
func (a *Service) HandlePutBucketPhoto(w http.ResponseWriter, r *http.Request) error {
	ctx := r.Context()
	id, u := r.PathValue("id"), core.CurrentUser(r)
	// 20MB를 다 받고 변환까지 한 뒤에 막으면 아까워서, 있는지 먼저 본다.
	var found bool
	if err := a.DB.QueryRow(ctx, `select true from bucket_items where id::text = $1 and couple_id = $2`, id, u.CoupleID).Scan(&found); err != nil {
		return httpx.NotFound(err, bucketNotFound)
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
	var (
		oldPhotoID *string
		fields     string
	)
	if err := tx.QueryRow(ctx, `select b.photo_id::text, `+bucketFields+` from bucket_items b where b.id::text = $1 and b.couple_id = $2 for update`, id, u.CoupleID).Scan(&oldPhotoID, &fields); err != nil {
		return httpx.NotFound(err, bucketNotFound)
	}
	item, err := scanBucket(tx.QueryRow(ctx, bucketWritten(`update bucket_items set photo_id = gen_random_uuid(), photo_width = $2, photo_height = $3, photo_bytes = $4, updated_at = now()
		where id::text = $1 returning *`), id, processed.Width, processed.Height, processed.Size()))
	if err != nil {
		return err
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
	a.queuePush(ctx, u, core.ItemPush{ID: item.ID, EditedFrom: fields})
	return httpx.WriteJSON(w, http.StatusOK, item)
}

// DELETE /api/bucket/{id}/photo
func (a *Service) HandleDeleteBucketPhoto(w http.ResponseWriter, r *http.Request) error {
	ctx := r.Context()
	id, u := r.PathValue("id"), core.CurrentUser(r)
	tx, err := a.DB.Begin(ctx)
	if err != nil {
		return err
	}
	defer tx.Rollback(ctx)
	var (
		oldPhotoID *string
		fields     string
	)
	if err := tx.QueryRow(ctx, `select b.photo_id::text, `+bucketFields+` from bucket_items b where b.id::text = $1 and b.couple_id = $2 for update`, id, u.CoupleID).Scan(&oldPhotoID, &fields); err != nil {
		return httpx.NotFound(err, bucketNotFound)
	}
	item, err := scanBucket(tx.QueryRow(ctx, bucketWritten(`update bucket_items set photo_id = null, photo_width = null, photo_height = null, photo_bytes = null, updated_at = now()
		where id::text = $1 returning *`), id))
	if err != nil {
		return err
	}
	if err := tx.Commit(ctx); err != nil {
		return err
	}
	if oldPhotoID != nil {
		a.Media.RemovePhotoFiles(*oldPhotoID)
	}
	a.queuePush(ctx, u, core.ItemPush{ID: item.ID, EditedFrom: fields})
	return httpx.WriteJSON(w, http.StatusOK, item)
}
