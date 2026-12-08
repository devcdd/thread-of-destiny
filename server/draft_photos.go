package main

import (
	"context"
	"errors"
	"fmt"
	"log"
	"net/http"
	"slices"
	"time"

	"github.com/jackc/pgx/v5"
)

// 글을 남기기 전에 미리 올려 둔 사진. 글을 쓰는 동안 올려 두면 남길 때 사진을 기다리지 않아도 된다.
// 남기거나 고칠 때 handlePutEntry가 그 글의 사진으로 옮긴다.
// 사진 id와 파일 이름은 옮긴 뒤에도 같아서 파일은 건드리지 않는다.

const (
	// 남기지 않은 사진은 이만큼 지나면 지운다.
	draftPhotoTTL = 7 * 24 * time.Hour
	// 한 사람이 여러 날짜에 걸쳐 올려 둘 수 있는 사진 수. 날짜를 바꿔 가며 사진을 쌓지 못하게 한다.
	draftPhotosPerUser = 8
)

var (
	errTooManyPhotos  = fmt.Errorf("사진은 하루에 %d장까지 올릴 수 있습니다", photosPerEntry)
	errDraftPhotoGone = errors.New("올려 둔 사진을 찾지 못했어요. 그 사진을 빼고 다시 골라 주세요")
)

func loadDraftPhotos(ctx context.Context, q rowsQueryer, userID string, d day) ([]photo, error) {
	rows, err := q.Query(ctx, `select id::text, width, height from draft_photos where user_id = $1 and day = $2 order by created_at`, userID, d)
	if err != nil {
		return nil, err
	}
	list, err := pgx.CollectRows(rows, func(row pgx.CollectableRow) (photo, error) {
		var p photo
		err := row.Scan(&p.ID, &p.Width, &p.Height)
		p.URL, p.ThumbURL = photoURLs(p.ID)
		return p, err
	})
	if list == nil {
		list = []photo{}
	}
	return list, err
}

// draftPhotoRoom은 그날 사진을 더 올려 둘 자리가 있는지 본다. 자리가 없으면 화면에 보여 줄 문구를 돌려준다.
func draftPhotoRoom(ctx context.Context, q queryer, userID string, d day) (string, error) {
	var onDay, total int
	if err := q.QueryRow(ctx, `select count(*) filter (where day = $2), count(*) from draft_photos where user_id = $1`, userID, d).Scan(&onDay, &total); err != nil {
		return "", err
	}
	switch {
	case onDay >= photosPerEntry:
		return errTooManyPhotos.Error(), nil
	case total >= draftPhotosPerUser:
		return "다른 날짜에 올려 둔 사진이 많아요. 그 글을 남기거나 사진을 뺀 뒤에 다시 올려 주세요", nil
	}
	return "", nil
}

// POST /api/days/{day}/draft/photos — 그날 글에 붙일 사진을 미리 올려 둔다. 본문은 사진 원본 바이트 그대로다.
// 올려 둔 사진은 나만 보고, 글을 남기거나 고칠 때 글에 붙는다.
func (a *app) handleAddDraftPhoto(w http.ResponseWriter, r *http.Request) {
	target, err := parseDay(r.PathValue("day"))
	if err != nil {
		writeError(w, http.StatusBadRequest, err.Error())
		return
	}
	ctx := r.Context()
	u := currentUser(r)
	startedOn, err := a.startedOn(ctx, *u.CoupleID)
	if err != nil {
		a.internalError(w, r, err)
		return
	}
	if _, err := checkWritableDay(target, dayOf(a.now()), startedOn); err != nil {
		writeError(w, http.StatusBadRequest, err.Error())
		return
	}
	// 20MB를 다 받고 변환까지 한 뒤에 막으면 아까워서, 자리가 있는지 먼저 본다.
	if full, err := draftPhotoRoom(ctx, a.db, u.ID, target); err != nil {
		a.internalError(w, r, err)
		return
	} else if full != "" {
		writeError(w, http.StatusConflict, full)
		return
	}
	processed, ok := a.receivePhoto(w, r, photoFullSide)
	if !ok {
		return
	}

	tx, err := a.db.Begin(ctx)
	if err != nil {
		a.internalError(w, r, err)
		return
	}
	defer tx.Rollback(ctx)
	// 여러 장을 동시에 올려도 정한 수를 넘지 않게 사용자 행을 잠그고 다시 센다.
	if _, err := tx.Exec(ctx, `select 1 from users where id = $1 for update`, u.ID); err != nil {
		a.internalError(w, r, err)
		return
	}
	if full, err := draftPhotoRoom(ctx, tx, u.ID, target); err != nil {
		a.internalError(w, r, err)
		return
	} else if full != "" {
		writeError(w, http.StatusConflict, full)
		return
	}
	p := photo{Width: processed.width, Height: processed.height}
	if err := tx.QueryRow(ctx, `insert into draft_photos (user_id, day, width, height, bytes) values ($1, $2, $3, $4, $5) returning id::text`,
		u.ID, target, processed.width, processed.height, len(processed.full)+len(processed.thumb)).Scan(&p.ID); err != nil {
		a.internalError(w, r, err)
		return
	}
	if err := a.writePhotoFiles(p.ID, processed); err != nil {
		a.internalError(w, r, err)
		return
	}
	if err := tx.Commit(ctx); err != nil {
		a.removePhotoFiles(p.ID)
		a.internalError(w, r, err)
		return
	}
	p.URL, p.ThumbURL = photoURLs(p.ID)
	writeJSON(w, http.StatusOK, p)
}

// DELETE /api/days/{day}/draft/photos/{photoId} — 미리 올려 둔 사진을 뺀다.
func (a *app) handleDeleteDraftPhoto(w http.ResponseWriter, r *http.Request) {
	target, err := parseDay(r.PathValue("day"))
	if err != nil {
		writeError(w, http.StatusBadRequest, err.Error())
		return
	}
	var id string
	err = a.db.QueryRow(r.Context(), `delete from draft_photos where id::text = $1 and user_id = $2 and day = $3 returning id::text`,
		r.PathValue("photoId"), currentUser(r).ID, target).Scan(&id)
	if errors.Is(err, pgx.ErrNoRows) {
		writeError(w, http.StatusNotFound, "사진을 찾지 못했습니다")
		return
	}
	if err != nil {
		a.internalError(w, r, err)
		return
	}
	a.removePhotoFiles(id)
	w.WriteHeader(http.StatusNoContent)
}

// attachDraftPhotos는 글을 남기거나 고칠 때 removeIDs의 사진을 글에서 빼고, 미리 올려 둔 사진 가운데 draftIDs만 글에 붙인다.
// 화면에서 뺀 사진이 서버에 아직 남아 있어도 붙지 않게, 그날 올려 둔 사진을 모두 붙이지 않고 화면이 보낸 것만 붙인다.
// 빠진 사진 id를 돌려주니 커밋한 뒤에 파일을 지운다.
func attachDraftPhotos(ctx context.Context, tx pgx.Tx, entryID, userID string, d day, removeIDs, draftIDs []string) ([]string, error) {
	// 같은 id를 두 번 보내도 옮긴 수와 맞게 센다.
	draftIDs = slices.Compact(slices.Sorted(slices.Values(draftIDs)))
	if len(draftIDs) > photosPerEntry || len(removeIDs) > photosPerEntry {
		return nil, errTooManyPhotos
	}
	removed := []string{}
	if len(removeIDs) > 0 {
		rows, err := tx.Query(ctx, `delete from entry_photos where entry_id = $1 and id::text = any($2) returning id::text`, entryID, removeIDs)
		if err != nil {
			return nil, err
		}
		if removed, err = pgx.CollectRows(rows, pgx.RowTo[string]); err != nil {
			return nil, err
		}
	}
	if len(draftIDs) == 0 {
		return removed, nil
	}
	moved, err := tx.Exec(ctx, `
		with moved as (delete from draft_photos where user_id = $2 and day = $3 and id::text = any($4) returning id, width, height, bytes, created_at)
		insert into entry_photos (id, entry_id, width, height, bytes, created_at) select id, $1, width, height, bytes, created_at from moved`,
		entryID, userID, d, draftIDs)
	if err != nil {
		return nil, err
	}
	if int(moved.RowsAffected()) != len(draftIDs) {
		return nil, errDraftPhotoGone
	}
	var count int
	if err := tx.QueryRow(ctx, `select count(*) from entry_photos where entry_id = $1`, entryID).Scan(&count); err != nil {
		return nil, err
	}
	if count > photosPerEntry {
		return nil, errTooManyPhotos
	}
	return removed, nil
}

// discardDraftPhotos는 그날 올려 둔 사진을 모두 지운다. 임시저장한 글을 지울 때 같이 비운다.
func (a *app) discardDraftPhotos(ctx context.Context, userID string, d day) error {
	rows, err := a.db.Query(ctx, `delete from draft_photos where user_id = $1 and day = $2 returning id::text`, userID, d)
	if err != nil {
		return err
	}
	ids, err := pgx.CollectRows(rows, pgx.RowTo[string])
	if err != nil {
		return err
	}
	for _, id := range ids {
		a.removePhotoFiles(id)
	}
	return nil
}

// expireDraftPhotos는 올려 두고 남기지 않은 지 오래된 사진을 지운다.
func (a *app) expireDraftPhotos(ctx context.Context) {
	rows, err := a.db.Query(ctx, `delete from draft_photos where created_at < $1 returning id::text`, a.now().Add(-draftPhotoTTL))
	if err != nil {
		log.Printf("draft photo expire: %v", err)
		return
	}
	ids, err := pgx.CollectRows(rows, pgx.RowTo[string])
	if err != nil {
		log.Printf("draft photo expire: %v", err)
		return
	}
	for _, id := range ids {
		a.removePhotoFiles(id)
	}
	if len(ids) > 0 {
		log.Printf("draft photo expire: 남기지 않은 사진 %d장을 지웠습니다", len(ids))
	}
}
