package admin

import (
	"context"
	"encoding/json"
	"errors"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"thread-of-destiny/server/internal/core"
	"thread-of-destiny/server/internal/gifts"
	"thread-of-destiny/server/internal/httpx"
)

func TestIsAdmin(t *testing.T) {
	a := &Service{App: &core.App{Cfg: core.Config{AdminUserIDs: []string{"admin-id"}}}}
	if !a.IsAdmin(core.User{ID: "admin-id"}) || a.IsAdmin(core.User{ID: "other"}) {
		t.Fatal("운영에서는 ADMIN_USER_IDS에 든 사람만 관리자다")
	}
	a.Cfg.DevLogin = true
	if !a.IsAdmin(core.User{ID: "other"}) {
		t.Fatal("개발 서버에서는 누구나 관리자다")
	}
}

func TestCheckPassGrant(t *testing.T) {
	for _, amount := range []int{0, maxPassGrant + 1, -maxPassGrant - 1} {
		if _, err := checkPassGrant(amount, "이벤트"); err == nil {
			t.Errorf("%d장은 거절해야 한다", amount)
		}
	}
	if _, err := checkPassGrant(3, "  "); err == nil {
		t.Error("사유 없이 주면 거절해야 한다")
	}
	if reason, err := checkPassGrant(-2, " 잘못 줌 "); err != nil || reason != "잘못 줌" {
		t.Errorf("거두기도 받아야 한다: %q %v", reason, err)
	}
}

func TestCleanPatchNoteItems(t *testing.T) {
	items, err := cleanPatchNoteItems([]string{" 첫째 ", "", "  ", "둘째"})
	if err != nil || len(items) != 2 || items[0] != "첫째" || items[1] != "둘째" {
		t.Fatalf("빈 줄을 버리고 공백을 지워야 한다: %q %v", items, err)
	}
	if _, err := cleanPatchNoteItems([]string{" ", ""}); err == nil {
		t.Error("내용이 없으면 거절해야 한다")
	}
	if _, err := cleanPatchNoteItems([]string{strings.Repeat("가", maxPatchNoteItemRunes+1)}); err == nil {
		t.Error("너무 긴 줄은 거절해야 한다")
	}
}

func TestGrantMessages(t *testing.T) {
	if got := gifts.PointsGrantMessage(30); got != "운명의 실 운영자가 실타래 30개를 지급했어요!" {
		t.Errorf("pointsGrantMessage = %q", got)
	}
	if got := passGrantMessage(2); got != "운명의 실 운영자가 지난 날짜 쓰기 이용권 2장을 지급했어요!" {
		t.Errorf("passGrantMessage = %q", got)
	}
}

func TestPushStatsRecord(t *testing.T) {
	var s core.PushStats
	s.Record(nil)
	s.Record(core.ErrDeviceGone)
	s.Record(errors.New("APNs 500"))
	got := s.Snapshot()
	if got.Sent != 1 || got.Gone != 1 || got.Failed != 1 || got.LastError != "APNs 500" || got.LastErrorAt == nil {
		t.Fatalf("보낸 것, 사라진 기기, 실패를 나눠 세야 한다: %+v", got)
	}
}

func TestPatchNotesSeedParses(t *testing.T) {
	var notes []patchNote
	if err := json.Unmarshal(patchNotesSeed, &notes); err != nil || len(notes) == 0 {
		t.Fatalf("시드 패치노트를 읽지 못했다: %v", err)
	}
	for _, n := range notes {
		if _, err := core.ParseDay(n.Day); err != nil {
			t.Errorf("%s: %v", n.Day, err)
		}
		if _, err := cleanPatchNoteItems(n.Items); err != nil {
			t.Errorf("%s: %v", n.Day, err)
		}
	}
}

func TestAdminUsersShowsSamePointsAsUser(t *testing.T) {
	a := newDBApp(t)
	ctx := context.Background()
	giver, other := newTestUser(t, a), newTestUser(t, a)
	if _, err := a.DB.Exec(ctx, `insert into point_grants (user_id, amount, reason) values ($1, 500, 'admin'), ($2, 70, 'admin')`, giver.ID, other.ID); err != nil {
		t.Fatal(err)
	}
	if _, err := a.DB.Exec(ctx, `insert into gifts (from_user_id, to_user_id, kind, price) values ($1, $2, 'flower', 120)`, giver.ID, other.ID); err != nil {
		t.Fatal(err)
	}
	rec := httptest.NewRecorder()
	httpx.Handler(a.HandleAdminUsers).ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/api/admin/users", nil))
	var users []adminUser
	if err := json.Unmarshal(rec.Body.Bytes(), &users); err != nil {
		t.Fatalf("%d %s: %v", rec.Code, rec.Body, err)
	}
	got := map[string]int{}
	for _, u := range users {
		got[u.ID] = u.Points
	}
	for _, u := range []core.User{giver, other} {
		want, err := core.PointsOf(ctx, a.DB, u.ID)
		if err != nil {
			t.Fatal(err)
		}
		if got[u.ID] != want {
			t.Fatalf("어드민 목록의 실타래(%d)가 본인이 보는 실타래(%d)와 달라요", got[u.ID], want)
		}
	}
	if got[giver.ID] != 380 || got[other.ID] != 70 {
		t.Fatalf("실타래는 380개와 70개여야 합니다: %v", got)
	}
}
