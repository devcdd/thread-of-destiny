package schedule

import (
	"context"
	"slices"
	"testing"
	"time"

	"thread-of-destiny/server/internal/core"
)

func TestAnniversaryAlertsOn(t *testing.T) {
	// 100일은 4월 8일, 1주년은 12월 30일이다.
	started := mustDay(t, "2025-12-30")
	people := []core.BirthdayOf{
		{UserID: "me", Nickname: "연두", Birthday: mustDay(t, "1996-12-24")},
		{UserID: "partner", Nickname: "바다", Birthday: mustDay(t, "2000-04-09")},
	}
	for _, c := range []struct {
		today string
		want  []string
	}{
		{"2025-12-30", nil},
		{"2026-04-01", []string{"100일까지 일주일 남았어요 | 4월 8일 수요일 | "}},
		{"2026-04-02", []string{"바다 생일까지 일주일 남았어요 | 4월 9일 목요일 | partner"}},
		{"2026-04-07", []string{"내일은 100일이에요 | 4월 8일 수요일 | "}},
		{"2026-04-08", []string{"내일은 바다 생일이에요 | 4월 9일 목요일 | partner", "오늘은 100일이에요 | 피버타임이라 끄적끄적을 남기면 실타래 200개를 받아요 | "}},
		{"2026-04-10", nil},
		{"2026-12-23", []string{"1주년까지 일주일 남았어요 | 12월 30일 수요일 | ", "내일은 연두 생일이에요 | 12월 24일 목요일 | me"}},
		{"2026-12-24", []string{"오늘은 연두 생일이에요 | 피버타임이라 끄적끄적을 남기면 실타래 200개를 받아요 | me"}},
	} {
		var got []string
		for _, alert := range anniversaryAlertsOn(started, people, mustDay(t, c.today)) {
			note := alert.note()
			got = append(got, note.Title+" | "+note.Body+" | "+alert.birthdayUserID)
			if note.Kind != core.PushAnniversary || note.Path != "/calendar?day="+core.FormatDay(alert.on) {
				t.Errorf("%s: 종류나 주소가 다르다: %+v", c.today, note)
			}
		}
		if !slices.Equal(got, c.want) {
			t.Errorf("%s: got %q, want %q", c.today, got, c.want)
		}
	}
}

func TestSendAnniversaryAlerts(t *testing.T) {
	a := newDBApp(t)
	ctx := context.Background()
	me, partner := newTestCouple(t, a)
	leaver, _ := newTestCouple(t, a)
	exec := func(sql string, args ...any) {
		t.Helper()
		if _, err := a.DB.Exec(ctx, sql, args...); err != nil {
			t.Fatal(err)
		}
	}
	// 4월 8일이 100일이고 그다음 날이 상대 생일이다.
	exec(`update couples set started_on = '2025-12-30'`)
	exec(`update users set birthday = '2000-04-09' where id = $1`, partner.ID)
	// 알림을 꺼 둔 사람도 종 목록에는 남기고, 탈퇴를 신청한 커플에게는 보내지 않는다.
	exec(`update users set push_muted = array['anniversary'] where id = $1`, partner.ID)
	exec(`update users set deletion_requested_at = now() where id = $1`, leaver.ID)

	sendAt := func(clock string) {
		t.Helper()
		at, err := time.ParseInLocation("2006-01-02 15:04", clock, core.KST)
		if err != nil {
			t.Fatal(err)
		}
		a.Now = func() time.Time { return at }
		if err := a.SendAnniversaryAlerts(ctx); err != nil {
			t.Fatal(err)
		}
	}
	titles := func(userID string) []string {
		t.Helper()
		var got []string
		if err := a.DB.QueryRow(ctx, `select coalesce(array_agg(title order by created_at, title), '{}') from inbox_items
			where user_id = $1 and kind = $2 and from_user_id is null`, userID, core.PushAnniversary).Scan(&got); err != nil {
			t.Fatal(err)
		}
		return got
	}

	sendAt("2026-04-08 08:59")
	sendAt("2026-04-08 09:31")
	if got := titles(me.ID); len(got) != 0 {
		t.Fatalf("아침 9시 앞이나 한참 뒤에는 보내지 않는다: %v", got)
	}
	sendAt("2026-04-08 09:00")
	sendAt("2026-04-08 09:01")
	if got, want := titles(me.ID), []string{"내일은 테스트 생일이에요", "오늘은 100일이에요"}; !slices.Equal(got, want) {
		t.Fatalf("got %v, want %v", got, want)
	}
	if got, want := titles(partner.ID), []string{"오늘은 100일이에요"}; !slices.Equal(got, want) {
		t.Fatalf("생일인 사람에게는 그 생일을 알리지 않는다: got %v, want %v", got, want)
	}
	var total int
	if err := a.DB.QueryRow(ctx, `select count(*) from inbox_items where kind = $1`, core.PushAnniversary).Scan(&total); err != nil || total != 3 {
		t.Fatalf("탈퇴를 신청한 커플에게는 보내지 않는다: %d %v", total, err)
	}

	// 생일을 하루 미루면 새 날짜로 다시 알린다.
	exec(`update users set birthday = '2000-04-10' where id = $1`, partner.ID)
	sendAt("2026-04-09 09:10")
	if got := titles(me.ID); len(got) != 3 || !slices.Contains(got[1:], "내일은 테스트 생일이에요") {
		t.Fatalf("날짜가 바뀐 생일은 다시 알려야 한다: %v", got)
	}
}
