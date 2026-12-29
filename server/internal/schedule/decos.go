package schedule

import (
	"fmt"
	"net/http"
	"regexp"
	"time"

	"github.com/jackc/pgx/v5"

	"thread-of-destiny/server/internal/core"
	"thread-of-destiny/server/internal/httpx"
)

// 달력 꾸미기. 두 사람이 같은 꾸미기를 보고 누가 붙인 것이든 지운다.

type Deco struct {
	ID       string `json:"id"`
	Kind     string `json:"kind"`
	Style    string `json:"style"`
	StartsOn string `json:"startsOn"`
	EndsOn   string `json:"endsOn"`
	// 직접 고른 색(#rrggbb)과 불투명도(%). 기본 배경과 테이프면 둘 다 null이다.
	Color   *string `json:"color"`
	Opacity *int    `json:"opacity"`
	// null이면 두 사람의 공용이다.
	OwnerID *string `json:"ownerId"`
}

const decoCols = `id::text, kind, style, starts_on, ends_on, color, opacity, owner_id::text`

// 달력 한 달에 보이는 주는 많아야 여섯이다.
const decoMaxDays = 42

const decoBodyLimit = 4 << 10

var (
	decoColorPattern = regexp.MustCompile(`^#[0-9a-f]{6}$`)
	decoIDPattern    = regexp.MustCompile(`^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$`)
	// 무늬 목록은 화면에만 있다. 무늬가 늘어도 서버를 고치지 않게 꼴만 본다.
	decoStylePattern = regexp.MustCompile(`^[a-z0-9-]{1,32}$`)
)

func scanDeco(row pgx.CollectableRow) (Deco, error) {
	var d Deco
	var start, end time.Time
	err := row.Scan(&d.ID, &d.Kind, &d.Style, &start, &end, &d.Color, &d.Opacity, &d.OwnerID)
	d.StartsOn, d.EndsOn = core.FormatDay(start), core.FormatDay(end)
	return d, err
}

// GET /api/calendar-decos?from=YYYY-MM-DD&to=YYYY-MM-DD — 그 사이에 걸친 꾸미기를 붙인 순서대로 준다. 뒤에 붙인 것이 위에 보인다.
func (a *Service) HandleListDecos(w http.ResponseWriter, r *http.Request) error {
	from, err := core.ParseDay(r.URL.Query().Get("from"))
	if err != nil {
		return httpx.BadRequest(err)
	}
	to, err := core.ParseDay(r.URL.Query().Get("to"))
	if err != nil {
		return httpx.BadRequest(err)
	}
	rows, err := a.DB.Query(r.Context(), `select `+decoCols+` from calendar_decos
		where couple_id = $1 and starts_on <= $3 and ends_on >= $2 order by created_at, id`, core.CurrentUser(r).CoupleID, from, to)
	if err != nil {
		return err
	}
	list, err := pgx.CollectRows(rows, scanDeco)
	if err != nil {
		return err
	}
	return httpx.WriteJSON(w, http.StatusOK, map[string]any{"decos": list})
}

// POST /api/calendar-decos — 같은 id로 다시 보내면 새로 붙이지 않고 이미 붙인 것을 준다.
func (a *Service) HandleCreateDeco(w http.ResponseWriter, r *http.Request) error {
	var body struct {
		ID       string  `json:"id"`
		Kind     string  `json:"kind"`
		Style    string  `json:"style"`
		StartsOn string  `json:"startsOn"`
		EndsOn   string  `json:"endsOn"`
		Color    *string `json:"color"`
		Opacity  *int    `json:"opacity"`
	}
	if err := httpx.ReadJSON(r, &body, decoBodyLimit); err != nil {
		return err
	}
	if !decoIDPattern.MatchString(body.ID) || (body.Kind != "tape" && body.Kind != "fill") || !decoStylePattern.MatchString(body.Style) {
		return httpx.Error(http.StatusBadRequest, "붙일 수 없는 꾸미기예요")
	}
	if body.Color != nil || body.Opacity != nil {
		if body.Kind != "fill" || body.Color == nil || body.Opacity == nil {
			return httpx.Error(http.StatusBadRequest, "색과 투명도는 배경에만 함께 고를 수 있어요")
		}
		if err := checkDecoPaint(*body.Color, *body.Opacity); err != nil {
			return err
		}
	}
	start, err := core.ParseDay(body.StartsOn)
	if err != nil {
		return httpx.BadRequest(err)
	}
	end, err := core.ParseDay(body.EndsOn)
	if err != nil {
		return httpx.BadRequest(err)
	}
	if end.Before(start) {
		return httpx.Error(http.StatusBadRequest, "끝나는 날이 시작하는 날보다 빨라요")
	}
	if end.Sub(start) >= decoMaxDays*24*time.Hour {
		return httpx.Error(http.StatusBadRequest, fmt.Sprintf("한 번에 %d일까지 꾸밀 수 있어요", decoMaxDays))
	}
	ctx := r.Context()
	u := core.CurrentUser(r)
	if _, err := a.DB.Exec(ctx, `insert into calendar_decos (id, couple_id, created_by, kind, style, starts_on, ends_on, color, opacity)
		values ($1, $2, $3, $4, $5, $6, $7, $8, $9) on conflict (id) do nothing`, body.ID, u.CoupleID, u.ID, body.Kind, body.Style, start, end, body.Color, body.Opacity); err != nil {
		return err
	}
	rows, err := a.DB.Query(ctx, `select `+decoCols+` from calendar_decos where id = $1 and couple_id = $2`, body.ID, u.CoupleID)
	if err != nil {
		return err
	}
	d, err := pgx.CollectExactlyOneRow(rows, scanDeco)
	if err != nil {
		return httpx.NoRows(err, http.StatusConflict, "꾸미기를 붙이지 못했어요. 다시 해 주세요")
	}
	return httpx.WriteJSON(w, http.StatusCreated, d)
}

// DELETE /api/calendar-decos/{id}
func (a *Service) HandleDeleteDeco(w http.ResponseWriter, r *http.Request) error {
	tag, err := a.DB.Exec(r.Context(), `delete from calendar_decos where id::text = $1 and couple_id = $2`, r.PathValue("id"), core.CurrentUser(r).CoupleID)
	if err := httpx.Affected(tag, err, "꾸미기를 찾지 못했어요"); err != nil {
		return err
	}
	return httpx.NoContent(w)
}

// 화면의 슬라이더와 schema.sql의 제약이 같은 범위를 쓴다.
const (
	decoMinOpacity = 5
	decoMaxOpacity = 100
)

func checkDecoPaint(color string, opacity int) error {
	if !decoColorPattern.MatchString(color) {
		return httpx.Error(http.StatusBadRequest, "색은 #rrggbb 꼴이어야 해요")
	}
	if opacity < decoMinOpacity || opacity > decoMaxOpacity {
		return httpx.Error(http.StatusBadRequest, "고를 수 없는 투명도예요")
	}
	return nil
}
