package geo

import (
	"context"
	"net/http"

	"thread-of-destiny/server/internal/core"
	"thread-of-destiny/server/internal/httpx"
)

// 색을 따로 고르지 않은 깃발을 칠하는 규칙마다 고른 색. 고르지 않은 규칙은 빈 문자열이고 화면이 기본 색으로 그린다.
// 어느 규칙에 드는지는 먹도감과 일정까지 묶어 보는 화면이 정한다(apps/web/src/features/map/flagColors.ts).
type flagColors struct {
	// 내가 꽂은 깃발과 상대가 꽂은 깃발
	Mine    string `json:"mine"`
	Partner string `json:"partner"`
	// 다녀온 곳과 여러 번 방문한 곳. 누가 꽂았는지보다 먼저 따진다.
	Visited   string `json:"visited"`
	Revisited string `json:"revisited"`
}

func flagColorsOf(ctx context.Context, q core.Reader, u core.User) (flagColors, error) {
	var c flagColors
	err := q.QueryRow(ctx, `select coalesce(me.flag_color, ''), coalesce(p.flag_color, ''), coalesce(c.flag_visited_color, ''), coalesce(c.flag_revisited_color, '')
		from couples c join users me on me.id = $2 left join users p on p.couple_id = c.id and p.id <> me.id where c.id = $1 limit 1`, *u.CoupleID, u.ID).
		Scan(&c.Mine, &c.Partner, &c.Visited, &c.Revisited)
	return c, err
}

// PUT /api/map/flag-colors — 깃발 색 규칙 하나의 색을 바꾼다. 빈 문자열이면 기본 색으로 되돌린다. 상대가 꽂은 깃발의 색도 바꿀 수 있다.
func (a *Service) HandleSetFlagColors(w http.ResponseWriter, r *http.Request) error {
	var body struct {
		Rule  string `json:"rule"`
		Color string `json:"color"`
	}
	if err := httpx.ReadJSON(r, &body, 1<<10); err != nil {
		return err
	}
	color, ok := cleanFlagColor(body.Color)
	if !ok {
		return httpx.Error(http.StatusBadRequest, flagColorError)
	}
	u := core.CurrentUser(r)
	var (
		update string
		args   = []any{*u.CoupleID, color}
	)
	switch body.Rule {
	case "mine":
		update, args = `update users set flag_color = nullif($2, '') where couple_id = $1 and id = $3`, append(args, u.ID)
	case "partner":
		update, args = `update users set flag_color = nullif($2, '') where couple_id = $1 and id <> $3`, append(args, u.ID)
	case "visited":
		update = `update couples set flag_visited_color = nullif($2, '') where id = $1`
	case "revisited":
		update = `update couples set flag_revisited_color = nullif($2, '') where id = $1`
	default:
		return httpx.Error(http.StatusBadRequest, "색을 정할 깃발을 다시 골라 주세요")
	}
	tag, err := a.DB.Exec(r.Context(), update, args...)
	if err := httpx.Affected(tag, err, "상대와 연결된 뒤에 정할 수 있어요"); err != nil {
		return err
	}
	return a.writeMapState(w, r)
}
