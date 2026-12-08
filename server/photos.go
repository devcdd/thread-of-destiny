package main

import (
	"bytes"
	"context"
	"errors"
	"fmt"
	"log"
	"net/http"
	"os"
	"path/filepath"
	"regexp"
	"sync"
	"time"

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
// adding이면 글을 남긴 직후 자정이 지나도 사진을 올릴 수 있게 canAddPhoto로 본다.
func (a *app) myEditableEntry(ctx context.Context, q interface {
	QueryRow(context.Context, string, ...any) pgx.Row
}, entryID string, u user, lock, adding bool) (entry, int, error) {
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
	allowed := e.Editable
	if adding {
		allowed = canAddPhoto(e.CreatedAt, a.now())
	}
	if !allowed {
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
	if _, status, err := a.myEditableEntry(ctx, a.db, entryID, u, false, true); err != nil {
		a.statusError(w, r, status, err)
		return
	}
	if n, err := a.photoCount(ctx, a.db, entryID); err != nil {
		a.internalError(w, r, err)
		return
	} else if n >= photosPerEntry {
		writeError(w, http.StatusConflict, fmt.Sprintf("사진은 하루에 %d장까지 올릴 수 있습니다", photosPerEntry))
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
	// 두 장을 동시에 올려도 세 장이 되지 않게 글을 잠그고 다시 센다.
	e, status, err := a.myEditableEntry(ctx, tx, entryID, u, true, true)
	if err != nil {
		a.statusError(w, r, status, err)
		return
	}
	if n, err := a.photoCount(ctx, tx, entryID); err != nil {
		a.internalError(w, r, err)
		return
	} else if n >= photosPerEntry {
		writeError(w, http.StatusConflict, fmt.Sprintf("사진은 하루에 %d장까지 올릴 수 있습니다", photosPerEntry))
		return
	}
	var id string
	if err := tx.QueryRow(ctx, `insert into entry_photos (entry_id, width, height, bytes) values ($1, $2, $3, $4) returning id::text`,
		entryID, processed.width, processed.height, len(processed.full)+len(processed.thumb)).Scan(&id); err != nil {
		a.internalError(w, r, err)
		return
	}
	if err := a.writePhotoFiles(id, processed); err != nil {
		a.internalError(w, r, err)
		return
	}
	if err := tx.Commit(ctx); err != nil {
		a.removePhotoFiles(id)
		a.internalError(w, r, err)
		return
	}
	a.respondEntry(w, r, e)
}

// DELETE /api/entries/{id}/photos/{photoId}
func (a *app) handleDeletePhoto(w http.ResponseWriter, r *http.Request) {
	ctx := r.Context()
	u := currentUser(r)
	e, status, err := a.myEditableEntry(ctx, a.db, r.PathValue("id"), u, false, false)
	if err != nil {
		a.statusError(w, r, status, err)
		return
	}
	var id string
	err = a.db.QueryRow(ctx, `delete from entry_photos where id::text = $1 and entry_id = $2 returning id::text`, r.PathValue("photoId"), e.ID).Scan(&id)
	if errors.Is(err, pgx.ErrNoRows) {
		writeError(w, http.StatusNotFound, "사진을 찾지 못했습니다")
		return
	}
	if err != nil {
		a.internalError(w, r, err)
		return
	}
	a.removePhotoFiles(id)
	a.respondEntry(w, r, e)
}

// receivePhoto는 본문으로 온 사진 원본을 받아 긴 변 fullSide와 썸네일 두 크기로 줄인다. 실패하면 답을 쓰고 false를 돌려준다.
func (a *app) receivePhoto(w http.ResponseWriter, r *http.Request, fullSide int) (processedPhoto, bool) {
	ctx := r.Context()
	releaseUpload, ok := acquire(ctx, a.uploadSlots)
	if !ok {
		return processedPhoto{}, false
	}
	defer releaseUpload()
	data, ok := readUpload(w, r)
	if !ok {
		return processedPhoto{}, false
	}
	releasePhoto, ok := acquire(ctx, a.photoSlots)
	if !ok {
		return processedPhoto{}, false
	}
	// 디코더가 패닉을 내도 자리가 새지 않게 defer로 돌려준다.
	processed, err := func() (processedPhoto, error) {
		defer releasePhoto()
		return processPhoto(data, fullSide)
	}()
	if err != nil {
		writeError(w, http.StatusBadRequest, err.Error())
		return processedPhoto{}, false
	}
	return processed, true
}

// acquire는 slots에서 자리 하나를 기다려 잡는다. 기다리는 동안 요청이 끊기면 false다. slots가 nil이면 바로 지나간다.
func acquire(ctx context.Context, slots chan struct{}) (release func(), ok bool) {
	if slots == nil {
		return func() {}, true
	}
	select {
	case slots <- struct{}{}:
	case <-ctx.Done():
		return nil, false
	}
	var once sync.Once
	return func() { once.Do(func() { <-slots }) }, true
}

// readUpload는 사진 원본 본문을 읽는다. Content-Length만큼 미리 잡아서 io.ReadAll처럼 버퍼를 두 배씩 늘리지 않는다.
// 실패하면 답을 쓰고 false를 돌려준다.
func readUpload(w http.ResponseWriter, r *http.Request) ([]byte, bool) {
	var buf bytes.Buffer
	if n := r.ContentLength; n > 0 && n <= photoMaxBytes {
		buf.Grow(int(n) + bytes.MinRead)
	}
	_, err := buf.ReadFrom(http.MaxBytesReader(w, r.Body, photoMaxBytes))
	var tooBig *http.MaxBytesError
	if errors.As(err, &tooBig) {
		writeError(w, http.StatusRequestEntityTooLarge, fmt.Sprintf("사진은 %dMB까지 올릴 수 있습니다", photoMaxBytes>>20))
		return nil, false
	}
	if err != nil {
		writeError(w, http.StatusBadRequest, "사진을 받지 못했습니다. 다시 올려 주세요")
		return nil, false
	}
	return buf.Bytes(), true
}

func (a *app) respondEntry(w http.ResponseWriter, r *http.Request, e entry) {
	if err := a.loadComments(r.Context(), &e); err != nil {
		a.internalError(w, r, err)
		return
	}
	if err := a.loadPhotos(r.Context(), &e); err != nil {
		a.internalError(w, r, err)
		return
	}
	if err := a.loadLikes(r.Context(), &e, currentUser(r).ID); err != nil {
		a.internalError(w, r, err)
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

// 서버가 만드는 사진 파일 이름. 쓰다 만 .tmp까지 포함한다. 첫 묶음이 사진 id다.
var photoFileOnDisk = regexp.MustCompile(`^([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})(_thumb)?\.jpg(\.tmp)?$`)

// 이보다 새 파일은 지우지 않는다. 업로드는 파일을 먼저 쓰고 DB에 커밋해서, 막 쓴 파일은 아직 DB에 없을 수 있다.
const orphanPhotoMinAge = time.Hour

// 사진이나 음성 댓글 행을 지운 뒤 파일 삭제가 실패하거나 그 사이 서버가 꺼지면 파일만 남는다. runPhotoSweep은 하루에 한 번 이런 파일을 지운다.
func (a *app) runPhotoSweep(ctx context.Context) {
	ticker := time.NewTicker(24 * time.Hour)
	defer ticker.Stop()
	for {
		a.expireDraftPhotos(ctx)
		removed, err := sweepPhotoDir(a.cfg.PhotoDir, a.now(), func(ids []string) (map[string]bool, error) {
			rows, err := a.db.Query(ctx, `select id::text from entry_photos where id = any($1::uuid[])
				union all select id::text from draft_photos where id = any($1::uuid[])
				union all select photo_id::text from food_items where photo_id = any($1::uuid[])`, ids)
			if err != nil {
				return nil, err
			}
			found, err := pgx.CollectRows(rows, pgx.RowTo[string])
			known := make(map[string]bool, len(found))
			for _, id := range found {
				known[id] = true
			}
			return known, err
		})
		if err != nil {
			log.Printf("photo sweep: %v", err)
		} else if removed > 0 {
			log.Printf("photo sweep: DB에 없는 사진 파일 %d개를 지웠습니다", removed)
		}
		if removed, err := a.sweepVoices(ctx); err != nil {
			log.Printf("voice sweep: %v", err)
		} else if removed > 0 {
			log.Printf("voice sweep: DB에 없는 녹음 파일 %d개를 지웠습니다", removed)
		}
		select {
		case <-ctx.Done():
			return
		case <-ticker.C:
		}
	}
}

func sweepPhotoDir(dir string, now time.Time, known func(ids []string) (map[string]bool, error)) (int, error) {
	return sweepDir(dir, photoFileOnDisk, now, known)
}

// sweepDir는 dir에서 pattern 꼴이고 orphanPhotoMinAge보다 오래됐는데 known이 모르는 id의 파일을 지운다. pattern의 첫 묶음이 id다.
func sweepDir(dir string, pattern *regexp.Regexp, now time.Time, known func(ids []string) (map[string]bool, error)) (int, error) {
	entries, err := os.ReadDir(dir)
	if err != nil {
		return 0, err
	}
	type candidate struct{ id, name string }
	var (
		candidates []candidate
		ids        []string
		seen       = map[string]bool{}
	)
	for _, e := range entries {
		m := pattern.FindStringSubmatch(e.Name())
		if m == nil || !e.Type().IsRegular() {
			continue
		}
		info, err := e.Info()
		if err != nil || now.Sub(info.ModTime()) < orphanPhotoMinAge {
			continue
		}
		candidates = append(candidates, candidate{id: m[1], name: e.Name()})
		if !seen[m[1]] {
			seen[m[1]] = true
			ids = append(ids, m[1])
		}
	}
	if len(ids) == 0 {
		return 0, nil
	}
	exists, err := known(ids)
	if err != nil {
		return 0, err
	}
	removed := 0
	for _, c := range candidates {
		if exists[c.id] {
			continue
		}
		if err := os.Remove(filepath.Join(dir, c.name)); err == nil {
			removed++
		}
	}
	return removed, nil
}

// GET /api/photos/{file} — <img>로 부르는 주소라 토큰 없이 연다. 주소에 uuid가 들어가서 짐작하기 어렵다.
// 파일은 한 번 만들면 바뀌지 않아서 오래 캐시하되, 중간 프록시나 CDN이 남에게 내주지 않게 브라우저에만 둔다.
func (a *app) handleGetPhoto(w http.ResponseWriter, r *http.Request) {
	name := r.PathValue("file")
	if !photoFileName.MatchString(name) {
		http.NotFound(w, r)
		return
	}
	w.Header().Set("Cache-Control", "private, max-age=31536000, immutable")
	w.Header().Set("X-Content-Type-Options", "nosniff")
	http.ServeFile(w, r, a.photoPath(name))
}
