package gifts

import (
	"net/http"
	"time"

	"github.com/jackc/pgx/v5"

	"thread-of-destiny/server/internal/core"
	"thread-of-destiny/server/internal/httpx"
)

const pointHistoryMax = 10

// pointMove는 실타래가 늘거나 준 일 하나다. 화면(gifts/pointMove.ts)이 reason과 detail로 문장을 만든다.
type pointMove struct {
	At time.Time `json:"at"`
	// 받았으면 양수, 썼으면 음수
	Amount int `json:"amount"`
	// point_grants.reason이거나, 값을 따로 적는 표에서 왔으면 gift, item, gender-swap, rename, super-poke-reset, booth다.
	Reason string `json:"reason"`
	// gift는 선물 이름, item은 상품 id, rename은 지은 이름, 그 밖에는 point_grants.note다.
	Detail string `json:"detail"`
	// 한 번에 같이 받거나 산 것의 수. 레벨 보상을 모두 받거나 상점에서 여럿을 담아 사면 1보다 크고, detail은 그 가운데 하나다.
	Count int `json:"count"`
}

// GET /api/points/history — 내 실타래가 최근에 늘고 준 일. core.PointsExpr가 더하고 빼는 표를 모두 읽는다.
func (a *Service) HandlePointHistory(w http.ResponseWriter, r *http.Request) error {
	// 한 번에 받거나 산 것은 한 트랜잭션이라 created_at이 같다. 그것으로 묶어서 상점에서 열 개를 담아 사도 한 줄이 된다.
	rows, err := a.DB.Query(r.Context(), `select created_at, sum(amount)::int, reason, min(detail), count(*)::int from (
			select created_at, amount, reason, coalesce(note, '') as detail from point_grants where user_id = $1
			union all select created_at, -price, 'gift', kind from gifts where from_user_id = $1
			union all select created_at, -price, 'item', item from character_items where bought_by = $1
			union all select created_at, -price, 'gender-swap', '' from pet_gender_swaps where bought_by = $1
			union all select created_at, -price, 'rename', name from pet_renames where renamed_by = $1 and price > 0
			union all select created_at, -price, 'super-poke-reset', '' from super_poke_resets where user_id = $1 and price > 0
			union all select created_at, -price, 'booth', '' from booth_purchases where user_id = $1
		) moves group by created_at, reason order by created_at desc, reason limit $2`, core.CurrentUser(r).ID, pointHistoryMax)
	if err != nil {
		return err
	}
	moves, err := pgx.CollectRows(rows, func(row pgx.CollectableRow) (pointMove, error) {
		var m pointMove
		if err := row.Scan(&m.At, &m.Amount, &m.Reason, &m.Detail, &m.Count); err != nil {
			return m, err
		}
		switch {
		case m.Reason == "gift":
			item, _ := findGift(m.Detail)
			m.Detail = item.Name
		// 거둘 때 적은 사유는 받는 사람에게 보인 적이 없는 운영자의 메모다.
		case m.Reason == "admin" && m.Amount < 0:
			m.Detail = ""
		}
		return m, nil
	})
	if err != nil {
		return err
	}
	return httpx.WriteJSON(w, http.StatusOK, map[string]any{"moves": moves})
}
