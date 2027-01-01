package account

import (
	"context"

	"github.com/jackc/pgx/v5"
)

const unlinkSpentNote = "예전 상대와 쓴 실타래"

// resetPets는 members의 연인 키우기를 처음부터 다시 시작하게 되돌린다. 커플이 풀릴 때와 새 상대와 이어질 때 같은 규칙으로 부른다.
// 돌보기와 선물로 쌓인 경험치, 레벨 보상과 배지 기록, 가진 외형, 성별 교환권과 이름 바꾸기 기록을 지우고 캐릭터와 방, 성별, 이름, 기분을 비운다.
// 이미 받은 레벨 보상과 배지 실타래는 그대로 두고, 지우는 줄에 든 값은 쓴 사람의 잔액에서 같은 양을 빼 둔다. 그대로 지우면 이미 쓴 실타래가 되살아난다.
func resetPets(ctx context.Context, tx pgx.Tx, members []string) error {
	steps := []struct {
		sql  string
		args []any
	}{
		{`insert into point_grants (user_id, amount, reason, note)
			select spender, -sum(price)::int, 'unlink', $2 from (
				select from_user_id as spender, price from gifts where from_user_id::text = any($1) or to_user_id::text = any($1)
				union all select bought_by, price from character_items where user_id::text = any($1) or bought_by::text = any($1)
				union all select bought_by, price from pet_gender_swaps where user_id::text = any($1) or bought_by::text = any($1)
				union all select renamed_by, price from pet_renames where user_id::text = any($1) or renamed_by::text = any($1)
			) spent group by spender having sum(price) > 0`, []any{members, unlinkSpentNote}},
		{`delete from gifts where from_user_id::text = any($1) or to_user_id::text = any($1)`, []any{members}},
		{`delete from character_items where user_id::text = any($1) or bought_by::text = any($1)`, []any{members}},
		{`delete from pet_gender_swaps where user_id::text = any($1) or bought_by::text = any($1)`, []any{members}},
		{`delete from pet_renames where user_id::text = any($1) or renamed_by::text = any($1)`, []any{members}},
		{`delete from pet_item_gifts where from_user_id::text = any($1) or to_user_id::text = any($1)`, []any{members}},
		{`delete from pet_level_rewards where pet_id::text = any($1) or claimed_by::text = any($1)`, []any{members}},
		{`delete from pet_badges where user_id::text = any($1)`, []any{members}},
		{`delete from pet_deeds where user_id::text = any($1)`, []any{members}},
		{`delete from pet_cares where from_user_id::text = any($1) or to_user_id::text = any($1)`, []any{members}},
		{`delete from pet_alerts where user_id::text = any($1)`, []any{members}},
		{`delete from pet_daily_notes where user_id::text = any($1)`, []any{members}},
		{`delete from pet_makeovers where user_id::text = any($1)`, []any{members}},
		{`delete from pet_mood_replies where user_id::text = any($1)`, []any{members}},
		{`update users set character = null, home = null, home_items = null, pet_gender = null, pet_started_at = null, pet_name = null, pet_mood = null, pet_mood_at = null
			where id::text = any($1)`, []any{members}},
	}
	for _, step := range steps {
		if _, err := tx.Exec(ctx, step.sql, step.args...); err != nil {
			return err
		}
	}
	return nil
}
