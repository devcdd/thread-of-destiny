package food

import (
	"context"
	"fmt"
	"net/http"

	"github.com/jackc/pgx/v5"

	"thread-of-destiny/server/internal/core"
	"thread-of-destiny/server/internal/httpx"
	"thread-of-destiny/server/internal/imaging"
)

// 음식 하나에 넣을 수 있는 사진 수. 웹의 features/foods/photos.ts의 FOOD_PHOTOS_MAX와 같다.
const foodPhotosMax = 10

const foodPhotoNotFound = "사진을 찾지 못했어요"

// checkPhotoUpload는 20MB를 다 받고 변환까지 한 뒤에 막으면 아까워서, 사진을 넣을 수 있는 음식인지 먼저 본다.
func (a *Service) checkPhotoUpload(ctx context.Context, id string, u core.User) error {
	var eaten bool
	if err := a.DB.QueryRow(ctx, `select eaten_on is not null from food_items where id::text = $1 and couple_id = $2`, id, u.CoupleID).Scan(&eaten); err != nil {
		return httpx.NotFound(err, foodNotFound)
	}
	// 사진은 같이 먹은 기록이라 아직 안 먹은 음식에는 넣지 않는다.
	if !eaten {
		return httpx.Error(http.StatusBadRequest, "먹은 음식에만 사진을 넣을 수 있어요")
	}
	return nil
}

// changePhotos는 음식을 잡아 둔 채 change로 사진을 고치고, 대표 사진을 첫 사진에 맞춘 뒤 답을 쓴다.
// added는 change가 파일까지 쓴 사진이라 커밋하지 못하면 지우고, removed는 커밋한 뒤에 파일을 지운다.
func (a *Service) changePhotos(w http.ResponseWriter, r *http.Request, status int, change func(ctx context.Context, tx pgx.Tx, id string) (added, removed string, err error)) error {
	ctx, id, u := r.Context(), r.PathValue("id"), core.CurrentUser(r)
	tx, err := a.DB.Begin(ctx)
	if err != nil {
		return err
	}
	defer tx.Rollback(ctx)
	_, fields, _, err := lockFood(ctx, tx, id, u)
	if err != nil {
		return err
	}
	added, removed, err := change(ctx, tx, id)
	isSaved := false
	defer func() {
		if added != "" && !isSaved {
			a.Media.RemovePhotoFiles(added)
		}
	}()
	if err != nil {
		return err
	}
	if err := syncCover(ctx, tx, id); err != nil {
		return err
	}
	item, err := touchFood(ctx, tx, id)
	if err != nil {
		return err
	}
	if err := tx.Commit(ctx); err != nil {
		return err
	}
	isSaved = true
	if removed != "" {
		a.Media.RemovePhotoFiles(removed)
	}
	a.queuePush(ctx, u, core.ItemPush{ID: item.ID, EditedFrom: fields})
	return httpx.WriteJSON(w, status, item.seenBy(core.CurrentUser(r)))
}

// syncCover는 food_items의 사진 칸을 첫 사진에 맞춘다. 사진을 한 장만 쓰는 지도와 버킷리스트는 그 칸을 읽는다.
func syncCover(ctx context.Context, tx pgx.Tx, id string) error {
	_, err := tx.Exec(ctx, `update food_items f set (photo_id, photo_width, photo_height, photo_bytes) =
			(select p.id, p.width, p.height, p.bytes from food_photos p where p.food_id = f.id order by p.position, p.id limit 1)
		where f.id::text = $1`, id)
	return err
}

// insertPhoto는 position 자리에 사진을 넣고 파일을 쓴다. 파일을 쓰다 실패해도 id를 돌려줘서 부른 쪽이 치운다.
func (a *Service) insertPhoto(ctx context.Context, tx pgx.Tx, foodID string, position int, p imaging.Photo) (string, error) {
	var id string
	if err := tx.QueryRow(ctx, `insert into food_photos (food_id, position, width, height, bytes) values ($1, $2, $3, $4, $5) returning id::text`,
		foodID, position, p.Width, p.Height, p.Size()).Scan(&id); err != nil {
		return "", err
	}
	return id, a.Media.WritePhotoFiles(id, p)
}

// POST /api/foods/{id}/photos — 본문은 사진 원본 바이트 그대로다. 맨 뒤에 한 장을 더한다.
func (a *Service) HandleAddFoodPhoto(w http.ResponseWriter, r *http.Request) error {
	if err := a.checkPhotoUpload(r.Context(), r.PathValue("id"), core.CurrentUser(r)); err != nil {
		return err
	}
	processed, err := a.Media.ReceivePhoto(w, r, imaging.GradeFood)
	if err != nil {
		return err
	}
	return a.changePhotos(w, r, http.StatusCreated, func(ctx context.Context, tx pgx.Tx, id string) (string, string, error) {
		var count, next int
		if err := tx.QueryRow(ctx, `select count(*), coalesce(max(position), -1) + 1 from food_photos where food_id::text = $1`, id).Scan(&count, &next); err != nil {
			return "", "", err
		}
		if count >= foodPhotosMax {
			return "", "", httpx.Error(http.StatusBadRequest, fmt.Sprintf("사진은 %d장까지 넣을 수 있어요", foodPhotosMax))
		}
		added, err := a.insertPhoto(ctx, tx, id, next, processed)
		return added, "", err
	})
}

// DELETE /api/foods/{id}/photos/{photoId} — 한 장을 뺀다. 대표 사진을 빼면 다음 사진이 대표가 된다.
func (a *Service) HandleRemoveFoodPhoto(w http.ResponseWriter, r *http.Request) error {
	return a.changePhotos(w, r, http.StatusOK, func(ctx context.Context, tx pgx.Tx, id string) (string, string, error) {
		var removed string
		err := tx.QueryRow(ctx, `delete from food_photos where food_id::text = $1 and id::text = $2 returning id::text`, id, r.PathValue("photoId")).Scan(&removed)
		return "", removed, httpx.NotFound(err, foodPhotoNotFound)
	})
}

// PUT /api/foods/{id}/photos/order — photoIds의 차례대로 놓는다. 그사이 상대가 더한 사진처럼 빠진 것은 원래 차례대로 뒤에 둔다.
func (a *Service) HandleOrderFoodPhotos(w http.ResponseWriter, r *http.Request) error {
	var body struct {
		PhotoIDs []string `json:"photoIds"`
	}
	if err := httpx.ReadJSON(r, &body, 4<<10); err != nil {
		return err
	}
	return a.changePhotos(w, r, http.StatusOK, func(ctx context.Context, tx pgx.Tx, id string) (string, string, error) {
		_, err := tx.Exec(ctx, `update food_photos p set position = o.position from (
				select id, row_number() over (order by array_position($2::text[], id::text) nulls last, position, id) - 1 as position
				from food_photos where food_id::text = $1
			) o where p.id = o.id`, id, body.PhotoIDs)
		return "", "", err
	})
}

// POST /api/foods/{id}/photo — 사진을 한 장만 아는 예전 화면이 부른다. 대표 사진을 바꾸고 나머지는 그대로 둔다.
func (a *Service) HandlePutFoodPhoto(w http.ResponseWriter, r *http.Request) error {
	if err := a.checkPhotoUpload(r.Context(), r.PathValue("id"), core.CurrentUser(r)); err != nil {
		return err
	}
	processed, err := a.Media.ReceivePhoto(w, r, imaging.GradeFood)
	if err != nil {
		return err
	}
	return a.changePhotos(w, r, http.StatusOK, func(ctx context.Context, tx pgx.Tx, id string) (string, string, error) {
		removed, position, err := removeCover(ctx, tx, id)
		if err != nil {
			return "", "", err
		}
		added, err := a.insertPhoto(ctx, tx, id, position, processed)
		return added, removed, err
	})
}

// DELETE /api/foods/{id}/photo — 예전 화면이 부른다. 대표 사진만 뺀다.
func (a *Service) HandleDeleteFoodPhoto(w http.ResponseWriter, r *http.Request) error {
	return a.changePhotos(w, r, http.StatusOK, func(ctx context.Context, tx pgx.Tx, id string) (string, string, error) {
		removed, _, err := removeCover(ctx, tx, id)
		return "", removed, err
	})
}

// removeCover는 첫 사진을 빼고 그 id와 있던 자리를 준다. 사진이 없으면 id가 비어 있고 자리는 0이다.
func removeCover(ctx context.Context, tx pgx.Tx, id string) (removed string, position int, err error) {
	err = tx.QueryRow(ctx, `delete from food_photos where id = (select id from food_photos where food_id::text = $1 order by position, id limit 1)
		returning id::text, position`, id).Scan(&removed, &position)
	if err == pgx.ErrNoRows {
		return "", 0, nil
	}
	return removed, position, err
}
