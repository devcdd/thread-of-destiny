package schedule

import (
	"context"
	"errors"
	"fmt"
	"net/http"
	"regexp"
	"time"

	"github.com/jackc/pgx/v5"

	"thread-of-destiny/server/internal/core"
	"thread-of-destiny/server/internal/httpx"
)

// 달력 꾸미기. 개인 것은 주인만 보고 지운다. 공용은 두 사람이 같이 보고 누가 붙인 것이든 지운다.

type Deco struct {
	ID       string `json:"id"`
	Kind     string `json:"kind"`
	Style    string `json:"style"`
	StartsOn string `json:"startsOn"`
	EndsOn   string `json:"endsOn"`
	// 고른 색(#rrggbb)과 불투명도(%). 불투명도는 배경에만 있다. 색까지 정해진 기본 무늬면 둘 다 null이다.
	Color   *string `json:"color"`
	Opacity *int    `json:"opacity"`
	// null이면 두 사람의 공용이다.
	OwnerID *string `json:"ownerId"`
}

// 이 사람에게 보이는 꾸미기. $1은 커플, $2는 보는 사람이다.
const decoVisible = `couple_id = $1 and (owner_id is null or owner_id = $2)`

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
	list, err := a.DecosBetween(r.Context(), core.CurrentUser(r), from, to)
	if err != nil {
		return err
	}
	return httpx.WriteJSON(w, http.StatusOK, map[string]any{"decos": list})
}

// DecosBetween은 from과 to 사이에 걸친 것 가운데 u에게 보이는 꾸미기를 붙인 순서대로 준다.
func (a *Service) DecosBetween(ctx context.Context, u core.User, from, to core.Day) ([]Deco, error) {
	rows, err := a.DB.Query(ctx, `select `+decoCols+` from calendar_decos
		where `+decoVisible+` and starts_on <= $4 and ends_on >= $3 order by created_at, id`, u.CoupleID, u.ID, from, to)
	if err != nil {
		return nil, err
	}
	return pgx.CollectRows(rows, scanDeco)
}

type decoInput struct {
	ID       string  `json:"id"`
	Kind     string  `json:"kind"`
	Style    string  `json:"style"`
	StartsOn string  `json:"startsOn"`
	EndsOn   string  `json:"endsOn"`
	Color    *string `json:"color"`
	Opacity  *int    `json:"opacity"`
	// 공용으로만 붙이던 예전 화면은 이 값을 보내지 않는다.
	IsPrivate bool `json:"isPrivate"`
}

func (in decoInput) check() (start, end time.Time, err error) {
	if !decoIDPattern.MatchString(in.ID) || (in.Kind != "tape" && in.Kind != "fill") || !decoStylePattern.MatchString(in.Style) {
		return start, end, httpx.Error(http.StatusBadRequest, "붙일 수 없는 꾸미기예요")
	}
	switch {
	case in.Kind == "tape" && in.Opacity != nil:
		return start, end, httpx.Error(http.StatusBadRequest, "투명도는 배경에만 고를 수 있어요")
	case in.Kind == "fill" && (in.Color == nil) != (in.Opacity == nil):
		return start, end, httpx.Error(http.StatusBadRequest, "배경은 색과 투명도를 함께 골라야 해요")
	case in.Color != nil && in.Opacity != nil:
		err = checkDecoPaint(*in.Color, *in.Opacity)
	case in.Color != nil:
		err = checkDecoColor(*in.Color)
	}
	if err != nil {
		return start, end, err
	}
	if start, err = core.ParseDay(in.StartsOn); err != nil {
		return start, end, httpx.BadRequest(err)
	}
	if end, err = core.ParseDay(in.EndsOn); err != nil {
		return start, end, httpx.BadRequest(err)
	}
	if end.Before(start) {
		return start, end, httpx.Error(http.StatusBadRequest, "끝나는 날이 시작하는 날보다 빨라요")
	}
	if end.Sub(start) >= decoMaxDays*24*time.Hour {
		return start, end, httpx.Error(http.StatusBadRequest, fmt.Sprintf("한 번에 %d일까지 꾸밀 수 있어요", decoMaxDays))
	}
	return start, end, nil
}

// 여러 개를 한 트랜잭션에서 붙여도 붙인 순서가 남게 now() 대신 clock_timestamp()를 쓴다.
const insertDeco = `insert into calendar_decos (id, couple_id, created_by, kind, style, starts_on, ends_on, color, opacity, owner_id, created_at)
	values ($1, $2, $3, $4, $5, $6, $7, $8, $9, case when $10::boolean then $3::uuid end, clock_timestamp()) on conflict (id) do nothing`

// POST /api/calendar-decos — 같은 id로 다시 보내면 새로 붙이지 않고 이미 붙인 것을 준다. 하나씩 바로 저장하던 예전 화면이 쓴다.
func (a *Service) HandleCreateDeco(w http.ResponseWriter, r *http.Request) error {
	var body decoInput
	if err := httpx.ReadJSON(r, &body, decoBodyLimit); err != nil {
		return err
	}
	start, end, err := body.check()
	if err != nil {
		return err
	}
	ctx := r.Context()
	u := core.CurrentUser(r)
	if _, err := a.DB.Exec(ctx, insertDeco, body.ID, u.CoupleID, u.ID, body.Kind, body.Style, start, end, body.Color, body.Opacity, body.IsPrivate); err != nil {
		return err
	}
	rows, err := a.DB.Query(ctx, `select `+decoCols+` from calendar_decos where `+decoVisible+` and id = $3`, u.CoupleID, u.ID, body.ID)
	if err != nil {
		return err
	}
	d, err := pgx.CollectExactlyOneRow(rows, scanDeco)
	if err != nil {
		return httpx.NoRows(err, http.StatusConflict, "꾸미기를 붙이지 못했어요. 다시 해 주세요")
	}
	return httpx.WriteJSON(w, http.StatusCreated, d)
}

type decoPiece struct {
	ID       string `json:"id"`
	StartsOn string `json:"startsOn"`
	EndsOn   string `json:"endsOn"`
}

// 꾸미기 하나를 남은 조각으로 바꾼다. 조각이 없으면 지운다.
// 조각은 붙인 때와 붙인 사람을 물려받아서 겹친 꾸미기끼리의 순서가 그대로다. 이미 없거나 상대의 개인 꾸미기면 그대로 넘어간다.
func cutDeco(ctx context.Context, tx pgx.Tx, u core.User, id string, pieces []decoPiece) error {
	var earliest, last time.Time
	err := tx.QueryRow(ctx, `select starts_on, ends_on from calendar_decos where `+decoVisible+` and id::text = $3 for update`, u.CoupleID, u.ID, id).Scan(&earliest, &last)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil
	}
	if err != nil {
		return err
	}
	for _, piece := range pieces {
		start, err := core.ParseDay(piece.StartsOn)
		if err != nil {
			return httpx.BadRequest(err)
		}
		end, err := core.ParseDay(piece.EndsOn)
		if err != nil {
			return httpx.BadRequest(err)
		}
		if !decoIDPattern.MatchString(piece.ID) || start.Before(earliest) || end.Before(start) || end.After(last) {
			return httpx.Error(http.StatusBadRequest, "자를 수 없는 꾸미기예요")
		}
		earliest = end.AddDate(0, 0, 1)
		tag, err := tx.Exec(ctx, `insert into calendar_decos (id, couple_id, owner_id, created_by, kind, style, starts_on, ends_on, color, opacity, created_at)
			select $1, couple_id, owner_id, created_by, kind, style, $2, $3, color, opacity, created_at from calendar_decos where id::text = $4
			on conflict (id) do nothing`, piece.ID, start, end, id)
		if err != nil {
			return err
		}
		if tag.RowsAffected() == 0 {
			return httpx.Error(http.StatusConflict, "꾸미기를 저장하지 못했어요. 다시 해 주세요")
		}
	}
	_, err = tx.Exec(ctx, `delete from calendar_decos where id::text = $1`, id)
	return err
}

// 한 번에 꾸민 것을 모두 담아서 하나만 붙일 때보다 크게 잡는다.
const decoChangesBodyLimit = 128 << 10

// POST /api/calendar-decos/changes — 꾸미기 화면에서 붙이고 지운 것을 한꺼번에 저장한다. 하나라도 실패하면 아무것도 저장하지 않는다.
// 저장했는데 응답을 받지 못해 다시 보내도 결과가 같다. 이미 붙인 id는 건너뛰고, 이미 잘랐거나 상대가 먼저 지운 것은 넘어간다.
func (a *Service) HandleSaveDecoChanges(w http.ResponseWriter, r *http.Request) error {
	var body struct {
		Added []decoInput `json:"added"`
		Cuts  []struct {
			ID     string      `json:"id"`
			Pieces []decoPiece `json:"pieces"`
		} `json:"cuts"`
	}
	if err := httpx.ReadJSON(r, &body, decoChangesBodyLimit); err != nil {
		return err
	}
	ctx := r.Context()
	u := core.CurrentUser(r)
	tx, err := a.DB.Begin(ctx)
	if err != nil {
		return err
	}
	defer tx.Rollback(ctx)
	for _, cut := range body.Cuts {
		if err := cutDeco(ctx, tx, u, cut.ID, cut.Pieces); err != nil {
			return err
		}
	}
	for _, in := range body.Added {
		start, end, err := in.check()
		if err != nil {
			return err
		}
		if _, err := tx.Exec(ctx, insertDeco, in.ID, u.CoupleID, u.ID, in.Kind, in.Style, start, end, in.Color, in.Opacity, in.IsPrivate); err != nil {
			return err
		}
	}
	if err := tx.Commit(ctx); err != nil {
		return err
	}
	return httpx.NoContent(w)
}

// DELETE /api/calendar-decos/{id} — 하나씩 바로 지우던 예전 화면이 쓴다.
func (a *Service) HandleDeleteDeco(w http.ResponseWriter, r *http.Request) error {
	u := core.CurrentUser(r)
	tag, err := a.DB.Exec(r.Context(), `delete from calendar_decos where `+decoVisible+` and id::text = $3`, u.CoupleID, u.ID, r.PathValue("id"))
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

func checkDecoColor(color string) error {
	if !decoColorPattern.MatchString(color) {
		return httpx.Error(http.StatusBadRequest, "색은 #rrggbb 꼴이어야 해요")
	}
	return nil
}

func checkDecoPaint(color string, opacity int) error {
	if err := checkDecoColor(color); err != nil {
		return err
	}
	if opacity < decoMinOpacity || opacity > decoMaxOpacity {
		return httpx.Error(http.StatusBadRequest, "고를 수 없는 투명도예요")
	}
	return nil
}
