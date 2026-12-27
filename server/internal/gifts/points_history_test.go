package gifts

import (
	"context"
	"encoding/json"
	"fmt"
	"net/http"
	"testing"

	"thread-of-destiny/server/internal/core"
)

func pointHistory(t *testing.T, a *Service, u core.User) []pointMove {
	t.Helper()
	rec := call(a.HandlePointHistory, u, http.MethodGet, "", "")
	var body struct {
		Moves []pointMove `json:"moves"`
	}
	if err := json.Unmarshal(rec.Body.Bytes(), &body); err != nil || rec.Code != http.StatusOK {
		t.Fatalf("내역: %d %s", rec.Code, rec.Body)
	}
	return body.Moves
}

func TestPointHistoryListsEveryMove(t *testing.T) {
	a := newDBApp(t)
	me, partner := newTestCouple(t, a)
	ctx := context.Background()
	if moves := pointHistory(t, a, me); moves == nil || len(moves) != 0 {
		t.Fatalf("내역이 없으면 빈 목록이어야 한다: %+v", moves)
	}
	for _, sql := range []string{
		`insert into point_grants (user_id, amount, reason, day, created_at) values ($1, 100, 'entry', '2026-12-20', now() - interval '9 hours')`,
		`insert into point_grants (user_id, amount, reason, note, created_at) values ($1, 5000, 'admin', '이벤트 보상', now() - interval '8 hours')`,
		`insert into point_grants (user_id, amount, reason, note, created_at) values ($1, -50, 'admin', '운영자 메모', now() - interval '7 hours')`,
		`insert into point_grants (user_id, amount, reason, note, created_at) values
			($1, 100, 'level', '애정 레벨 2 보상', now() - interval '6 hours'), ($1, 150, 'level', '애정 레벨 3 보상', now() - interval '6 hours')`,
		`insert into super_poke_resets (user_id, day, price, created_at) values ($1, '2026-12-20', 0, now() - interval '5 hours'), ($1, '2026-12-20', 300, now() - interval '4 hours')`,
		`insert into booth_purchases (user_id, price, created_at) values ($1, 1000, now() - interval '30 minutes')`,
	} {
		if _, err := a.DB.Exec(ctx, sql, me.ID); err != nil {
			t.Fatal(err)
		}
	}
	for _, sql := range []string{
		`insert into gifts (from_user_id, to_user_id, kind, price, created_at) values ($1, $2, 'candy', 300, now() - interval '3 hours'), ($2, $1, 'cookie', 350, now())`,
		`insert into character_items (user_id, bought_by, item, price, created_at) values
			($2, $1, 'hat:cap', 150, now() - interval '2 hours'), ($2, $1, 'top:hoodie', 200, now() - interval '2 hours'), ($1, $2, 'hat:beanie', 150, now())`,
		`insert into pet_gender_swaps (user_id, bought_by, gender, price, created_at) values ($2, $1, 'male', 1000, now() - interval '1 hour')`,
		`insert into pet_renames (user_id, renamed_by, name, price, created_at) values ($2, $1, '콩', 0, now() - interval '50 minutes'), ($2, $1, '콩이', 100, now() - interval '40 minutes')`,
	} {
		if _, err := a.DB.Exec(ctx, sql, me.ID, partner.ID); err != nil {
			t.Fatal(err)
		}
	}

	got, sum := []string{}, 0
	for _, m := range pointHistory(t, a, me) {
		got = append(got, fmt.Sprintf("%+d %s %q %d", m.Amount, m.Reason, m.Detail, m.Count))
		sum += m.Amount
	}
	want := []string{
		`-1000 booth "" 1`,
		`-100 rename "콩이" 1`,
		`-1000 gender-swap "" 1`,
		`-350 item "hat:cap" 2`,
		`-300 gift "사탕" 1`,
		`-300 super-poke-reset "" 1`,
		`+250 level "애정 레벨 2 보상" 2`,
		`-50 admin "" 1`,
		`+5000 admin "이벤트 보상" 1`,
		`+100 entry "" 1`,
	}
	if fmt.Sprint(got) != fmt.Sprint(want) {
		t.Errorf("내역 =\n%v\nwant\n%v", got, want)
	}
	if points, err := core.PointsOf(ctx, a.DB, me.ID); err != nil || points != sum {
		t.Errorf("내역을 더하면 지금 실타래여야 한다: 내역 %d, 실타래 %d %v", sum, points, err)
	}
}

func TestPointHistoryKeepsRecentOnes(t *testing.T) {
	a := newDBApp(t)
	me, _ := newTestCouple(t, a)
	if _, err := a.DB.Exec(context.Background(), `insert into point_grants (user_id, amount, reason, day, created_at)
		select $1, i, 'attendance', '2026-12-01'::date + i, now() - make_interval(days => 20 - i) from generate_series(1, 12) i`, me.ID); err != nil {
		t.Fatal(err)
	}
	moves := pointHistory(t, a, me)
	if len(moves) != pointHistoryMax || moves[0].Amount != 12 || moves[len(moves)-1].Amount != 3 {
		t.Fatalf("최근 것부터 %d줄이어야 한다: %+v", pointHistoryMax, moves)
	}
}
