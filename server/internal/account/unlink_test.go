package account

import (
	"context"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"thread-of-destiny/server/internal/core"
	"thread-of-destiny/server/internal/httpx"
	"thread-of-destiny/server/internal/ratelimit"
)

// newUnlinkCouple은 막 이어진 서연과 도윤을 만든다.
func newUnlinkCouple(t *testing.T, a *Service) (seoyeon, doyoon core.User) {
	t.Helper()
	seoyeon, doyoon = newTestCouple(t, a)
	mustExec(t, a, `update users set nickname = case id::text when $1 then '서연' else '도윤' end where id::text in ($1, $2)`, seoyeon.ID, doyoon.ID)
	return freshUser(t, a, seoyeon.ID), freshUser(t, a, doyoon.ID)
}

func freshUser(t *testing.T, a *Service, id string) core.User {
	t.Helper()
	u, err := a.GetUser(context.Background(), id)
	if err != nil {
		t.Fatal(err)
	}
	return u
}

func wantStatus(t *testing.T, what string, rec *httptest.ResponseRecorder, want int) {
	t.Helper()
	if rec.Code != want {
		t.Fatalf("%s = %d %s, want %d", what, rec.Code, rec.Body, want)
	}
}

func isLinked(t *testing.T, a *Service, u core.User) bool {
	t.Helper()
	return freshUser(t, a, u.ID).CoupleID != nil
}

func TestUnlinkRequestAndCancel(t *testing.T) {
	a := newDBApp(t)
	now := time.Date(2026, 12, 23, 12, 0, 0, 0, core.KST)
	a.Now = func() time.Time { return now }
	seoyeon, doyoon := newUnlinkCouple(t, a)
	mustExec(t, a, `update users set quiet_mode = true where id::text = $1`, seoyeon.ID)
	want := func(u core.User, on string, mine bool) {
		t.Helper()
		if got := coupleOf(t, a, u.ID).Unlink; got == nil || got.On != on || got.Mine != mine {
			t.Fatalf("%s 화면의 연결 끊기 = %+v, want %s %v", u.Nickname, got, on, mine)
		}
	}

	wantStatus(t, "신청하지 않았는데 동의", call(a.HandleAgreeUnlink, doyoon, http.MethodPost, ""), http.StatusConflict)
	wantStatus(t, "신청", call(a.HandleRequestUnlink, seoyeon, http.MethodPost, ""), http.StatusNoContent)
	want(seoyeon, "2027-01-22", true)
	want(doyoon, "2027-01-22", false)
	wantInbox(t, a, doyoon.ID, "서연님이 연결 끊기를 신청했어요")
	wantInbox(t, a, seoyeon.ID)

	// 다시 신청해도 끊기는 날은 밀리지 않고 상대에게 또 알리지 않는다.
	now = now.Add(48 * time.Hour)
	wantStatus(t, "다시 신청", call(a.HandleRequestUnlink, seoyeon, http.MethodPost, ""), http.StatusNoContent)
	want(doyoon, "2027-01-22", false)
	wantInbox(t, a, doyoon.ID, "서연님이 연결 끊기를 신청했어요")

	wantStatus(t, "신청한 사람이 스스로 동의", call(a.HandleAgreeUnlink, seoyeon, http.MethodPost, ""), http.StatusForbidden)
	wantStatus(t, "상대가 취소", call(a.HandleCancelUnlink, doyoon, http.MethodDelete, ""), http.StatusForbidden)
	wantStatus(t, "상대도 신청", call(a.HandleRequestUnlink, doyoon, http.MethodPost, ""), http.StatusConflict)
	want(seoyeon, "2027-01-22", true)
	if !isLinked(t, a, seoyeon) || !isLinked(t, a, doyoon) {
		t.Fatal("동의하지 않았는데 연결이 끊겼다")
	}

	wantStatus(t, "취소", call(a.HandleCancelUnlink, seoyeon, http.MethodDelete, ""), http.StatusNoContent)
	for _, u := range []core.User{seoyeon, doyoon} {
		if got := coupleOf(t, a, u.ID).Unlink; got != nil {
			t.Fatalf("취소한 뒤 %s 화면의 연결 끊기 = %+v", u.Nickname, got)
		}
	}
	wantInbox(t, a, doyoon.ID, "서연님이 연결 끊기를 신청했어요", "서연님이 연결 끊기를 취소했어요")
	wantStatus(t, "취소한 뒤 동의", call(a.HandleAgreeUnlink, doyoon, http.MethodPost, ""), http.StatusConflict)
	wantStatus(t, "또 취소", call(a.HandleCancelUnlink, seoyeon, http.MethodDelete, ""), http.StatusNoContent)
	wantInbox(t, a, doyoon.ID, "서연님이 연결 끊기를 신청했어요", "서연님이 연결 끊기를 취소했어요")
	if !isLinked(t, a, doyoon) {
		t.Fatal("취소한 신청에 동의해서 연결이 끊겼다")
	}
}

func TestAgreeUnlink(t *testing.T) {
	a := newDBApp(t)
	seoyeon, doyoon := newUnlinkCouple(t, a)
	other, otherPartner := newTestCouple(t, a)
	for _, u := range []core.User{seoyeon, doyoon, other, otherPartner} {
		mustExec(t, a, `insert into entries (user_id, day, body) values ($1, current_date, '오늘 글')`, u.ID)
		mustExec(t, a, `insert into entry_drafts (user_id, day, body) values ($1, current_date - 1, '쓰다 만 글')`, u.ID)
		mustExec(t, a, `insert into draft_photos (user_id, day, width, height, bytes) values ($1, current_date - 1, 60, 40, 1)`, u.ID)
		mustExec(t, a, `insert into pokes (from_user_id) values ($1)`, u.ID)
	}
	recordsOf := func(users ...core.User) int {
		n := 0
		for _, u := range users {
			n += countRows(t, a, `select (select count(*) from entries where user_id = $1) + (select count(*) from entry_drafts where user_id = $1)
				+ (select count(*) from draft_photos where user_id = $1) + (select count(*) from pokes where from_user_id = $1)`, u.ID)
		}
		return n
	}

	for _, pair := range [][2]core.User{{seoyeon, doyoon}, {doyoon, seoyeon}, {other, otherPartner}} {
		mustExec(t, a, `insert into inbox_items (user_id, from_user_id, kind, body, path)
			values ($1, null, 'reminder', '일정 알림', '/'), ($1, $2, 'comment', '상대가 남긴 댓글', '/'), ($1, null, 'grant', '실타래 지급', '/')`, pair[0].ID, pair[1].ID)
		mustExec(t, a, `update users set returned_passes = 1 where id = $1`, pair[0].ID)
	}

	wantStatus(t, "신청", call(a.HandleRequestUnlink, seoyeon, http.MethodPost, ""), http.StatusNoContent)
	a.Notifying.Wait()
	// 다른 커플은 자기 커플에 신청한 것이 없어서 동의하거나 취소할 것이 없다.
	wantStatus(t, "다른 커플의 동의", call(a.HandleAgreeUnlink, other, http.MethodPost, ""), http.StatusConflict)
	wantStatus(t, "다른 커플의 취소", call(a.HandleCancelUnlink, otherPartner, http.MethodDelete, ""), http.StatusNoContent)
	if !isLinked(t, a, seoyeon) || coupleOf(t, a, seoyeon.ID).Unlink == nil {
		t.Fatal("다른 커플이 우리 신청을 바꿨다")
	}

	wantStatus(t, "동의", call(a.HandleAgreeUnlink, doyoon, http.MethodPost, ""), http.StatusNoContent)
	a.Notifying.Wait()
	today := core.FormatDay(core.DayOf(time.Now()))
	for _, u := range []core.User{seoyeon, doyoon} {
		got := freshUser(t, a, u.ID)
		if got.CoupleID != nil || got.PartnerLeftOn == nil || *got.PartnerLeftOn != today {
			t.Errorf("끊은 뒤 %s = 커플 %v, 끊긴 날 %v", u.Nickname, got.CoupleID, got.PartnerLeftOn)
		}
		if n := countRows(t, a, `select count(*) from inbox_items where user_id = $1 and kind <> 'grant'`, u.ID); n != 0 {
			t.Errorf("%s의 받은 소식에 예전 상대와의 소식이 %d개 남았다", u.Nickname, n)
		}
		if n := countRows(t, a, `select count(*) from inbox_items where user_id = $1 and kind = 'grant'`, u.ID); n != 1 {
			t.Errorf("%s의 받은 소식에 운영자가 준 소식이 %d개 남았다", u.Nickname, n)
		}
		if n := countRows(t, a, `select returned_passes from users where id = $1`, u.ID); n != 0 {
			t.Errorf("%s에게 지운 글에서 돌아온 이용권이 %d장 남았다", u.Nickname, n)
		}
	}
	if n := recordsOf(seoyeon, doyoon); n != 0 {
		t.Errorf("끊은 뒤 둘의 기록이 %d개 남았다", n)
	}
	if n := recordsOf(other, otherPartner); n != 8 || !isLinked(t, a, other) || !isLinked(t, a, otherPartner) {
		t.Errorf("다른 커플의 기록 = %d개, want 8개", n)
	}
	if n := countRows(t, a, `select count(*) from inbox_items where user_id = $1`, other.ID); n != 3 {
		t.Errorf("다른 커플의 받은 소식 = %d개, want 3개", n)
	}
	// 끊기 전에 받은 로그인으로 한 번 더 눌러도 새로 지울 것이 없다.
	wantStatus(t, "끊은 뒤 또 동의", call(a.HandleAgreeUnlink, doyoon, http.MethodPost, ""), http.StatusConflict)

	// 두 사람 모두 새 상대와 이어지고, 이어진 화면도 다시 뜬다.
	for _, u := range []core.User{seoyeon, doyoon} {
		next := newTestUser(t, a)
		if status := accept(a, next, invite(t, a, freshUser(t, a, u.ID), "2026-02-01")); status != http.StatusNoContent {
			t.Fatalf("%s가 새 상대와 이어지기 = %d", u.Nickname, status)
		}
		if c := coupleOf(t, a, u.ID); !c.JustLinked || c.StartedOn != "2026-02-01" || c.HasWritten || c.Unlink != nil {
			t.Errorf("새 상대와 이어진 %s의 커플 정보 = %+v", u.Nickname, c)
		}
		if got := freshUser(t, a, u.ID).PartnerLeftOn; got != nil {
			t.Errorf("새 상대와 이어졌는데 끊긴 날이 남았다: %s", *got)
		}
	}
}

func TestCutDueLinks(t *testing.T) {
	a := newDBApp(t)
	ctx := context.Background()
	now := time.Date(2026, 12, 23, 12, 0, 0, 0, core.KST)
	a.Now = func() time.Time { return now }
	seoyeon, doyoon := newUnlinkCouple(t, a)
	canceled, _ := newTestCouple(t, a)
	calm, _ := newTestCouple(t, a)
	for _, u := range []core.User{seoyeon, canceled} {
		wantStatus(t, "신청", call(a.HandleRequestUnlink, u, http.MethodPost, ""), http.StatusNoContent)
	}
	wantStatus(t, "취소", call(a.HandleCancelUnlink, canceled, http.MethodDelete, ""), http.StatusNoContent)
	a.Notifying.Wait()
	cut := func() {
		t.Helper()
		if err := a.CutDueLinks(ctx); err != nil {
			t.Fatal(err)
		}
	}

	now = now.Add(core.AccountGraceDays*24*time.Hour - time.Minute)
	cut()
	if !isLinked(t, a, seoyeon) {
		t.Fatal("30일이 지나기 전에 끊었다")
	}
	now = now.Add(time.Minute)
	cut()
	if isLinked(t, a, seoyeon) || isLinked(t, a, doyoon) || !hasUser(t, a, seoyeon.ID) || !hasUser(t, a, doyoon.ID) {
		t.Error("30일이 지나면 연결만 끊고 두 계정은 남겨야 한다")
	}
	if !isLinked(t, a, canceled) || !isLinked(t, a, calm) {
		t.Error("신청하지 않았거나 취소한 커플까지 끊었다")
	}
	cut()
}

func TestWarnUnlinkingOnce(t *testing.T) {
	a := newDBApp(t)
	ctx := context.Background()
	now := time.Date(2026, 12, 23, 12, 0, 0, 0, core.KST)
	a.Now = func() time.Time { return now }
	seoyeon, doyoon := newUnlinkCouple(t, a)
	wantStatus(t, "신청", call(a.HandleRequestUnlink, seoyeon, http.MethodPost, ""), http.StatusNoContent)
	const requested, soon = "서연님이 연결 끊기를 신청했어요", "7일 뒤에 연결이 끊겨요"
	warn := func() {
		t.Helper()
		if err := a.WarnUnlinking(ctx); err != nil {
			t.Fatal(err)
		}
	}
	pass := func(d time.Duration) {
		a.Notifying.Wait() // 뒤에서 도는 알림도 a.Now를 읽는다
		now = now.Add(d)
	}
	const day = 24 * time.Hour

	pass(23*day - time.Minute)
	warn()
	wantInbox(t, a, doyoon.ID, requested)
	pass(time.Hour)
	warn()
	wantInbox(t, a, doyoon.ID, requested, soon)
	wantInbox(t, a, seoyeon.ID, soon)
	if n := countRows(t, a, `select count(*) from inbox_items where user_id = $1 and body like '%취소할 수 있어요.'`, doyoon.ID); n != 0 {
		t.Error("취소할 수 없는 상대에게 취소할 수 있다고 적었다")
	}

	// 서버가 다시 떠서 또 돌아도 한 번만 간다.
	pass(2 * day)
	warn()
	wantInbox(t, a, seoyeon.ID, soon)

	// 취소했다가 다시 신청하면 그 날짜로 새로 알린다.
	wantStatus(t, "취소", call(a.HandleCancelUnlink, seoyeon, http.MethodDelete, ""), http.StatusNoContent)
	warn()
	pass(time.Hour)
	wantStatus(t, "다시 신청", call(a.HandleRequestUnlink, seoyeon, http.MethodPost, ""), http.StatusNoContent)
	pass(23 * day)
	warn()
	wantInbox(t, a, seoyeon.ID, soon, soon)
}

// 탈퇴와 연결 끊기를 둘 다 신청하면 먼저 오는 날에 기록이 지워지고, 알림에도 그날이 적힌다.
func TestUnlinkWithLeaving(t *testing.T) {
	a := newDBApp(t)
	ctx := context.Background()
	now := time.Now().Truncate(time.Second)
	a.Now = func() time.Time { return now }

	leaver, stay := newUnlinkCouple(t, a)
	wantStatus(t, "탈퇴 신청", call(a.HandleDeleteMe, leaver, http.MethodDelete, ""), http.StatusNoContent)
	rec := call(a.HandleRequestUnlink, stay, http.MethodPost, "")
	wantStatus(t, "상대가 탈퇴를 신청한 뒤 연결 끊기 신청", rec, http.StatusConflict)
	leavingDay := monthDay(unlinkDayOf(now))
	if !strings.Contains(rec.Body.String(), leavingDay) {
		t.Errorf("이미 끊길 날이 정해졌다고 알려야 한다: %s", rec.Body)
	}
	if coupleOf(t, a, stay.ID).Unlink != nil {
		t.Error("탈퇴로 끊길 커플에 연결 끊기까지 적었다")
	}

	seoyeon, doyoon := newUnlinkCouple(t, a)
	wantStatus(t, "연결 끊기 신청", call(a.HandleRequestUnlink, seoyeon, http.MethodPost, ""), http.StatusNoContent)
	// 받은 소식은 요청이 끝난 뒤 따로 남겨서, 기다리지 않으면 다음 요청의 소식이 먼저 남을 수 있다.
	a.Notifying.Wait()
	mustExec(t, a, `update couples set unlink_requested_at = $2 where id = $1`, *seoyeon.CoupleID, now.AddDate(0, 0, -25))
	wantStatus(t, "이어서 탈퇴 신청", call(a.HandleDeleteMe, seoyeon, http.MethodDelete, ""), http.StatusNoContent)
	wantInbox(t, a, doyoon.ID, "서연님이 연결 끊기를 신청했어요", "서연님이 탈퇴를 신청했어요")
	cutDay := monthDay(unlinkDayOf(now.AddDate(0, 0, -25)))
	if n := countRows(t, a, `select count(*) from inbox_items where user_id = $1 and title = '서연님이 탈퇴를 신청했어요' and body like '%' || $2 || '%'`, doyoon.ID, cutDay); n != 1 {
		t.Errorf("탈퇴 소식에 먼저 오는 날(%s)을 적지 않았다", cutDay)
	}

	// 지워지기 7일 전 알림도 먼저 오는 연결 끊기 쪽만 간다.
	mustExec(t, a, `update users set deletion_requested_at = $2 where id::text = $1`, seoyeon.ID, now.AddDate(0, 0, -24))
	for _, warn := range []func(context.Context) error{a.WarnLeaving, a.WarnUnlinking} {
		if err := warn(ctx); err != nil {
			t.Fatal(err)
		}
	}
	wantInbox(t, a, doyoon.ID, "서연님이 연결 끊기를 신청했어요", "서연님이 탈퇴를 신청했어요", "5일 뒤에 연결이 끊겨요")

	// 연결을 먼저 끊은 뒤 탈퇴한 사람의 계정만 지운다.
	now = now.AddDate(0, 0, 5)
	if err := a.CutDueLinks(ctx); err != nil {
		t.Fatal(err)
	}
	if isLinked(t, a, doyoon) || !hasUser(t, a, seoyeon.ID) {
		t.Fatal("연결 끊기가 탈퇴 정리보다 먼저 와야 한다")
	}
	next := newTestUser(t, a)
	if status := accept(a, next, invite(t, a, freshUser(t, a, doyoon.ID), "2026-02-01")); status != http.StatusNoContent {
		t.Fatalf("새 상대와 이어지기 = %d", status)
	}
	mustExec(t, a, `insert into entries (user_id, day, body) values ($1, current_date, '새 상대에게 쓴 글')`, doyoon.ID)
	if done, err := a.PurgeUser(ctx, seoyeon.ID, true); err != nil || !done {
		t.Fatalf("탈퇴 정리 = %v, %v", done, err)
	}
	if !isLinked(t, a, doyoon) || countRows(t, a, `select count(*) from entries where user_id = $1`, doyoon.ID) != 1 {
		t.Error("예전 상대의 탈퇴 정리가 새 상대와의 기록까지 지웠다")
	}
}

// 신청하고 취소하기를 되풀이해서 상대에게 알림을 쏟아 내지 못한다.
func TestUnlinkRequestLimit(t *testing.T) {
	a := newDBApp(t)
	a.UnlinkLimiter = ratelimit.New(2, time.Hour)
	seoyeon, _ := newUnlinkCouple(t, a)
	for range 2 {
		wantStatus(t, "신청", call(a.HandleRequestUnlink, seoyeon, http.MethodPost, ""), http.StatusNoContent)
		wantStatus(t, "이미 신청한 것을 다시 신청", call(a.HandleRequestUnlink, seoyeon, http.MethodPost, ""), http.StatusNoContent)
		wantStatus(t, "취소", call(a.HandleCancelUnlink, seoyeon, http.MethodDelete, ""), http.StatusNoContent)
	}
	wantStatus(t, "세 번째 신청", call(a.HandleRequestUnlink, seoyeon, http.MethodPost, ""), http.StatusTooManyRequests)
	if coupleOf(t, a, seoyeon.ID).Unlink != nil {
		t.Error("막은 신청이 남았다")
	}
}

// 상대가 없는 사람과 탈퇴를 신청한 사람은 신청, 취소, 동의를 하지 못한다.
func TestUnlinkNeedsPartner(t *testing.T) {
	a := newDBApp(t)
	solo := newTestUser(t, a)
	leaver, _ := newUnlinkCouple(t, a)
	mustExec(t, a, `update users set deletion_requested_at = now() where id::text = $1`, leaver.ID)
	for _, u := range []core.User{solo, leaver} {
		session, err := a.issueSession(context.Background(), u, nil)
		if err != nil {
			t.Fatal(err)
		}
		for name, h := range map[string]httpx.Handler{"신청": a.HandleRequestUnlink, "취소": a.HandleCancelUnlink, "동의": a.HandleAgreeUnlink} {
			r := httptest.NewRequest(http.MethodPost, "/", nil)
			r.Header.Set("Authorization", "Bearer "+session.AccessToken)
			rec := httptest.NewRecorder()
			a.RequireCouple(h).ServeHTTP(rec, r)
			wantStatus(t, name, rec, http.StatusForbidden)
		}
	}
}
