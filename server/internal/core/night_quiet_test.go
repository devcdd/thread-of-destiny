package core_test

import (
	"context"
	"crypto/ecdsa"
	"crypto/elliptic"
	"crypto/rand"
	"crypto/x509"
	"encoding/pem"
	"net/http"
	"net/http/httptest"
	"strings"
	"sync/atomic"
	"testing"
	"time"

	"thread-of-destiny/server/internal/core"
	"thread-of-destiny/server/internal/testutil"
)

// pushCounter는 애플 대신 알림을 받아 세는 서버를 a에 붙인다.
func pushCounter(t *testing.T, a *core.App) *atomic.Int32 {
	t.Helper()
	var sent atomic.Int32
	srv := httptest.NewServer(http.HandlerFunc(func(http.ResponseWriter, *http.Request) { sent.Add(1) }))
	t.Cleanup(srv.Close)
	key, err := ecdsa.GenerateKey(elliptic.P256(), rand.Reader)
	if err != nil {
		t.Fatal(err)
	}
	der, err := x509.MarshalPKCS8PrivateKey(key)
	if err != nil {
		t.Fatal(err)
	}
	if a.APNS, err = core.NewTestAPNS(string(pem.EncodeToMemory(&pem.Block{Type: "PRIVATE KEY", Bytes: der})), srv.URL); err != nil {
		t.Fatal(err)
	}
	return &sent
}

func TestNightQuietLeavesOnlyInbox(t *testing.T) {
	a := testutil.NewDBApp(t)
	me, partner := testutil.NewTestCouple(t, a)
	sent := pushCounter(t, a)
	ctx := context.Background()
	exec := func(sql string, args ...any) {
		t.Helper()
		if _, err := a.DB.Exec(ctx, sql, args...); err != nil {
			t.Fatal(err)
		}
	}
	exec(`insert into device_tokens (token, user_id, environment) values ($1, $2, 'sandbox')`, strings.Repeat("ab", 32), partner.ID)
	setOn := func(on string) {
		t.Helper()
		r := httptest.NewRequest(http.MethodPut, "/api/me/night-quiet", strings.NewReader(`{"on":`+on+`}`))
		if err := a.HandlePutNightQuiet(httptest.NewRecorder(), r.WithContext(context.WithValue(r.Context(), core.CtxKey{}, partner))); err != nil {
			t.Fatal(err)
		}
	}
	at := func(clock string) {
		t.Helper()
		now, err := time.ParseInLocation("2006-01-02 15:04", "2026-12-23 "+clock, core.KST)
		if err != nil {
			t.Fatal(err)
		}
		a.Now = func() time.Time { return now }
	}
	// 그동안 보낸 푸시와 새로 남은 소식 수를 견준다.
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
	comment := core.PushNote{Kind: core.PushComment, Body: "댓글"}
	pet := core.PushNote{Kind: core.PushPet, Body: "배고파요"}

	at("03:00")
	a.NotifyPartner(me, comment)
	expect("켜기 전에는 밤에도 보낸다", 1, 1)

	setOn("true")
	reaches(false)
	a.NotifyPartner(me, comment)
	expect("밤에는 받은 소식에만 남긴다", 0, 1)
	a.NotifyUsers(ctx, []string{partner.ID}, pet)
	expect("소식에 남기지 않던 알림도 밤에는 받은 소식에 남긴다", 0, 1)
	a.NotifyUsersWithInbox(ctx, []string{partner.ID}, core.PushNote{Kind: core.PushGrant, Body: "지급"})
	expect("운영자 지급도 밤에는 받은 소식에만 남긴다", 0, 1)
	a.NotifyUsersWithInbox(ctx, []string{partner.ID}, core.PushNote{Kind: core.PushReminder, Body: "10분 뒤"})
	expect("일정 알림은 밤에도 보낸다", 1, 1)
	exec(`update users set push_muted = '{pet}' where id = $1`, partner.ID)
	a.NotifyUsers(ctx, []string{partner.ID}, pet)
	expect("끈 종류는 받은 소식에도 남기지 않는다", 0, 0)
	exec(`update users set push_muted = '{}' where id = $1`, partner.ID)

	at("07:59")
	reaches(false)
	at("08:00")
	reaches(true)
	a.NotifyPartner(me, comment)
	expect("아침 8시부터는 다시 보낸다", 1, 1)
	a.NotifyUsers(ctx, []string{partner.ID}, pet)
	expect("낮에는 소식에 남기지 않던 알림은 푸시만 보낸다", 1, 0)

	at("00:00")
	reaches(false)
	setOn("false")
	reaches(true)
	// FCM 키가 없는 서버는 Android 기기로 보내지 못한다.
	exec(`update device_tokens set environment = 'fcm' where user_id = $1`, partner.ID)
	reaches(false)

	exec(`update users set night_quiet = true, couple_id = null where id = $1`, partner.ID)
	a.NotifyUsers(ctx, []string{partner.ID}, core.PushNote{Kind: core.PushCouple, Body: "연결이 끊겼어요"})
	expect("연결이 끊긴 사람에게는 밤에도 소식을 남기지 않는다", 0, 0)
}
