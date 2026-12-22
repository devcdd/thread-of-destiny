package diary

import (
	"context"
	"fmt"
	"net/http"

	"github.com/jackc/pgx/v5"

	"thread-of-destiny/server/internal/core"
	"thread-of-destiny/server/internal/httpx"
	"thread-of-destiny/server/internal/imaging"
	"thread-of-destiny/server/internal/media"
)

const (
	// 사람마다 하루(글 하나)에 올릴 수 있는 사진 수
	PhotosPerEntry = 2
	// 슈퍼 프리미엄이 하루에 올릴 수 있는 사진 수
	SuperPhotosPerEntry = 10
)

func photosPerEntry(u core.User) int {
	if u.PremiumLevel.AtLeast(core.LevelSuper) {
		return SuperPhotosPerEntry
	}
	return PhotosPerEntry
}

// photoGrade는 올린 사람의 등급에 맞는 본 사진 크기와 품질이다. 올릴 때 정해지고 등급이 바뀌어도 올려 둔 사진은 그대로다.
func photoGrade(u core.User) imaging.Grade {
	if u.PremiumLevel.AtLeast(core.LevelSuper) {
		return imaging.GradeSuper
	}
	return imaging.GradeFull
}

// tooManyPhotosError는 하루에 올릴 수 있는 사진 수를 넘겼다는 오류다. 값이 그 수다.
type tooManyPhotosError int

func (e tooManyPhotosError) Error() string {
	return fmt.Sprintf("사진은 하루에 %d장까지 올릴 수 있어요", int(e))
}

func (a *Service) loadPhotos(ctx context.Context, e *entry) error {
	rows, err := a.DB.Query(ctx, `select id::text, width, height from entry_photos where entry_id = $1 order by position, created_at`, e.ID)
	if err != nil {
		return err
	}
	list, err := pgx.CollectRows(rows, func(row pgx.CollectableRow) (media.Photo, error) {
		var p media.Photo
		err := row.Scan(&p.ID, &p.Width, &p.Height)
		p.URL, p.ThumbURL = media.PhotoURLs(p.ID)
		return p, err
	})
	if err != nil {
		return err
	}
	e.Photos = list
	return nil
}

// myEditableEntry는 내 글이고 아직 고칠 수 있는 날(쓴 날)인지 확인한다. 사진도 글과 같은 기간에만 더하고 뺀다.
// adding이면 글을 남긴 직후 자정이 지나도 사진을 올릴 수 있게 core.CanAddPhoto로 본다.
func (a *Service) myEditableEntry(ctx context.Context, q core.Queryer, entryID string, u core.User, lock, adding bool) (entry, error) {
	query := `select ` + entryCols + ` from entries where id::text = $1 and user_id = $2`
	if lock {
		query += ` for update`
	}
	e, err := a.scanEntry(q.QueryRow(ctx, query, entryID, u.ID), u.ID)
	if err != nil {
		return e, httpx.NotFound(err, "내 글을 찾지 못했어요")
	}
	allowed := e.Editable
	if adding {
		allowed = core.CanAddPhoto(e.CreatedAt, a.Now())
	}
	if !allowed {
		return e, httpx.Error(http.StatusForbidden, "사진은 글을 쓴 날에만 더하거나 뺄 수 있어요")
	}
	return e, nil
}

func (a *Service) photoCount(ctx context.Context, q core.Queryer, entryID string) (int, error) {
	var n int
	err := q.QueryRow(ctx, `select count(*) from entry_photos where entry_id = $1`, entryID).Scan(&n)
	return n, err
}

// POST /api/entries/{id}/photos — 본문은 사진 원본 바이트 그대로다(최대 20MB). 서버가 줄여서 저장하고 바뀐 글을 돌려준다.
func (a *Service) HandleAddPhoto(w http.ResponseWriter, r *http.Request) error {
	ctx := r.Context()
	u := core.CurrentUser(r)
	entryID := r.PathValue("id")
	// 20MB를 다 받고 변환까지 한 뒤에 막으면 아까워서, 자리가 있는지 먼저 본다.
	if _, err := a.myEditableEntry(ctx, a.DB, entryID, u, false, true); err != nil {
		return err
	}
	limit := photosPerEntry(u)
	if n, err := a.photoCount(ctx, a.DB, entryID); err != nil {
		return err
	} else if n >= limit {
		return httpx.Error(http.StatusConflict, tooManyPhotosError(limit).Error())
	}

	processed, err := a.Media.ReceivePhoto(w, r, photoGrade(u))
	if err != nil {
		return err
	}

	tx, err := a.DB.Begin(ctx)
	if err != nil {
		return err
	}
	defer tx.Rollback(ctx)
	// 여러 장을 동시에 올려도 정한 수를 넘지 않게 글을 잠그고 다시 센다.
	e, err := a.myEditableEntry(ctx, tx, entryID, u, true, true)
	if err != nil {
		return err
	}
	if n, err := a.photoCount(ctx, tx, entryID); err != nil {
		return err
	} else if n >= limit {
		return httpx.Error(http.StatusConflict, tooManyPhotosError(limit).Error())
	}
	var id string
	if err := tx.QueryRow(ctx, `insert into entry_photos (entry_id, width, height, bytes, position)
		values ($1, $2, $3, $4, (select coalesce(max(position), 0) from entry_photos where entry_id = $1)) returning id::text`,
		entryID, processed.Width, processed.Height, processed.Size()).Scan(&id); err != nil {
		return err
	}
	if err := a.Media.WritePhotoFiles(id, processed); err != nil {
		return err
	}
	if err := tx.Commit(ctx); err != nil {
		a.Media.RemovePhotoFiles(id)
		return err
	}
	return a.respondEntry(w, r, e)
}

// DELETE /api/entries/{id}/photos/{photoId}
func (a *Service) HandleDeletePhoto(w http.ResponseWriter, r *http.Request) error {
	ctx := r.Context()
	u := core.CurrentUser(r)
	e, err := a.myEditableEntry(ctx, a.DB, r.PathValue("id"), u, false, false)
	if err != nil {
		return err
	}
	var id string
	err = a.DB.QueryRow(ctx, `delete from entry_photos where id::text = $1 and entry_id = $2 returning id::text`, r.PathValue("photoId"), e.ID).Scan(&id)
	if err != nil {
		return httpx.NotFound(err, "사진을 찾지 못했어요")
	}
	a.Media.RemovePhotoFiles(id)
	return a.respondEntry(w, r, e)
}

func (a *Service) respondEntry(w http.ResponseWriter, r *http.Request, e entry) error {
	if err := a.loadComments(r.Context(), &e); err != nil {
		return err
	}
	if err := a.loadPhotos(r.Context(), &e); err != nil {
		return err
	}
	if err := a.loadLikes(r.Context(), &e, core.CurrentUser(r).ID); err != nil {
		return err
	}
	return httpx.WriteJSON(w, http.StatusOK, e)
}
