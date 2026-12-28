package core_test

import (
	"context"
	"strings"
	"testing"
	"time"

	"thread-of-destiny/server/internal/core"
	"thread-of-destiny/server/internal/testutil"
)

func TestWorkModeLeavesOnlyInbox(t *testing.T) {
	a := testutil.NewDBApp(t)
	me, partner := testutil.NewTestCouple(t, a)
	sent := pushCounter(t, a)
	ctx := context.Background()
	noon := time.Date(2026, 12, 28, 12, 0, 0, 0, core.KST)
	a.Now = func() time.Time { return noon }
	for userID, token := range map[string]string{me.ID: "cd", partner.ID: "ab"} {
		if _, err := a.DB.Exec(ctx, `insert into device_tokens (token, user_id, environment) values ($1, $2, 'sandbox')`, strings.Repeat(token, 32), userID); err != nil {
			t.Fatal(err)
		}
	}
	// 그동안 보낸 푸시와 partner에게 새로 남은 소식 수를 견준다.
	expect := func(why string, pushes, items int) {
		t.Helper()
		a.Notifying.Wait()
		var left int
		if err := a.DB.QueryRow(ctx, `with gone as (delete from inbox_items where user_id = $1 returning 1) select count(*) from gone`, partner.ID).Scan(&left); err != nil {
			t.Fatal(err)
		}
		if got := int(sent.Swap(0)); got != pushes || left != items {
			t.Errorf("%s: 푸시 %d, 소식 %d, want %d, %d", why, got, left, pushes, items)
		}
	}
	reaches := func(want bool) {
		t.Helper()
		if got, err := a.ReachesPartner(ctx, a.DB, me, core.PushGift); err != nil || got != want {
			t.Errorf("reaches = %v %v, want %v", got, err, want)
		}
	}
	chat := core.PushNote{Kind: core.PushChat, Title: "민지", Body: "어디야?"}
	pet := core.PushNote{Kind: core.PushPet, Body: "배고파요"}
	reminder := core.PushNote{Kind: core.PushReminder, Body: "10분 뒤"}

	a.Changes.Subscribe(*partner.CoupleID, "pc", partner.ID, false)
	reaches(true)
	a.NotifyPartner(me, chat)
	expect("업무모드가 아니면 앱을 열어 뒀어도 보낸다", 1, 1)

	a.Changes.Subscribe(*partner.CoupleID, "pc", partner.ID, true)
	reaches(false)
	a.NotifyPartner(me, chat)
	expect("업무모드에서는 받은 소식에만 남긴다", 0, 1)
	a.NotifyUsersWithInbox(ctx, []string{partner.ID}, reminder)
	expect("업무모드에서는 일정 알림도 보내지 않는다", 0, 1)
	a.NotifyUsers(ctx, []string{partner.ID}, pet)
	expect("소식에 남기지 않던 알림은 받은 소식에 남긴다", 0, 1)

	a.NotifyPartner(partner, chat)
	expect("상대에게 가는 알림은 그대로 보낸다", 1, 0)
	a.NotifyUsers(ctx, []string{me.ID}, pet)
	expect("업무모드가 아닌 사람에게는 그대로 보낸다", 1, 0)
}
