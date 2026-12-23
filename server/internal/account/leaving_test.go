package account

import (
	"context"
	"net/http"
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
