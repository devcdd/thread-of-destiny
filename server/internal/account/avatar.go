package account

// 프로필 이미지는 서버가 한 변 imaging.AvatarSide 이하의 정사각형으로 줄여서 DB에 둔다. 처음에는 hiphouse처럼 브라우저가 줄였지만,
// 아이폰 앱 웹뷰가 고해상도 사진을 통째로 디코딩하다 메모리가 모자라 업로드가 끊겨서 끄적끄적 사진처럼 원본을 받는다.
// 이미 작게 줄인 이미지도 다시 인코딩한다. 원본 그대로 두면 EXIF의 촬영 위치가 남아서 누구나 여는 주소로 새어 나간다.
// 클라이언트는 avatarUrl만 알면 되므로 나중에 S3로 옮겨도 HandleGetAvatar를 리다이렉트로 바꾸면 된다.

import (
	"context"
	"log"
	"net/http"
	"strconv"

	"github.com/jackc/pgx/v5"

	"thread-of-destiny/server/internal/core"
	"thread-of-destiny/server/internal/httpx"
	"thread-of-destiny/server/internal/imaging"
	"thread-of-destiny/server/internal/media"
)

// prepareAvatar는 원본을 imaging.ProcessAvatar로 줄여 저장할 바이트와 Content-Type을 정한다.
func (a *Service) prepareAvatar(r *http.Request, data []byte) ([]byte, string, error) {
	// 서버 메모리가 작아서 끄적끄적 사진과 같은 자리를 나눠 쓴다.
	release, err := media.Acquire(r.Context(), a.PhotoSlots)
	if err != nil {
		return nil, "", err
	}
	defer release()
	return imaging.ProcessAvatar(data)
}

// ReencodeStoredAvatars는 예전에 원본 그대로 저장한 작은 프로필 이미지를 한 번만 다시 인코딩해서 EXIF를 지운다.
func (a *Service) ReencodeStoredAvatars(ctx context.Context) error {
	tx, err := a.DB.Begin(ctx)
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
		out, contentType, err := imaging.ProcessAvatar(s.data)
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
func (a *Service) HandlePutAvatar(w http.ResponseWriter, r *http.Request) error {
	releaseUpload, err := media.Acquire(r.Context(), a.UploadSlots)
	if err != nil {
		return err
	}
	defer releaseUpload()
	data, err := media.ReadUpload(w, r)
	if err != nil {
		return err
	}
	data, contentType, err := a.prepareAvatar(r, data)
	if r.Context().Err() != nil {
		return nil
	}
	if err != nil {
		return httpx.BadRequest(err)
	}
	ctx := r.Context()
	tx, err := a.DB.Begin(ctx)
	if err != nil {
		return err
	}
	defer tx.Rollback(ctx)
	id := core.CurrentUser(r).ID
	if _, err := tx.Exec(ctx, `
		insert into user_avatars (user_id, data, content_type) values ($1, $2, $3)
		on conflict (user_id) do update set data = excluded.data, content_type = excluded.content_type`,
		id, data, contentType); err != nil {
		return err
	}
	u, err := core.ScanUser(tx.QueryRow(ctx, `update users set avatar_updated_at = now() where id = $1 returning `+core.UserCols, id))
	if err != nil {
		return err
	}
	if err := tx.Commit(ctx); err != nil {
		return err
	}
	return httpx.WriteJSON(w, http.StatusOK, u)
}

// DELETE /api/me/avatar — 이미지를 지우고 바뀐 사용자를 돌려준다. 이미지가 없어도 200이다.
func (a *Service) HandleDeleteAvatar(w http.ResponseWriter, r *http.Request) error {
	ctx := r.Context()
	tx, err := a.DB.Begin(ctx)
	if err != nil {
		return err
	}
	defer tx.Rollback(ctx)
	id := core.CurrentUser(r).ID
	if _, err := tx.Exec(ctx, `delete from user_avatars where user_id = $1`, id); err != nil {
		return err
	}
	u, err := core.ScanUser(tx.QueryRow(ctx, `update users set avatar_updated_at = null where id = $1 returning `+core.UserCols, id))
	if err != nil {
		return err
	}
	if err := tx.Commit(ctx); err != nil {
		return err
	}
	return httpx.WriteJSON(w, http.StatusOK, u)
}

// GET /api/users/{id}/avatar — <img>로 부르는 주소라 토큰 없이 연다. 주소에 uuid가 들어가서 짐작하기 어렵다.
func (a *Service) HandleGetAvatar(w http.ResponseWriter, r *http.Request) error {
	var (
		data        []byte
		contentType string
	)
	err := a.DB.QueryRow(r.Context(), `select data, content_type from user_avatars where user_id::text = $1`, r.PathValue("id")).
		Scan(&data, &contentType)
	if err != nil {
		return httpx.NotFound(err, "프로필 이미지가 없습니다")
	}
	h := w.Header()
	h.Set("Content-Type", contentType)
	h.Set("Content-Length", strconv.Itoa(len(data)))
	h.Set("X-Content-Type-Options", "nosniff")
	// v가 없는 주소는 이미지가 바뀌어도 그대로라 오래 캐시하면 옛 사진이 남는다.
	if r.URL.Query().Has("v") {
		h.Set("Cache-Control", media.ImmutableCache)
	} else {
		h.Set("Cache-Control", "private, max-age=300")
	}
	_, _ = w.Write(data)
	return nil
}
