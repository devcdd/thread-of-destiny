package play

import (
	"context"

	"github.com/jackc/pgx/v5"
)

// coveredBySchedule은 사람이 이은 일정 s가 작품 p의 본 날에 있는지 보는 질의 조각이다. 그날 일정이 있으면 본 날의 일정을 따로 만들지 않는다.
const coveredBySchedule = `not s.from_dex and p.seen_on >= s.starts_on and case s.repeat_unit
	when 'day' then true
	when 'week' then extract(dow from p.seen_on)::smallint = any(s.repeat_weekdays)
	when 'month' then extract(day from p.seen_on) = extract(day from s.starts_on)
	when 'year' then to_char(p.seen_on, 'MMDD') = to_char(s.starts_on, 'MMDD')
	else p.seen_on <= s.ends_on end and (s.repeat_until is null or p.seen_on <= s.repeat_until)`

// syncSeenSchedule은 본 날에 저절로 만든 일정(schedules.from_dex)을 작품에 맞추고, 이은 일정까지 다시 읽은 작품을 돌려준다.
// dayChanged는 본 날이 새로 적히거나 바뀌었는지다. 그때만 새로 만들어서, 사용자가 지운 일정이 제목만 고쳐도 되살아나지 않게 한다.
// 작품을 추가하거나 체크한 알림이 따로 가서 일정 알림은 보내지 않는다.
func syncSeenSchedule(ctx context.Context, tx pgx.Tx, playID string, dayChanged bool) (PlayItem, error) {
	steps := []string{
		`delete from schedules auto using play_items p where p.id::text = $1 and auto.play_id = p.id and auto.from_dex
			and (p.seen_on is null or exists (select 1 from schedules s where s.play_id = p.id and ` + coveredBySchedule + `))`,
		`update schedules auto set title = p.title, starts_on = p.seen_on, ends_on = p.seen_on, start_time = p.seen_time, location = coalesce(p.place_label, ''), updated_at = now()
			from play_items p where p.id::text = $1 and auto.play_id = p.id and auto.from_dex
			and (auto.title, auto.starts_on, auto.start_time, auto.location) is distinct from (p.title, p.seen_on, p.seen_time, coalesce(p.place_label, ''))`,
	}
	if dayChanged {
		steps = append(steps, `insert into schedules (couple_id, author_id, title, starts_on, ends_on, start_time, location, together, play_id, from_dex)
			select p.couple_id, coalesce(p.seen_by, p.author_id), p.title, p.seen_on, p.seen_on, p.seen_time, coalesce(p.place_label, ''), true, p.id, true
			from play_items p where p.id::text = $1 and p.seen_on is not null and coalesce(p.seen_by, p.author_id) is not null
			and not exists (select 1 from schedules s where s.play_id = p.id and (s.from_dex or `+coveredBySchedule+`))`)
	}
	steps = append(steps,
		`delete from schedule_places sp using schedules auto, play_items p where p.id::text = $1 and auto.play_id = p.id and auto.from_dex and sp.schedule_id = auto.id
			and (sp.label, sp.address, sp.lat, sp.lng) is distinct from (p.place_label, coalesce(p.place_address, ''), p.place_lat, p.place_lng)`,
		`insert into schedule_places (schedule_id, position, label, address, lat, lng)
			select auto.id, 0, p.place_label, coalesce(p.place_address, ''), p.place_lat, p.place_lng
			from schedules auto join play_items p on p.id = auto.play_id
			where p.id::text = $1 and auto.from_dex and p.place_label is not null and not exists (select 1 from schedule_places sp where sp.schedule_id = auto.id)`)
	for _, step := range steps {
		if _, err := tx.Exec(ctx, step, playID); err != nil {
			return PlayItem{}, err
		}
	}
	return scanPlay(tx.QueryRow(ctx, `select `+playCols+` from play_items p where p.id::text = $1`, playID))
}
