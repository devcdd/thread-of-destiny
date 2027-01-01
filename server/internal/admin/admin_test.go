package admin

import (
	"context"
	"encoding/json"
	"errors"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"thread-of-destiny/server/internal/core"
	"thread-of-destiny/server/internal/gifts"
	"thread-of-destiny/server/internal/httpx"
	"thread-of-destiny/server/internal/testutil"
)

func TestIsAdmin(t *testing.T) {
	a := &Service{App: &core.App{Cfg: core.Config{AdminUserIDs: []string{"admin-id"}}}}
	if !a.IsAdmin(core.User{ID: "admin-id"}) || a.IsAdmin(core.User{ID: "other"}) {
		t.Fatal("운영에서는 ADMIN_USER_IDS에 든 사람만 관리자다")
	}
	male, female := "male", "female"
	if a.IsAdmin(core.User{ID: "other", DevKey: &male}) {
		t.Fatal("개발 로그인을 끄면 더미 사용자도 관리자가 아니다")
	}
	a.Cfg.DevLogin = true
	if !a.IsAdmin(core.User{ID: "other", DevKey: &male}) || a.IsAdmin(core.User{ID: "other", DevKey: &female}) || a.IsAdmin(core.User{ID: "other"}) {
		t.Fatal("개발 서버에서는 남자 더미 사용자만 관리자다")
	}
	if !a.IsAdmin(core.User{ID: "admin-id"}) {
		t.Fatal("개발 서버에서도 ADMIN_USER_IDS에 든 사람은 관리자다")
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

func TestAdminSetPremium(t *testing.T) {
	a := newDBApp(t)
	ctx := context.Background()
	admin, target := newTestUser(t, a), newTestUser(t, a)
	set := func(body string) int {
		req := httptest.NewRequest(http.MethodPut, "/api/admin/users/"+target.ID+"/premium", strings.NewReader(body))
		req.SetPathValue("id", target.ID)
		rec := httptest.NewRecorder()
		httpx.Handler(a.HandleAdminSetPremium).ServeHTTP(rec, req.WithContext(context.WithValue(req.Context(), core.CtxKey{}, admin)))
		return rec.Code
	}
	since := func() *time.Time {
		var at *time.Time
		if err := a.DB.QueryRow(ctx, `select premium_since from users where id = $1`, target.ID).Scan(&at); err != nil {
			t.Fatal(err)
		}
		return at
	}

	for _, body := range []string{`{"level":"gold"}`, `{"level":null}`, `{}`} {
		if code := set(body); code != http.StatusBadRequest {
			t.Fatalf("없는 등급은 400이어야 합니다(%s): %d", body, code)
		}
	}
	if code := set(`{"level":"super"}`); code != http.StatusNoContent {
		t.Fatalf("슈퍼 프리미엄 지정: %d", code)
	}
	u, err := a.GetUser(ctx, target.ID)
	if err != nil {
		t.Fatal(err)
	}
	if !u.PremiumLevel.AtLeast(core.LevelSuper) || !u.PremiumLevel.AtLeast(core.LevelPremium) {
		t.Fatalf("슈퍼 프리미엄은 프리미엄 기능도 써야 합니다: %v", u.PremiumLevel)
	}
	first := since()
	set(`{"level":"super"}`)
	if again := since(); again == nil || !again.Equal(*first) {
		t.Fatalf("같은 등급을 다시 정하면 바꾼 때를 지켜야 합니다: %v → %v", first, again)
	}

	set(`{"level":"premium"}`)
	if u, _ = a.GetUser(ctx, target.ID); !u.PremiumLevel.AtLeast(core.LevelPremium) || u.PremiumLevel.AtLeast(core.LevelSuper) {
		t.Fatalf("프리미엄은 슈퍼 프리미엄 기능을 쓰지 못해야 합니다: %v", u.PremiumLevel)
	}

	set(`{"level":"general"}`)
	if u, _ = a.GetUser(ctx, target.ID); u.PremiumLevel != core.LevelGeneral || since() != nil {
		t.Fatalf("일반으로 돌리면 바꾼 때가 비어야 합니다: %v", u.PremiumLevel)
	}

	req := httptest.NewRequest(http.MethodPut, "/api/admin/users/00000000-0000-0000-0000-000000000000/premium", strings.NewReader(`{"level":"premium"}`))
	req.SetPathValue("id", "00000000-0000-0000-0000-000000000000")
	rec := httptest.NewRecorder()
	httpx.Handler(a.HandleAdminSetPremium).ServeHTTP(rec, req.WithContext(context.WithValue(req.Context(), core.CtxKey{}, admin)))
	if rec.Code != http.StatusNotFound {
		t.Fatalf("없는 사용자는 404여야 합니다: %d", rec.Code)
	}
}

func TestAdminUnlinkResetsPets(t *testing.T) {
	a := newDBApp(t)
	ctx := context.Background()
	admin := newTestUser(t, a)
	one, other := newTestCouple(t, a)
	for _, pair := range [][2]core.User{{one, other}, {other, one}} {
		owner, caretaker := pair[0], pair[1]
		if _, err := a.DB.Exec(ctx, `update users set character = '{"hat":["cap","#e8695a"]}', pet_gender = 'female', pet_name = '콩' where id = $1`, owner.ID); err != nil {
			t.Fatal(err)
		}
		if _, err := a.DB.Exec(ctx, `insert into character_items (user_id, bought_by, item, price) values ($1, $2, 'hat:cap', 150)`, owner.ID, caretaker.ID); err != nil {
			t.Fatal(err)
		}
		if _, err := a.DB.Exec(ctx, `insert into pet_cares (from_user_id, to_user_id, action, xp) values ($2, $1, 'feed', 100)`, owner.ID, caretaker.ID); err != nil {
			t.Fatal(err)
		}
		if _, err := a.DB.Exec(ctx, `with granted as (insert into point_grants (user_id, amount, reason) values ($2, 500, 'level') returning id)
			insert into pet_level_rewards (pet_id, level, claimed_by, grant_id) select $1, 2, $2, id from granted`, owner.ID, caretaker.ID); err != nil {
			t.Fatal(err)
		}
	}

	req := httptest.NewRequest(http.MethodPost, "/api/admin/couples/"+*one.CoupleID+"/unlink", nil)
	req.SetPathValue("id", *one.CoupleID)
	rec := httptest.NewRecorder()
	httpx.Handler(a.HandleAdminUnlink).ServeHTTP(rec, req.WithContext(context.WithValue(req.Context(), core.CtxKey{}, admin)))
	if rec.Code != http.StatusNoContent {
		t.Fatalf("%d %s", rec.Code, rec.Body)
	}

	for _, u := range []core.User{one, other} {
		var left int
		var linked bool
		if err := a.DB.QueryRow(ctx, `select couple_id is not null,
			(select count(*) from users where id = $1 and (character is not null or pet_gender is not null or pet_name is not null))
			+ (select count(*) from character_items where user_id = $1)
			+ (select count(*) from pet_cares where to_user_id = $1)
			+ (select count(*) from pet_level_rewards where pet_id = $1) from users where id = $1`, u.ID).Scan(&linked, &left); err != nil {
			t.Fatal(err)
		}
		if linked || left != 0 {
			t.Fatalf("연결을 끊으면 두 사람 모두 연인 키우기를 처음부터 다시 시작해야 합니다: linked=%v left=%d", linked, left)
		}
		points, err := core.PointsOf(ctx, a.DB, u.ID)
		if err != nil {
			t.Fatal(err)
		}
		if points != 350 {
			t.Fatalf("받은 레벨 보상은 남고 쓴 옷값은 되살아나지 않아야 합니다: %d", points)
		}
	}
}

func TestAdminUnlinkLocksCoupleInOrder(t *testing.T) {
	a := newDBApp(t)
	admin := newTestUser(t, a)
	first, second := newTestCouple(t, a)
	if second.ID < first.ID {
		first, second = second, first
	}
	// 고친 행은 표의 뒤로 가서, 차례를 정하지 않고 읽으면 id가 큰 사람부터 나온다.
	if _, err := a.DB.Exec(context.Background(), `update users set nickname = nickname where id = $1`, first.ID); err != nil {
		t.Fatal(err)
	}
	testutil.WhileLockingCouple(t, a.App, first, second, func() {
		req := httptest.NewRequest(http.MethodPost, "/", nil)
		req.SetPathValue("id", *first.CoupleID)
		rec := httptest.NewRecorder()
		httpx.Handler(a.HandleAdminUnlink).ServeHTTP(rec, req.WithContext(context.WithValue(req.Context(), core.CtxKey{}, admin)))
		if rec.Code != http.StatusNoContent {
			t.Errorf("%d %s", rec.Code, rec.Body)
		}
	})
}
