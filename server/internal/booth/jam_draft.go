package booth

import (
	"bytes"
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

const (
	// 사진 9장과 칸, 자리, 멘트를 다 담아도 4KB를 넘지 않아서 넉넉히 둔다.
	jamDraftMaxBytes = 16 << 10
	// 담은 사진은 9장까지지만, 칸에 든 것 가운데 담은 사진에서 뺀 것이 따로 남을 수 있다.
	jamDraftMaxPhotos = 18
)

const jamDraftInvalid = "임시 저장할 내용을 읽지 못했어요. 앱을 새로 고친 뒤 다시 해 주세요"

// JamDraft는 같이 찍기를 꾸미다가 임시 저장한 것이다. State는 웹이 정한 모양 그대로고, 서버는 그 안의 photos만 읽는다.
type JamDraft struct {
	State  json.RawMessage `json:"state"`
	Photos []media.Photo   `json:"photos"`
	// 저장한 사람이 탈퇴했으면 비어 있다.
	SavedBy string    `json:"savedBy"`
	SavedAt time.Time `json:"savedAt"`
}

func readJamDraft(data []byte) ([]media.Photo, error) {
	var state struct {
		Photos []recipeCell `json:"photos"`
	}
	if !bytes.HasPrefix(bytes.TrimSpace(data), []byte("{")) || json.Unmarshal(data, &state) != nil {
		return nil, errors.New(jamDraftInvalid)
	}
	if len(state.Photos) == 0 || len(state.Photos) > jamDraftMaxPhotos {
		return nil, errors.New(jamDraftInvalid)
	}
	for _, p := range state.Photos {
		if !p.isValid() {
			return nil, errors.New(jamDraftInvalid)
		}
	}
	return recipe{Cells: state.Photos}.photos(), nil
}

func jamDraftOf(state []byte, by *string, at *time.Time) *JamDraft {
	if state == nil || at == nil {
		return nil
	}
	photos, err := readJamDraft(state)
	if err != nil {
		return nil
	}
	d := &JamDraft{State: state, Photos: photos, SavedAt: *at}
	if by != nil {
		d.SavedBy = *by
	}
	return d
}

// PUT /api/booth/jams/{id}/draft {state, base, force} — 꾸미던 것을 두 사람이 이어서 꾸미게 남긴다.
// base는 꾸미기 시작할 때 본 임시 저장의 savedAt이다. 그사이 다른 저장이 있었으면 409로 알리고, force면 그래도 바꾼다.
func (a *Service) HandlePutJamDraft(w http.ResponseWriter, r *http.Request) error {
	u := core.CurrentUser(r)
	ctx := r.Context()
	var body struct {
		State json.RawMessage `json:"state"`
		Base  *time.Time      `json:"base"`
		Force bool            `json:"force"`
	}
	if err := httpx.ReadJSON(r, &body, jamDraftMaxBytes); err != nil {
		return err
	}
	if _, err := readJamDraft(body.State); err != nil {
		return httpx.Error(http.StatusBadRequest, jamDraftInvalid)
	}
	tx, err := a.DB.Begin(ctx)
	if err != nil {
		return err
	}
	defer tx.Rollback(ctx)
	var id string
	var savedAt *time.Time
	if err := tx.QueryRow(ctx, `select id::text, draft_at from booth_jams where id::text = $1 and couple_id = $2 for update`, r.PathValue("id"), u.CoupleID).Scan(&id, &savedAt); err != nil {
		return httpx.NotFound(err, jamNotFound)
	}
	if !body.Force && savedAt != nil && (body.Base == nil || !savedAt.Equal(*body.Base)) {
		return httpx.Error(http.StatusConflict, "꾸미는 사이 다른 임시 저장이 생겼어요. 한 번 더 누르면 지금 꾸민 것으로 바꿔요")
	}
	if _, err := tx.Exec(ctx, `update booth_jams set draft = $2, draft_by = $3, draft_at = clock_timestamp(), updated_at = now() where id::text = $1`, id, body.State, u.ID); err != nil {
		return err
	}
	jam, err := a.loadJam(ctx, tx, u, id)
	if err != nil {
		return err
	}
	if err := tx.Commit(ctx); err != nil {
		return err
	}
	return httpx.WriteJSON(w, http.StatusOK, jam)
}

// POST /api/booth/jams/{id}/photos — 꾸미면서 기기에서 더 담은 사진을 올린다. 본문은 사진 바이트 그대로다.
// 상대도 이어서 꾸미려면 사진이 서버에 있어야 한다. 임시 저장에 들지 않은 것은 ExpireJams가 지운다.
func (a *Service) HandleAddJamPhoto(w http.ResponseWriter, r *http.Request) error {
	u := core.CurrentUser(r)
	ctx := r.Context()
	jam, err := a.loadJam(ctx, a.DB, u, r.PathValue("id"))
	if err != nil {
		return err
	}
	if wait, ok := a.UploadLimiter.Allow(u.ID, time.Now()); !ok {
		return httpx.TooManyRequests(wait, "사진을 너무 자주 넣었어요. 잠시 뒤에 다시 저장해 주세요")
	}
	processed, err := a.Media.ReceivePhoto(w, r, imaging.GradeBoothPhoto)
	if err != nil {
		return err
	}
	tx, err := a.DB.Begin(ctx)
	if err != nil {
		return err
	}
	defer tx.Rollback(ctx)
	photo := media.Photo{Width: processed.Width, Height: processed.Height}
	// 사진을 받는 사이 상대가 완성하거나 그만뒀으면 넣을 곳이 없다. 잠그지 않으면 그만두기가 이 사진을 못 보고 남긴다.
	err = tx.QueryRow(ctx, `with jam as (select id from booth_jams where id::text = $1 and couple_id = $2 for update)
		insert into booth_photos (couple_id, author_id, jam_id, width, height, bytes) select $2, $3, jam.id, $4, $5, $6 from jam returning id::text`,
		jam.ID, u.CoupleID, u.ID, processed.Width, processed.Height, processed.Size()).Scan(&photo.ID)
	if errors.Is(err, pgx.ErrNoRows) {
		return httpx.Error(http.StatusNotFound, jamNotFound)
	}
	if err != nil {
		return err
	}
	if err := a.Media.WritePhotoFiles(photo.ID, processed); err != nil {
		return err
	}
	if err := tx.Commit(ctx); err != nil {
		// 답만 못 받고 DB에는 남았을 수 있어서 파일을 지우지 않는다. 정말 남지 않았으면 SweepPhotos가 지운다.
		return err
	}
	photo.URL, photo.ThumbURL = media.PhotoURLs(photo.ID)
	return httpx.WriteJSON(w, http.StatusCreated, photo)
}
