package main

// 프로필 이미지는 서버가 256×256 JPEG로 줄여서 DB에 둔다. 처음에는 hiphouse처럼 브라우저가 줄였지만,
// 아이폰 앱 웹뷰가 고해상도 사진을 통째로 디코딩하다 메모리가 모자라 업로드가 끊겨서 일상 기록 사진처럼 원본을 받는다.
// 이미 작게 줄인 이미지(예전 웹, 맥에서 고른 HEIC)는 다시 디코딩하지 않고 그대로 둔다.
// 클라이언트는 avatarUrl만 알면 되므로 나중에 S3로 옮겨도 handleGetAvatar를 리다이렉트로 바꾸면 된다.

import (
	"bytes"
	"errors"
	"fmt"
	"image"
	"image/jpeg"
	_ "image/png"
	"io"
	"net/http"
	"strconv"

	"github.com/jackc/pgx/v5"
	"golang.org/x/image/draw"
	_ "golang.org/x/image/webp"
)

const (
	// 이만큼 작은 이미지는 이미 줄인 것으로 보고 그대로 저장한다. 256×256 WebP나 JPEG는 20~30KB다.
	avatarMaxBytes = 256 << 10
	avatarMaxSide  = 1024
	avatarSide     = 256
	avatarQuality  = 85
)

// prepareAvatar는 저장할 바이트와 Content-Type을 정한다. 작은 이미지는 그대로 두고, 큰 원본은 processAvatar로 줄인다.
func (a *app) prepareAvatar(r *http.Request, data []byte) ([]byte, string, error) {
	if len(data) <= avatarMaxBytes {
		if contentType, err := validateAvatar(data); err == nil {
			return data, contentType, nil
		}
	}
	// 서버 메모리가 작아서 일상 기록 사진과 같은 자리를 나눠 쓴다.
	select {
	case a.photoSlots <- struct{}{}:
	case <-r.Context().Done():
		return nil, "", r.Context().Err()
	}
	defer func() { <-a.photoSlots }()
	out, err := processAvatar(data)
	return out, "image/jpeg", err
}

// processAvatar는 원본의 가운데 정사각형을 잘라 256×256 JPEG로 만든다.
// 회전은 줄인 뒤에 한다. 가운데 정사각형은 돌려도 같은 영역이라 큰 원본 전체를 돌리지 않아도 된다.
func processAvatar(data []byte) ([]byte, error) {
	cfg, format, err := image.DecodeConfig(bytes.NewReader(data))
	if err != nil {
		return nil, errors.New("사진 파일을 읽지 못했습니다. JPEG, PNG, WebP 사진만 올릴 수 있습니다")
	}
	switch format {
	case "jpeg", "png", "webp":
	default:
		return nil, errors.New("JPEG, PNG, WebP 사진만 올릴 수 있습니다")
	}
	if cfg.Width <= 0 || cfg.Height <= 0 || cfg.Width*cfg.Height > photoMaxPixels {
		return nil, fmt.Errorf("사진이 너무 큽니다. %d만 화소까지 올릴 수 있습니다", photoMaxPixels/10_000)
	}
	src, _, err := image.Decode(bytes.NewReader(data))
	if err != nil {
		return nil, errors.New("사진 파일을 읽지 못했습니다")
	}
	b := src.Bounds()
	side := min(b.Dx(), b.Dy())
	x0, y0 := b.Min.X+(b.Dx()-side)/2, b.Min.Y+(b.Dy()-side)/2
	crop := image.Rect(x0, y0, x0+side, y0+side)
	square := image.NewRGBA(image.Rect(0, 0, min(side, avatarSide), min(side, avatarSide)))
	draw.CatmullRom.Scale(square, square.Bounds(), src, crop, draw.Src, nil)
	orientation := 1
	if format == "jpeg" {
		orientation = jpegOrientation(data)
	}
	var buf bytes.Buffer
	if err := jpeg.Encode(&buf, orient(square, orientation), &jpeg.Options{Quality: avatarQuality}); err != nil {
		return nil, err
	}
	return buf.Bytes(), nil
}

// validateAvatar는 실제 이미지인지와 형식, 크기만 본다. 픽셀 전체를 디코딩하지 않는다.
// 돌려주는 값은 저장할 Content-Type이다.
func validateAvatar(data []byte) (string, error) {
	cfg, format, err := image.DecodeConfig(bytes.NewReader(data))
	if err != nil {
		return "", errors.New("이미지 파일이 아닙니다")
	}
	switch format {
	case "webp", "jpeg", "png":
	default:
		return "", errors.New("WebP, JPEG, PNG 이미지만 올릴 수 있습니다")
	}
	if cfg.Width <= 0 || cfg.Height <= 0 || cfg.Width > avatarMaxSide || cfg.Height > avatarMaxSide {
		return "", fmt.Errorf("이미지는 가로와 세로 모두 %dpx 이하여야 합니다", avatarMaxSide)
	}
	return "image/" + format, nil
}

// PUT /api/me/avatar — 본문은 이미지 바이트 그대로다(최대 20MB). 성공하면 바뀐 사용자를 돌려준다.
func (a *app) handlePutAvatar(w http.ResponseWriter, r *http.Request) {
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
		writeError(w, http.StatusInternalServerError, err.Error())
		return
	}
	defer tx.Rollback(ctx)
	id := currentUser(r).ID
	if _, err := tx.Exec(ctx, `
		insert into user_avatars (user_id, data, content_type) values ($1, $2, $3)
		on conflict (user_id) do update set data = excluded.data, content_type = excluded.content_type`,
		id, data, contentType); err != nil {
		writeError(w, http.StatusInternalServerError, err.Error())
		return
	}
	u, err := scanUser(tx.QueryRow(ctx, `update users set avatar_updated_at = now() where id = $1 returning `+userCols, id))
	if err != nil {
		writeError(w, http.StatusInternalServerError, err.Error())
		return
	}
	if err := tx.Commit(ctx); err != nil {
		writeError(w, http.StatusInternalServerError, err.Error())
		return
	}
	writeJSON(w, http.StatusOK, u)
}

// DELETE /api/me/avatar — 이미지를 지우고 바뀐 사용자를 돌려준다. 이미지가 없어도 200이다.
func (a *app) handleDeleteAvatar(w http.ResponseWriter, r *http.Request) {
	ctx := r.Context()
	tx, err := a.db.Begin(ctx)
	if err != nil {
		writeError(w, http.StatusInternalServerError, err.Error())
		return
	}
	defer tx.Rollback(ctx)
	id := currentUser(r).ID
	if _, err := tx.Exec(ctx, `delete from user_avatars where user_id = $1`, id); err != nil {
		writeError(w, http.StatusInternalServerError, err.Error())
		return
	}
	u, err := scanUser(tx.QueryRow(ctx, `update users set avatar_updated_at = null where id = $1 returning `+userCols, id))
	if err != nil {
		writeError(w, http.StatusInternalServerError, err.Error())
		return
	}
	if err := tx.Commit(ctx); err != nil {
		writeError(w, http.StatusInternalServerError, err.Error())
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
		writeError(w, http.StatusInternalServerError, err.Error())
		return
	}
	h := w.Header()
	h.Set("Content-Type", contentType)
	h.Set("Content-Length", strconv.Itoa(len(data)))
	h.Set("X-Content-Type-Options", "nosniff")
	// v가 없는 주소는 이미지가 바뀌어도 그대로라 오래 캐시하면 옛 사진이 남는다.
	if r.URL.Query().Has("v") {
		h.Set("Cache-Control", "public, max-age=31536000, immutable")
	} else {
		h.Set("Cache-Control", "public, max-age=300")
	}
	_, _ = w.Write(data)
}
