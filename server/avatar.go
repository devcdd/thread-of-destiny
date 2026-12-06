package main

// 프로필 이미지는 서버가 한 변 avatarSide 이하의 정사각형으로 줄여서 DB에 둔다. 처음에는 hiphouse처럼 브라우저가 줄였지만,
// 아이폰 앱 웹뷰가 고해상도 사진을 통째로 디코딩하다 메모리가 모자라 업로드가 끊겨서 일상 기록 사진처럼 원본을 받는다.
// 이미 작게 줄인 이미지도 다시 인코딩한다. 원본 그대로 두면 EXIF의 촬영 위치가 남아서 누구나 여는 주소로 새어 나간다.
// 클라이언트는 avatarUrl만 알면 되므로 나중에 S3로 옮겨도 handleGetAvatar를 리다이렉트로 바꾸면 된다.

import (
	"bytes"
	"context"
	"errors"
	"image"
	"image/jpeg"
	"image/png"
	"log"
	"net/http"
	"strconv"

	"github.com/jackc/pgx/v5"
	_ "golang.org/x/image/webp"
)

const (
	// 프로필을 누르면 화면 가득 크게 보여 줘서, 작은 아이콘 크기에 맞추면 흐리다.
	avatarSide    = 1000
	avatarQuality = 85
)

// prepareAvatar는 원본을 processAvatar로 줄여 저장할 바이트와 Content-Type을 정한다.
func (a *app) prepareAvatar(r *http.Request, data []byte) ([]byte, string, error) {
	// 서버 메모리가 작아서 일상 기록 사진과 같은 자리를 나눠 쓴다.
	release, ok := acquire(r.Context(), a.photoSlots)
	if !ok {
		return nil, "", r.Context().Err()
	}
	defer release()
	return processAvatar(data)
}

// processAvatar는 원본의 가운데 정사각형을 잘라 한 변 avatarSide 이하로 만든다. 다시 인코딩하므로 EXIF는 남지 않는다.
// 투명한 부분이 있으면 JPEG로 바꿀 때 검게 칠해져서 PNG로 두고, 나머지는 JPEG로 둔다.
// 회전은 줄인 뒤에 한다. 가운데 정사각형은 돌려도 같은 영역이라 큰 원본 전체를 돌리지 않아도 된다.
func processAvatar(data []byte) ([]byte, string, error) {
	cfg, format, err := image.DecodeConfig(bytes.NewReader(data))
	if err != nil {
		return nil, "", errors.New("사진 파일을 읽지 못했습니다. JPEG, PNG, WebP 사진만 올릴 수 있습니다")
	}
	switch format {
	case "jpeg", "png", "webp":
	default:
		return nil, "", errors.New("JPEG, PNG, WebP 사진만 올릴 수 있습니다")
	}
	if err := checkDecodeSize(data, cfg, format); err != nil {
		return nil, "", err
	}
	src, _, err := image.Decode(bytes.NewReader(data))
	if err != nil {
		return nil, "", errors.New("사진 파일을 읽지 못했습니다")
	}
	b := src.Bounds()
	side := min(b.Dx(), b.Dy())
	x0, y0 := b.Min.X+(b.Dx()-side)/2, b.Min.Y+(b.Dy()-side)/2
	crop := image.Rect(x0, y0, x0+side, y0+side)
	square := image.NewRGBA(image.Rect(0, 0, min(side, avatarSide), min(side, avatarSide)))
	scaleInto(square, src, crop)
	orientation := 1
	if format == "jpeg" {
		orientation = jpegOrientation(data)
	}
	out := orient(square, orientation)
	var buf bytes.Buffer
	if !out.Opaque() {
		if err := png.Encode(&buf, out); err != nil {
			return nil, "", err
		}
		return buf.Bytes(), "image/png", nil
	}
	if err := jpeg.Encode(&buf, out, &jpeg.Options{Quality: avatarQuality}); err != nil {
		return nil, "", err
	}
	return buf.Bytes(), "image/jpeg", nil
}

// reencodeStoredAvatars는 예전에 원본 그대로 저장한 작은 프로필 이미지를 한 번만 다시 인코딩해서 EXIF를 지운다.
func (a *app) reencodeStoredAvatars(ctx context.Context) error {
	tx, err := a.db.Begin(ctx)
	if err != nil {
		return err
	}
	defer tx.Rollback(ctx)
	tag, err := tx.Exec(ctx, `insert into data_migrations (name) values ('reencode-avatars') on conflict do nothing`)
	if err != nil || tag.RowsAffected() == 0 {
		return err
	}
	rows, err := tx.Query(ctx, `select user_id::text, data from user_avatars`)
	if err != nil {
		return err
	}
	type stored struct {
		userID string
		data   []byte
	}
	list, err := pgx.CollectRows(rows, func(row pgx.CollectableRow) (stored, error) {
		var s stored
		return s, row.Scan(&s.userID, &s.data)
	})
	if err != nil {
		return err
	}
	for _, s := range list {
		out, contentType, err := processAvatar(s.data)
		if err != nil {
			// 읽지 못하는 이미지는 화면에서도 깨져 보이니 지운다. 사용자는 다시 올리면 된다.
			log.Printf("reencode avatar %s: %v", s.userID, err)
			if _, err := tx.Exec(ctx, `delete from user_avatars where user_id = $1`, s.userID); err != nil {
				return err
			}
			if _, err := tx.Exec(ctx, `update users set avatar_updated_at = null where id = $1`, s.userID); err != nil {
				return err
			}
			continue
		}
		if _, err := tx.Exec(ctx, `update user_avatars set data = $2, content_type = $3 where user_id = $1`, s.userID, out, contentType); err != nil {
			return err
		}
		// 주소의 v가 바뀌어야 immutable로 캐시한 예전 이미지를 다시 받지 않는다.
		if _, err := tx.Exec(ctx, `update users set avatar_updated_at = now() where id = $1`, s.userID); err != nil {
			return err
		}
	}
	return tx.Commit(ctx)
}

// PUT /api/me/avatar — 본문은 이미지 바이트 그대로다(최대 20MB). 성공하면 바뀐 사용자를 돌려준다.
func (a *app) handlePutAvatar(w http.ResponseWriter, r *http.Request) {
	releaseUpload, ok := acquire(r.Context(), a.uploadSlots)
	if !ok {
		return
	}
	defer releaseUpload()
	data, ok := readUpload(w, r)
	if !ok {
		return
	}
	data, contentType, err := a.prepareAvatar(r, data)
	if r.Context().Err() != nil {
		return
	}
	if err != nil {
		writeError(w, http.StatusBadRequest, err.Error())
		return
	}
	ctx := r.Context()
	tx, err := a.db.Begin(ctx)
	if err != nil {
		a.internalError(w, r, err)
		return
	}
	defer tx.Rollback(ctx)
	id := currentUser(r).ID
	if _, err := tx.Exec(ctx, `
		insert into user_avatars (user_id, data, content_type) values ($1, $2, $3)
		on conflict (user_id) do update set data = excluded.data, content_type = excluded.content_type`,
		id, data, contentType); err != nil {
		a.internalError(w, r, err)
		return
	}
	u, err := scanUser(tx.QueryRow(ctx, `update users set avatar_updated_at = now() where id = $1 returning `+userCols, id))
	if err != nil {
		a.internalError(w, r, err)
		return
	}
	if err := tx.Commit(ctx); err != nil {
		a.internalError(w, r, err)
		return
	}
	writeJSON(w, http.StatusOK, u)
}

// DELETE /api/me/avatar — 이미지를 지우고 바뀐 사용자를 돌려준다. 이미지가 없어도 200이다.
func (a *app) handleDeleteAvatar(w http.ResponseWriter, r *http.Request) {
	ctx := r.Context()
	tx, err := a.db.Begin(ctx)
	if err != nil {
		a.internalError(w, r, err)
		return
	}
	defer tx.Rollback(ctx)
	id := currentUser(r).ID
	if _, err := tx.Exec(ctx, `delete from user_avatars where user_id = $1`, id); err != nil {
		a.internalError(w, r, err)
		return
	}
	u, err := scanUser(tx.QueryRow(ctx, `update users set avatar_updated_at = null where id = $1 returning `+userCols, id))
	if err != nil {
		a.internalError(w, r, err)
		return
	}
	if err := tx.Commit(ctx); err != nil {
		a.internalError(w, r, err)
		return
	}
	writeJSON(w, http.StatusOK, u)
}

// GET /api/users/{id}/avatar — <img>로 부르는 주소라 토큰 없이 연다. 주소에 uuid가 들어가서 짐작하기 어렵다.
func (a *app) handleGetAvatar(w http.ResponseWriter, r *http.Request) {
	var (
		data        []byte
		contentType string
	)
	err := a.db.QueryRow(r.Context(), `select data, content_type from user_avatars where user_id::text = $1`, r.PathValue("id")).
		Scan(&data, &contentType)
	if errors.Is(err, pgx.ErrNoRows) {
		writeError(w, http.StatusNotFound, "프로필 이미지가 없습니다")
		return
	}
	if err != nil {
		a.internalError(w, r, err)
		return
	}
	h := w.Header()
	h.Set("Content-Type", contentType)
	h.Set("Content-Length", strconv.Itoa(len(data)))
	h.Set("X-Content-Type-Options", "nosniff")
	// v가 없는 주소는 이미지가 바뀌어도 그대로라 오래 캐시하면 옛 사진이 남는다.
	if r.URL.Query().Has("v") {
		h.Set("Cache-Control", "private, max-age=31536000, immutable")
	} else {
		h.Set("Cache-Control", "private, max-age=300")
	}
	_, _ = w.Write(data)
}
