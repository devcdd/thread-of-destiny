package main

// 프로필 이미지는 hiphouse의 방식을 그대로 쓴다. 리사이즈와 WebP 변환은 브라우저가 하고 서버는 검사만 한다.
// Go 표준 라이브러리에는 WebP 인코더가 없고, 큰 원본을 서버에서 디코딩하면 메모리를 많이 쓴다.
// 클라이언트는 avatarUrl만 알면 되므로 나중에 S3로 옮겨도 handleGetAvatar를 리다이렉트로 바꾸면 된다.

import (
	"bytes"
	"errors"
	"fmt"
	"image"
	_ "image/jpeg"
	_ "image/png"
	"io"
	"net/http"
	"strconv"

	"github.com/jackc/pgx/v5"
	_ "golang.org/x/image/webp"
)

const (
	// 브라우저가 256×256 WebP로 줄이면 20~30KB라서 넉넉하게 잡은 값이다.
	avatarMaxBytes = 256 << 10
	avatarMaxSide  = 1024
)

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

// PUT /api/me/avatar — 본문은 이미지 바이트 그대로다. 성공하면 바뀐 사용자를 돌려준다.
func (a *app) handlePutAvatar(w http.ResponseWriter, r *http.Request) {
	data, err := io.ReadAll(http.MaxBytesReader(w, r.Body, avatarMaxBytes))
	var tooBig *http.MaxBytesError
	if errors.As(err, &tooBig) {
		writeError(w, http.StatusRequestEntityTooLarge, fmt.Sprintf("이미지는 %dKB 이하여야 합니다", avatarMaxBytes>>10))
		return
	}
	if err != nil {
		writeError(w, http.StatusBadRequest, err.Error())
		return
	}
	contentType, err := validateAvatar(data)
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
