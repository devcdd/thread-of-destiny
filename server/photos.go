package main

import (
	"context"
	"errors"
	"fmt"
	"io"
	"net/http"
	"os"
	"path/filepath"
	"regexp"

	"github.com/jackc/pgx/v5"
)

const photosPerEntry = 2

type photo struct {
	ID       string `json:"id"`
	URL      string `json:"url"`
	ThumbURL string `json:"thumbUrl"`
	Width    int    `json:"width"`
	Height   int    `json:"height"`
}

func photoURLs(id string) (full, thumb string) {
	return "/api/photos/" + id + ".jpg", "/api/photos/" + id + "_thumb.jpg"
}

func (a *app) loadPhotos(ctx context.Context, e *entry) error {
	rows, err := a.db.Query(ctx, `select id::text, width, height from entry_photos where entry_id = $1 order by created_at`, e.ID)
	if err != nil {
		return err
	}
	list, err := pgx.CollectRows(rows, func(row pgx.CollectableRow) (photo, error) {
		var p photo
		err := row.Scan(&p.ID, &p.Width, &p.Height)
		p.URL, p.ThumbURL = photoURLs(p.ID)
		return p, err
	})
	if err != nil {
		return err
	}
	e.Photos = list
	return nil
}

// myEditableEntry는 내 글이고 아직 고칠 수 있는 날(쓴 날)인지 확인한다. 사진도 글과 같은 기간에만 더하고 뺀다.
func (a *app) myEditableEntry(ctx context.Context, q interface {
	QueryRow(context.Context, string, ...any) pgx.Row
}, entryID string, u user, lock bool) (entry, int, error) {
	query := `select ` + entryCols + ` from entries where id::text = $1 and user_id = $2`
	if lock {
		query += ` for update`
	}
	e, err := a.scanEntry(q.QueryRow(ctx, query, entryID, u.ID), u.ID)
	if errors.Is(err, pgx.ErrNoRows) {
		return e, http.StatusNotFound, errors.New("내 글을 찾지 못했습니다")
	}
	if err != nil {
		return e, http.StatusInternalServerError, err
	}
	if !e.Editable {
		return e, http.StatusForbidden, errors.New("사진은 글을 쓴 날에만 더하거나 뺄 수 있습니다")
	}
	return e, 0, nil
}

func (a *app) photoCount(ctx context.Context, q interface {
	QueryRow(context.Context, string, ...any) pgx.Row
}, entryID string) (int, error) {
	var n int
	err := q.QueryRow(ctx, `select count(*) from entry_photos where entry_id = $1`, entryID).Scan(&n)
	return n, err
}

// POST /api/entries/{id}/photos — 본문은 사진 원본 바이트 그대로다(최대 20MB). 서버가 줄여서 저장하고 바뀐 글을 돌려준다.
func (a *app) handleAddPhoto(w http.ResponseWriter, r *http.Request) {
	ctx := r.Context()
	u := currentUser(r)
	entryID := r.PathValue("id")
	// 20MB를 다 받고 변환까지 한 뒤에 막으면 아까워서, 자리가 있는지 먼저 본다.
	if _, status, err := a.myEditableEntry(ctx, a.db, entryID, u, false); err != nil {
		writeError(w, status, err.Error())
		return
	}
	if n, err := a.photoCount(ctx, a.db, entryID); err != nil {
		writeError(w, http.StatusInternalServerError, err.Error())
		return
	} else if n >= photosPerEntry {
		writeError(w, http.StatusConflict, fmt.Sprintf("사진은 하루에 %d장까지 올릴 수 있습니다", photosPerEntry))
		return
	}

	data, err := io.ReadAll(http.MaxBytesReader(w, r.Body, photoMaxBytes))
	var tooBig *http.MaxBytesError
	if errors.As(err, &tooBig) {
		writeError(w, http.StatusRequestEntityTooLarge, fmt.Sprintf("사진은 %dMB까지 올릴 수 있습니다", photoMaxBytes>>20))
		return
	}
	if err != nil {
		writeError(w, http.StatusBadRequest, err.Error())
		return
	}

	// 서버 메모리가 작아서 변환은 동시에 몇 개만 돌린다. 기다리는 동안 요청이 끊기면 그만둔다.
	select {
	case a.photoSlots <- struct{}{}:
	case <-ctx.Done():
		return
	}
	processed, err := processPhoto(data)
	<-a.photoSlots
	if err != nil {
		writeError(w, http.StatusBadRequest, err.Error())
		return
	}

	tx, err := a.db.Begin(ctx)
	if err != nil {
		writeError(w, http.StatusInternalServerError, err.Error())
		return
	}
	defer tx.Rollback(ctx)
	// 두 장을 동시에 올려도 세 장이 되지 않게 글을 잠그고 다시 센다.
	e, status, err := a.myEditableEntry(ctx, tx, entryID, u, true)
	if err != nil {
		writeError(w, status, err.Error())
		return
	}
	if n, err := a.photoCount(ctx, tx, entryID); err != nil {
		writeError(w, http.StatusInternalServerError, err.Error())
		return
	} else if n >= photosPerEntry {
		writeError(w, http.StatusConflict, fmt.Sprintf("사진은 하루에 %d장까지 올릴 수 있습니다", photosPerEntry))
		return
	}
	var id string
	if err := tx.QueryRow(ctx, `insert into entry_photos (entry_id, width, height, bytes) values ($1, $2, $3, $4) returning id::text`,
		entryID, processed.width, processed.height, len(processed.full)+len(processed.thumb)).Scan(&id); err != nil {
		writeError(w, http.StatusInternalServerError, err.Error())
		return
	}
	if err := a.writePhotoFiles(id, processed); err != nil {
		writeError(w, http.StatusInternalServerError, err.Error())
		return
	}
	if err := tx.Commit(ctx); err != nil {
		a.removePhotoFiles(id)
		writeError(w, http.StatusInternalServerError, err.Error())
		return
	}
	a.respondEntry(w, r, e)
}

// DELETE /api/entries/{id}/photos/{photoId}
func (a *app) handleDeletePhoto(w http.ResponseWriter, r *http.Request) {
	ctx := r.Context()
	u := currentUser(r)
	e, status, err := a.myEditableEntry(ctx, a.db, r.PathValue("id"), u, false)
	if err != nil {
		writeError(w, status, err.Error())
		return
	}
	var id string
	err = a.db.QueryRow(ctx, `delete from entry_photos where id::text = $1 and entry_id = $2 returning id::text`, r.PathValue("photoId"), e.ID).Scan(&id)
	if errors.Is(err, pgx.ErrNoRows) {
		writeError(w, http.StatusNotFound, "사진을 찾지 못했습니다")
		return
	}
	if err != nil {
		writeError(w, http.StatusInternalServerError, err.Error())
		return
	}
	a.removePhotoFiles(id)
	a.respondEntry(w, r, e)
}

func (a *app) respondEntry(w http.ResponseWriter, r *http.Request, e entry) {
	if err := a.loadComments(r.Context(), &e); err != nil {
		writeError(w, http.StatusInternalServerError, err.Error())
		return
	}
	if err := a.loadPhotos(r.Context(), &e); err != nil {
		writeError(w, http.StatusInternalServerError, err.Error())
		return
	}
	if err := a.loadLikes(r.Context(), &e, currentUser(r).ID); err != nil {
		writeError(w, http.StatusInternalServerError, err.Error())
		return
	}
	writeJSON(w, http.StatusOK, e)
}

func (a *app) photoPath(name string) string { return filepath.Join(a.cfg.PhotoDir, name) }

func (a *app) writePhotoFiles(id string, p processedPhoto) error {
	for name, data := range map[string][]byte{id + ".jpg": p.full, id + "_thumb.jpg": p.thumb} {
		path := a.photoPath(name)
		temp := path + ".tmp"
		if err := os.WriteFile(temp, data, 0o644); err != nil {
			a.removePhotoFiles(id)
			return err
		}
		if err := os.Rename(temp, path); err != nil {
			a.removePhotoFiles(id)
			return err
		}
	}
	return nil
}

func (a *app) removePhotoFiles(id string) {
	for _, name := range []string{id + ".jpg", id + "_thumb.jpg", id + ".jpg.tmp", id + "_thumb.jpg.tmp"} {
		_ = os.Remove(a.photoPath(name))
	}
}

var photoFileName = regexp.MustCompile(`^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}(_thumb)?\.jpg$`)

// GET /api/photos/{file} — <img>로 부르는 주소라 토큰 없이 연다. 주소에 uuid가 들어가서 짐작하기 어렵다.
// 파일은 한 번 만들면 바뀌지 않아서 오래 캐시한다.
func (a *app) handleGetPhoto(w http.ResponseWriter, r *http.Request) {
	name := r.PathValue("file")
	if !photoFileName.MatchString(name) {
		http.NotFound(w, r)
		return
	}
	w.Header().Set("Cache-Control", "public, max-age=31536000, immutable")
	w.Header().Set("X-Content-Type-Options", "nosniff")
	http.ServeFile(w, r, a.photoPath(name))
}
