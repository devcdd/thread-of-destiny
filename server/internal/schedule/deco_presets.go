package schedule

import (
	"fmt"
	"net/http"

	"github.com/jackc/pgx/v5"

	"thread-of-destiny/server/internal/core"
	"thread-of-destiny/server/internal/httpx"
)

// DecoPreset은 색과 투명도를 골라 저장해 둔 배경이다. 두 사람이 같이 쓰고 누구나 고치고 지운다.
type DecoPreset struct {
	ID      string  `json:"id"`
	Style   string  `json:"style"`
	Color   string  `json:"color"`
	Opacity int     `json:"opacity"`
	OwnerID *string `json:"ownerId"`
}

const decoPresetMax = 50

// GET /api/calendar-deco-presets — 나중에 저장한 것부터 준다.
func (a *Service) HandleListDecoPresets(w http.ResponseWriter, r *http.Request) error {
	rows, err := a.DB.Query(r.Context(), `select id::text, style, color, opacity, owner_id::text from calendar_deco_presets
		where couple_id = $1 order by created_at desc, id`, core.CurrentUser(r).CoupleID)
	if err != nil {
		return err
	}
	list, err := pgx.CollectRows(rows, pgx.RowToStructByPos[DecoPreset])
	if err != nil {
		return err
	}
	return httpx.WriteJSON(w, http.StatusOK, map[string]any{"presets": list})
}

// PUT /api/calendar-deco-presets/{id} — 없는 id면 새로 저장하고 있으면 고친다. id는 화면이 만든다.
func (a *Service) HandlePutDecoPreset(w http.ResponseWriter, r *http.Request) error {
	var body struct {
		Style   string `json:"style"`
		Color   string `json:"color"`
		Opacity int    `json:"opacity"`
	}
	if err := httpx.ReadJSON(r, &body, decoBodyLimit); err != nil {
		return err
	}
	id := r.PathValue("id")
	if !decoIDPattern.MatchString(id) || !decoStylePattern.MatchString(body.Style) {
		return httpx.Error(http.StatusBadRequest, "저장할 수 없는 배경이에요")
	}
	if err := checkDecoPaint(body.Color, body.Opacity); err != nil {
		return err
	}
	ctx := r.Context()
	u := core.CurrentUser(r)
	var others int
	if err := a.DB.QueryRow(ctx, `select count(*) from calendar_deco_presets where couple_id = $1 and id <> $2`, u.CoupleID, id).Scan(&others); err != nil {
		return err
	}
	if others >= decoPresetMax {
		return httpx.Error(http.StatusConflict, fmt.Sprintf("배경은 %d개까지 저장할 수 있어요", decoPresetMax))
	}
	tag, err := a.DB.Exec(ctx, `insert into calendar_deco_presets as p (id, couple_id, created_by, style, color, opacity)
		values ($1, $2, $3, $4, $5, $6)
		on conflict (id) do update set style = excluded.style, color = excluded.color, opacity = excluded.opacity where p.couple_id = excluded.couple_id`,
		id, u.CoupleID, u.ID, body.Style, body.Color, body.Opacity)
	if err := httpx.Affected(tag, err, "저장한 배경을 찾지 못했어요"); err != nil {
		return err
	}
	return httpx.NoContent(w)
}

// DELETE /api/calendar-deco-presets/{id} — 이 배경으로 이미 깐 것은 그대로 둔다.
func (a *Service) HandleDeleteDecoPreset(w http.ResponseWriter, r *http.Request) error {
	tag, err := a.DB.Exec(r.Context(), `delete from calendar_deco_presets where id::text = $1 and couple_id = $2`, r.PathValue("id"), core.CurrentUser(r).CoupleID)
	if err := httpx.Affected(tag, err, "저장한 배경을 찾지 못했어요"); err != nil {
		return err
	}
	return httpx.NoContent(w)
}
