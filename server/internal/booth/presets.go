package booth

import (
	"bytes"
	"encoding/json"
	"errors"
	"net/http"
	"strconv"
	"time"

	"github.com/jackc/pgx/v5"

	"thread-of-destiny/server/internal/core"
	"thread-of-destiny/server/internal/httpx"
)

// Preset은 저장해 둔 네컷 세팅이다. 배열, 필터, 프레임, 멘트를 웹이 정한 모양 그대로 담고 사진은 담지 않는다.
type Preset struct {
	ID        string          `json:"id"`
	AuthorID  string          `json:"authorId"`
	Style     json.RawMessage `json:"style"`
	CreatedAt time.Time       `json:"createdAt"`
}

const (
	// 9칸 멘트를 직접 써도 1KB를 넘지 않아서 넉넉히 둔다.
	presetMaxBytes = 4 << 10
	maxPresets     = 30
)

const presetCols = `id::text, author_id::text, style, created_at`

func scanPreset(row pgx.Row) (Preset, error) {
	var p Preset
	err := row.Scan(&p.ID, &p.AuthorID, &p.Style, &p.CreatedAt)
	return p, err
}

// GET /api/booth/presets — 두 사람이 저장한 세팅을 최근 것부터 준다.
func (a *Service) HandleListPresets(w http.ResponseWriter, r *http.Request) error {
	rows, err := a.DB.Query(r.Context(), `select `+presetCols+` from booth_presets where couple_id = $1 order by created_at desc, id`, core.CurrentUser(r).CoupleID)
	if err != nil {
		return err
	}
	presets, err := pgx.CollectRows(rows, func(row pgx.CollectableRow) (Preset, error) { return scanPreset(row) })
	if err != nil {
		return err
	}
	return httpx.WriteJSON(w, http.StatusOK, presets)
}

// POST /api/booth/presets — 본문은 세팅 JSON 객체다. 같은 세팅이 이미 있으면 새로 넣지 않고 있던 것을 200으로 준다.
func (a *Service) HandleCreatePreset(w http.ResponseWriter, r *http.Request) error {
	u := core.CurrentUser(r)
	var style json.RawMessage
	if err := httpx.ReadJSON(r, &style, presetMaxBytes); err != nil {
		return err
	}
	if !bytes.HasPrefix(bytes.TrimSpace(style), []byte("{")) {
		return httpx.Error(http.StatusBadRequest, "세팅을 읽지 못했어요. 앱을 새로 고친 뒤 다시 저장해 주세요")
	}
	ctx := r.Context()
	existing, err := scanPreset(a.DB.QueryRow(ctx, `select `+presetCols+` from booth_presets where couple_id = $1 and style = $2::jsonb limit 1`, u.CoupleID, style))
	if err == nil {
		return httpx.WriteJSON(w, http.StatusOK, existing)
	}
	if !errors.Is(err, pgx.ErrNoRows) {
		return err
	}
	preset, err := scanPreset(a.DB.QueryRow(ctx, `insert into booth_presets (couple_id, author_id, style)
		select $1, $2, $3 where (select count(*) from booth_presets where couple_id = $1) < $4 returning `+presetCols, u.CoupleID, u.ID, style, maxPresets))
	if errors.Is(err, pgx.ErrNoRows) {
		return httpx.Error(http.StatusConflict, "세팅은 "+strconv.Itoa(maxPresets)+"개까지 저장할 수 있어요. 안 쓰는 세팅을 먼저 지워 주세요")
	}
	if err != nil {
		return err
	}
	return httpx.WriteJSON(w, http.StatusCreated, preset)
}

// DELETE /api/booth/presets/{id} — 같이 쓰는 세팅이라 상대가 저장한 것도 지운다.
func (a *Service) HandleDeletePreset(w http.ResponseWriter, r *http.Request) error {
	tag, err := a.DB.Exec(r.Context(), `delete from booth_presets where id::text = $1 and couple_id = $2`, r.PathValue("id"), core.CurrentUser(r).CoupleID)
	if err := httpx.Affected(tag, err, "이미 지운 세팅이에요"); err != nil {
		return err
	}
	return httpx.NoContent(w)
}
