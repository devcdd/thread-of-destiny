package schedule

import (
	"context"
	"testing"

	"thread-of-destiny/server/internal/core"
)

func TestSendDueRemindersKeepsInbox(t *testing.T) {
	a := newDBApp(t)
	ctx := context.Background()
	me, partner := newTestCouple(t, a)
	insert := func(title string, together bool, late string) {
		t.Helper()
		if _, err := a.DB.Exec(ctx, `insert into schedules (couple_id, author_id, title, starts_on, ends_on, start_time, together, remind_minutes, remind_at)
			values ($1, $2, $3, current_date, current_date, '19:00', $4, 10, now() - $5::interval)`, *me.CoupleID, me.ID, title, together, late); err != nil {
			t.Fatal(err)
		}
	}
	insert("혼자 운동", false, "1 minute")
	insert("저녁 약속", true, "1 minute")
	insert("한참 지난 일정", true, "2 hours")
	// 알림을 꺼 둔 사람도 종 목록에는 남기고, 화면이 토스트를 띄울지 정한다.
	if _, err := a.DB.Exec(ctx, `update users set push_muted = array['reminder'] where id = $1`, partner.ID); err != nil {
		t.Fatal(err)
	}

	if err := a.SendDueReminders(ctx); err != nil {
		t.Fatal(err)
	}

	bodies := func(userID string) []string {
		t.Helper()
		var got []string
		if err := a.DB.QueryRow(ctx, `select coalesce(array_agg(body order by body), '{}') from inbox_items
			where user_id = $1 and kind = $2 and from_user_id is null and title = '일정 알림' and path like '/calendar?day=%'`, userID, core.PushReminder).Scan(&got); err != nil {
			t.Fatal(err)
		}
		return got
	}
	if got := bodies(me.ID); len(got) != 2 || got[0] != "10분 뒤 · 저녁 약속" || got[1] != "10분 뒤 · 혼자 운동" {
		t.Fatalf("등록한 사람은 혼자 일정과 함께하는 일정 알림을 모두 받아야 한다: %v", got)
	}
	if got := bodies(partner.ID); len(got) != 1 || got[0] != "10분 뒤 · 저녁 약속" {
		t.Fatalf("상대는 함께하는 일정 알림만 받아야 한다: %v", got)
	}
	var strays int
	if err := a.DB.QueryRow(ctx, `select count(*) from inbox_items i where i.kind = $1
		and not exists (select 1 from schedules s where i.body like '%' || s.title and i.path like '/calendar?day=%&schedule=' || s.id::text)`, core.PushReminder).Scan(&strays); err != nil {
		t.Fatal(err)
	}
	if strays != 0 {
		t.Fatalf("일정 알림 주소는 그 일정을 가리켜야 한다: %d개가 어긋났다", strays)
	}

	if err := a.SendDueReminders(ctx); err != nil {
		t.Fatal(err)
	}
	if got := bodies(me.ID); len(got) != 2 {
		t.Fatalf("같은 알림을 두 번 남기면 안 된다: %v", got)
	}
}
