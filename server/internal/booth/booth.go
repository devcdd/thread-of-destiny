package booth

import (
	"encoding/json"
	"errors"
	"net/http"
	"time"

	"github.com/jackc/pgx/v5"

	"thread-of-destiny/server/internal/core"
	"thread-of-destiny/server/internal/httpx"
	"thread-of-destiny/server/internal/imaging"
	"thread-of-destiny/server/internal/media"
)

// Sheet는 보관함에 넣은 네컷 한 장이다. id가 사진 파일 이름이다.
type Sheet struct {
	ID        string    `json:"id"`
	AuthorID  string    `json:"authorId"`
	URL       string    `json:"url"`
	ThumbURL  string    `json:"thumbUrl"`
	Width     int       `json:"width"`
	Height    int       `json:"height"`
	CreatedAt time.Time `json:"createdAt"`
	// 다시 꾸미기에 쓰는 만든 방법. 웹이 정한 모양 그대로 돌려주고, 서버는 칸마다 든 사진만 읽는다.
	Recipe json.RawMessage `json:"recipe,omitempty"`
	// Recipe의 칸 순서대로 든 사진의 주소. 그사이 지운 사진도 들어 있어서 웹이 읽어 보고 뺀다.
	RecipePhotos []media.Photo `json:"recipePhotos,omitempty"`
}

const sheetCols = `id::text, author_id::text, width, height, created_at, recipe`

const sheetNotFound = "이미 지운 네컷이에요"

// SheetPrice는 네컷 한 장을 보관함에 새로 넣는 값(실타래)이다. 웹의 BOOTH_SHEET_PRICE와 맞춘다.
const SheetPrice = 1000

func scanSheet(row pgx.Row) (Sheet, error) {
	var s Sheet
	var recipe []byte
	if err := row.Scan(&s.ID, &s.AuthorID, &s.Width, &s.Height, &s.CreatedAt, &recipe); err != nil {
		return s, err
	}
	s.URL, s.ThumbURL = media.PhotoURLs(s.ID)
	if recipe != nil {
		if r, err := readRecipe(recipe); err == nil {
			s.Recipe, s.RecipePhotos = recipe, r.photos()
		}
	}
	return s, nil
}

// GET /api/booth/sheets — 두 사람이 만든 네컷을 최근 것부터 준다.
func (a *Service) HandleListSheets(w http.ResponseWriter, r *http.Request) error {
	rows, err := a.DB.Query(r.Context(), `select `+sheetCols+` from booth_sheets where couple_id = $1 order by created_at desc, id`, core.CurrentUser(r).CoupleID)
	if err != nil {
		return err
	}
	sheets, err := pgx.CollectRows(rows, func(row pgx.CollectableRow) (Sheet, error) { return scanSheet(row) })
	if err != nil {
		return err
	}
	return httpx.WriteJSON(w, http.StatusOK, sheets)
}

// POST /api/booth/sheets?replaces= — 완성한 네컷을 보관함에 넣는다. 본문은 사진 바이트 그대로고, 만든 방법은 X-Booth-Recipe 헤더로 받는다.
// 완성한 뒤 앞 단계로 돌아가 고쳐서 다시 완성하면 화면이 앞서 넣은 id를 replaces로 넘겨서, 같은 사람이 넣은 그 네컷을 새것으로 바꾼다.
// 새로 넣을 때만 실타래를 SheetPrice만큼 쓰고, 내 네컷을 바꾸는 것은 장수가 늘지 않아서 쓰지 않는다.
func (a *Service) HandleCreateSheet(w http.ResponseWriter, r *http.Request) error {
	u := core.CurrentUser(r)
	if wait, ok := a.UploadLimiter.Allow(u.ID, time.Now()); !ok {
		return httpx.TooManyRequests(wait, "네컷을 너무 자주 만들었어요. 잠시 뒤에 다시 만들어 주세요")
	}
	recipe, err := recipeHeader(r.Header.Get(recipeHeaderName))
	if err != nil {
		return err
	}
	processed, err := a.Media.ReceivePhoto(w, r, imaging.GradeBooth)
	if err != nil {
		return err
	}
	ctx := r.Context()
	tx, err := a.DB.Begin(ctx)
	if err != nil {
		return err
	}
	defer tx.Rollback(ctx)
	// 두 기기에서 동시에 넣어도 실타래를 차례로 센다.
	if err := core.LockUser(ctx, tx, u.ID); err != nil {
		return err
	}
	var replaced *string
	if old := r.URL.Query().Get("replaces"); old != "" {
		// 그사이 다른 기기에서 지웠으면 바꿀 것이 없어서 새로 넣는다.
		err := tx.QueryRow(ctx, `delete from booth_sheets where id::text = $1 and couple_id = $2 and author_id = $3 returning id::text`, old, u.CoupleID, u.ID).Scan(&replaced)
		if err != nil && !errors.Is(err, pgx.ErrNoRows) {
			return err
		}
	}
	if replaced == nil {
		if _, err := core.PointsFor(ctx, tx, u.ID, SheetPrice); err != nil {
			return err
		}
		if _, err := tx.Exec(ctx, `insert into booth_purchases (user_id, price) values ($1, $2)`, u.ID, SheetPrice); err != nil {
			return err
		}
	}
	sheet, err := scanSheet(tx.QueryRow(ctx, `insert into booth_sheets (couple_id, author_id, width, height, bytes, recipe) values ($1, $2, $3, $4, $5, $6) returning `+sheetCols,
		u.CoupleID, u.ID, processed.Width, processed.Height, processed.Size(), recipe))
	if err != nil {
		return err
	}
	if err := closeJam(ctx, tx, u, r.Header.Get(jamHeaderName)); err != nil {
		return err
	}
	if err := a.Media.WritePhotoFiles(sheet.ID, processed); err != nil {
		return err
	}
	if err := tx.Commit(ctx); err != nil {
		// 답만 못 받고 DB에는 남았을 수 있어서 파일을 지우지 않는다. 정말 남지 않았으면 SweepPhotos가 지운다.
		return err
	}
	if replaced != nil {
		a.Media.RemovePhotoFiles(*replaced)
	}
	a.queueSheetPush(ctx, u, sheet.ID)
	return httpx.WriteJSON(w, http.StatusCreated, sheet)
}

// DELETE /api/booth/sheets/{id} — 같이 보는 보관함이라 먹도감처럼 상대가 넣은 것도 지운다.
func (a *Service) HandleDeleteSheet(w http.ResponseWriter, r *http.Request) error {
	var id string
	err := a.DB.QueryRow(r.Context(), `delete from booth_sheets where id::text = $1 and couple_id = $2 returning id::text`, r.PathValue("id"), core.CurrentUser(r).CoupleID).Scan(&id)
	if err != nil {
		return httpx.NotFound(err, sheetNotFound)
	}
	a.Media.RemovePhotoFiles(id)
	return httpx.NoContent(w)
}
