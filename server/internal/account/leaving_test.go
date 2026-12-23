package account

import (
	"context"
	"encoding/json"
	"net/http"
	"slices"
	"testing"
	"time"

	"thread-of-destiny/server/internal/core"
)

func hasUser(t *testing.T, a *Service, id string) bool {
	t.Helper()
	return countRows(t, a, `select count(*) from users where id::text = $1`, id) == 1
}

// 상대가 없는 사람도 탈퇴할 수 있어야 한다. 초대 화면에서 신청한다.
func TestSoloAccountDeletion(t *testing.T) {
	a := newDBApp(t)
	ctx := context.Background()
	solo, other := newTestUser(t, a), newTestUser(t, a)
	session, err := a.issueSession(ctx, solo, nil)
	if err != nil {
		t.Fatal(err)
	}
	if rec := call(a.HandleCreateInvite, solo, http.MethodPost, `{"startedOn":"`+core.FormatDay(core.DayOf(time.Now()))+`"}`); rec.Code != http.StatusCreated {
		t.Fatalf("초대 만들기 = %d %s", rec.Code, rec.Body)
	}

	if rec := call(a.HandleDeleteMe, solo, http.MethodDelete, ""); rec.Code != http.StatusNoContent {
		t.Fatalf("탈퇴 신청 = %d %s", rec.Code, rec.Body)
	}
	wantRejected(t, a, "탈퇴를 신청한 계정의 토큰", session.RefreshToken)
	if n := countRows(t, a, `select count(*) from invites where inviter_id::text = $1`, solo.ID); n != 0 {
		t.Errorf("신청한 사람의 초대가 %d개 남았다", n)
	}

	if err := a.PurgeLeftAccounts(ctx); err != nil {
		t.Fatal(err)
	}
	if !hasUser(t, a, solo.ID) {
		t.Fatal("30일이 지나기 전에 지웠다")
	}

	mustExec(t, a, `update users set deletion_requested_at = now() - make_interval(days => $2, mins => 1) where id::text = $1`, solo.ID, core.AccountGraceDays)
	if err := a.PurgeLeftAccounts(ctx); err != nil {
		t.Fatal(err)
	}
	if hasUser(t, a, solo.ID) {
		t.Error("30일이 지났는데 계정이 남았다")
	}
	if !hasUser(t, a, other.ID) {
		t.Error("다른 사람의 계정까지 지웠다")
	}
}

func TestSoloAccountRestore(t *testing.T) {
	a := newDBApp(t)
	solo := newTestUser(t, a)
	call(a.HandleDeleteMe, solo, http.MethodDelete, "")
	if rec := call(a.HandleRestoreMe, solo, http.MethodPost, ""); rec.Code != http.StatusOK {
		t.Fatalf("되돌리기 = %d %s", rec.Code, rec.Body)
	}
	got, err := a.GetUser(context.Background(), solo.ID)
	if err != nil || got.LeavingOn != nil {
		t.Errorf("되돌린 뒤 leavingOn = %v, %v", got.LeavingOn, err)
	}
}

// inboxOf는 userID의 받은 소식 가운데 연결 소식의 제목을 온 순서대로 돌려준다. 화면이 읽는 GET /api/inbox로 본다.
func inboxOf(t *testing.T, a *Service, userID string) []string {
	t.Helper()
	a.Notifying.Wait()
	u, err := a.GetUser(context.Background(), userID)
	if err != nil {
		t.Fatal(err)
	}
	var res struct {
		Items []struct{ Kind, Title string }
	}
	rec := call(a.HandleGetInbox, u, http.MethodGet, "")
	if err := json.Unmarshal(rec.Body.Bytes(), &res); err != nil {
		t.Fatalf("받은 소식 = %d %s", rec.Code, rec.Body)
	}
	titles := []string{}
	for _, item := range res.Items {
		if item.Kind == core.PushCouple {
			titles = append([]string{item.Title}, titles...)
		}
	}
	return titles
}

func wantInbox(t *testing.T, a *Service, userID string, want ...string) {
	t.Helper()
	if got := inboxOf(t, a, userID); !slices.Equal(got, want) {
		t.Fatalf("받은 연결 소식 = %q, want %q", got, want)
	}
}

// 상대는 탈퇴를 신청한 것과 취소한 것을 안다. 살금살금 모드여도 알린다.
func TestLeavingTellsPartner(t *testing.T) {
	a := newDBApp(t)
	ctx := context.Background()
	leaver, stay := newTestCouple(t, a)
	mustExec(t, a, `update users set nickname = '서연', quiet_mode = true where id::text = $1`, leaver.ID)

	if rec := call(a.HandleDeleteMe, leaver, http.MethodDelete, ""); rec.Code != http.StatusNoContent {
		t.Fatalf("탈퇴 신청 = %d %s", rec.Code, rec.Body)
	}
	wantInbox(t, a, stay.ID, "서연님이 탈퇴를 신청했어요")

	leaver, err := a.GetUser(ctx, leaver.ID)
	if err != nil {
		t.Fatal(err)
	}
	call(a.HandleRestoreMe, leaver, http.MethodPost, "")
	wantInbox(t, a, stay.ID, "서연님이 탈퇴를 신청했어요", "서연님이 탈퇴를 취소했어요")
	wantInbox(t, a, leaver.ID)

	// 신청하지 않은 사람이 되돌리기를 불러도 상대에게 소식이 가지 않는다.
	if leaver, err = a.GetUser(ctx, leaver.ID); err != nil {
		t.Fatal(err)
	}
	call(a.HandleRestoreMe, leaver, http.MethodPost, "")
	wantInbox(t, a, stay.ID, "서연님이 탈퇴를 신청했어요", "서연님이 탈퇴를 취소했어요")
}

func TestWarnLeavingOnce(t *testing.T) {
	a := newDBApp(t)
	ctx := context.Background()
	leaver, stay := newTestCouple(t, a)
	solo := newTestUser(t, a)
	now := time.Date(2026, 12, 23, 12, 0, 0, 0, core.KST)
	a.Now = func() time.Time { return now }
	request := func(ago time.Duration) {
		t.Helper()
		mustExec(t, a, `update users set deletion_requested_at = $2 where id::text = any($1)`, []string{leaver.ID, solo.ID}, now.Add(-ago))
	}
	warn := func() {
		t.Helper()
		if err := a.WarnLeaving(ctx); err != nil {
			t.Fatal(err)
		}
	}
	const day = 24 * time.Hour

	request(23*day - time.Minute)
	warn()
	wantInbox(t, a, stay.ID)

	now = now.Add(time.Hour)
	warn()
	wantInbox(t, a, stay.ID, "7일 뒤에 우리 둘의 기록이 지워져요")

	// 서버가 다시 떠서 또 돌아도 한 번만 간다.
	now = now.Add(2 * day)
	warn()
	wantInbox(t, a, stay.ID, "7일 뒤에 우리 둘의 기록이 지워져요")

	// 되돌렸다가 다시 신청하면 새로 알린다.
	request(23 * day)
	mustExec(t, a, `update users set deletion_warned_at = $2 where id::text = $1`, leaver.ID, now.Add(-24*day))
	warn()
	wantInbox(t, a, stay.ID, "7일 뒤에 우리 둘의 기록이 지워져요", "7일 뒤에 우리 둘의 기록이 지워져요")

	// 이미 지울 때가 지났으면 곧 지워지므로 알리지 않는다.
	request(31 * day)
	mustExec(t, a, `update users set deletion_warned_at = null where id::text = $1`, leaver.ID)
	warn()
	if n := len(inboxOf(t, a, stay.ID)); n != 2 {
		t.Errorf("지울 때가 지난 신청을 알렸다: %d건", n)
	}
}

func TestCoupleNoteCannotBeMuted(t *testing.T) {
	if _, err := core.CleanPushKinds([]string{core.PushCouple}); err == nil {
		t.Error("연결 소식은 설정에서 끌 수 없어야 한다")
	}
}
