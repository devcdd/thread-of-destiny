package account

import (
	"context"
	"net/http"
	"net/http/httptest"
	"testing"

	"thread-of-destiny/server/internal/core"
	"thread-of-destiny/server/internal/httpx"
	"thread-of-destiny/server/internal/testutil"
)

const testWornCharacter = `{"hair":["bowl","#3a312b"],"hat":["cap","#e8695a"],"top":["tee","#ffffff"],"bottom":["shorts","#7f9ccb"]}`

// seedTestPet은 caretaker가 owner 캐릭터를 꾸미고 돌본 흔적을 넣는다. caretaker가 쓴 실타래는 650개다.
func seedTestPet(t *testing.T, a *Service, owner, caretaker core.User) {
	t.Helper()
	ctx := context.Background()
	if _, err := a.DB.Exec(ctx, `update users set character = $2, home = '{"furniture":["sofa"]}', home_items = '{"items":[{"name":"sofa","x":294,"y":301,"flip":false}],"base":["sofa"]}', pet_gender = 'male', pet_started_at = now(), pet_name = '콩', pet_mood = 'happy', pet_mood_at = now() where id = $1`,
		owner.ID, testWornCharacter); err != nil {
		t.Fatal(err)
	}
	for _, step := range []string{
		`insert into pet_alerts (user_id, gauge, sent_at) values ($1, 'energy', now())`,
		`insert into pet_daily_notes (user_id, kind, day) values ($1, 'ask-play', current_date)`,
		`insert into pet_makeovers (user_id, items, made_at) values ($1, '{hat:cap}', now())`,
		`insert into pet_mood_replies (user_id, mood_at, reply, created_at) values ($1, now(), 'hug', now())`,
	} {
		if _, err := a.DB.Exec(ctx, step, owner.ID); err != nil {
			t.Fatalf("%s: %v", step, err)
		}
	}
	for _, step := range []string{
		`insert into character_items (user_id, bought_by, item, price) values ($1, $2, 'hat:cap', 150)`,
		`insert into pet_gender_swaps (user_id, bought_by, gender, price) values ($1, $2, 'male', 100)`,
		`insert into pet_renames (user_id, renamed_by, name, price) values ($1, $2, '콩', 0), ($1, $2, '콩이', 100)`,
		`insert into gifts (from_user_id, to_user_id, kind, price, xp) values ($2, $1, 'candy', 300, 600)`,
		`insert into pet_cares (from_user_id, to_user_id, action, xp) values ($2, $1, 'feed', 100)`,
		`with granted as (insert into point_grants (user_id, amount, reason) values ($2, 100, 'level') returning id)
			insert into pet_level_rewards (pet_id, level, claimed_by, grant_id) select $1, 2, $2, id from granted`,
		`with granted as (insert into point_grants (user_id, amount, reason) values ($2, 50, 'badge') returning id), fed as (insert into pet_deeds (user_id, kind) values ($1, 'game'))
			insert into pet_badges (user_id, badge, tier, grant_id, claimed_at) select $2, 'feed', 1, id, now() from granted`,
	} {
		if _, err := a.DB.Exec(ctx, step, owner.ID, caretaker.ID); err != nil {
			t.Fatalf("%s: %v", step, err)
		}
	}
}

func testPoints(t *testing.T, a *Service, userID string) int {
	t.Helper()
	points, err := core.PointsOf(context.Background(), a.DB, userID)
	if err != nil {
		t.Fatal(err)
	}
	return points
}

// assertPetReset은 userID의 연인 키우기가 처음 상태인지 본다.
func assertPetReset(t *testing.T, a *Service, userID string) {
	t.Helper()
	var left int
	err := a.DB.QueryRow(context.Background(), `select
		(select count(*) from users where id = $1 and (character is not null or home is not null or home_items is not null or pet_gender is not null or pet_started_at is not null or pet_name is not null or pet_mood is not null))
		+ (select count(*) from character_items where user_id = $1 or bought_by = $1)
		+ (select count(*) from pet_gender_swaps where user_id = $1 or bought_by = $1)
		+ (select count(*) from pet_renames where user_id = $1 or renamed_by = $1)
		+ (select count(*) from gifts where from_user_id = $1 or to_user_id = $1)
		+ (select count(*) from pet_cares where from_user_id = $1 or to_user_id = $1)
		+ (select count(*) from pet_alerts where user_id = $1)
		+ (select count(*) from pet_daily_notes where user_id = $1)
		+ (select count(*) from pet_makeovers where user_id = $1)
		+ (select count(*) from pet_mood_replies where user_id = $1)
		+ (select count(*) from pet_badges where user_id = $1)
		+ (select count(*) from pet_deeds where user_id = $1)
		+ (select count(*) from pet_level_rewards where pet_id = $1 or claimed_by = $1)`, userID).Scan(&left)
	if err != nil {
		t.Fatal(err)
	}
	if left != 0 {
		t.Fatalf("연인 키우기 흔적이 %d개 남았어요", left)
	}
}

func TestPurgeUserResetsPartnerPet(t *testing.T) {
	a := newDBApp(t)
	ctx := context.Background()
	stay, leaver := newTestCouple(t, a)
	if _, err := a.DB.Exec(ctx, `insert into point_grants (user_id, amount, reason) values ($1, 2000, 'admin')`, stay.ID); err != nil {
		t.Fatal(err)
	}
	seedTestPet(t, a, stay, leaver)
	seedTestPet(t, a, leaver, stay)
	if _, err := a.DB.Exec(ctx, `insert into inbox_items (user_id, kind, title, body, path) values ($1, 'reminder', '일정 알림', '10분 뒤 · 저녁', '/calendar'), ($1, 'anniversary', '내일은 100일이에요', '12월 24일 목요일', '/calendar'), ($1, 'grant', '', '실타래 지급', '/gifts')`, stay.ID); err != nil {
		t.Fatal(err)
	}
	before := testPoints(t, a, stay.ID)
	if before != 2000+100+50-650 {
		t.Fatalf("지우기 전 실타래 = %d", before)
	}

	if _, err := a.DB.Exec(ctx, `update users set deletion_requested_at = now() where id = $1`, leaver.ID); err != nil {
		t.Fatal(err)
	}
	if purged, err := a.PurgeUser(ctx, leaver.ID, true); err != nil || !purged {
		t.Fatalf("PurgeUser = %v %v", purged, err)
	}

	assertPetReset(t, a, stay.ID)
	if after := testPoints(t, a, stay.ID); after != before {
		t.Fatalf("상대가 탈퇴해도 이미 쓴 실타래는 되살아나지 않아야 해요: %d → %d", before, after)
	}
	var spent int
	if err := a.DB.QueryRow(ctx, `select coalesce(sum(amount), 0)::int from point_grants where user_id = $1 and reason = 'unlink'`, stay.ID).Scan(&spent); err != nil {
		t.Fatal(err)
	}
	if spent != -650 {
		t.Fatalf("지워진 지출을 옮긴 줄 = %d", spent)
	}
	var inbox []string
	if err := a.DB.QueryRow(ctx, `select array_agg(kind) from inbox_items where user_id = $1`, stay.ID).Scan(&inbox); err != nil || len(inbox) != 1 || inbox[0] != "grant" {
		t.Fatalf("지워진 일정과 기념일의 알림은 종 목록에서도 지우고 운영자 소식은 남겨야 해요: %v %v", inbox, err)
	}
	var leftOn *string
	if err := a.DB.QueryRow(ctx, `select partner_left_on::text from users where id = $1`, stay.ID).Scan(&leftOn); err != nil || leftOn == nil {
		t.Fatalf("남은 사람에게 연결이 끊긴 날을 적어야 해요: %v %v", leftOn, err)
	}
}

// 텃밭이나 줍도감처럼 두 사람을 id 순서로 잠그는 요청과 겹쳐도 어느 쪽도 실패하지 않아야 한다.
func TestPurgeUserLocksCoupleInOrder(t *testing.T) {
	a := newDBApp(t)
	stay, leaver := newTestCouple(t, a)
	if leaver.ID < stay.ID {
		stay, leaver = leaver, stay
	}
	mustExec(t, a, `update users set deletion_requested_at = now() where id = $1`, leaver.ID)
	testutil.WhileLockingCouple(t, a.App, stay, leaver, func() {
		if purged, err := a.PurgeUser(context.Background(), leaver.ID, true); err != nil || !purged {
			t.Errorf("PurgeUser = %v %v", purged, err)
		}
	})
	if left := countRows(t, a, `select count(*) from users where id = any($1)`, []string{stay.ID, leaver.ID}); left != 1 {
		t.Errorf("탈퇴한 사람만 지워야 합니다: %d명 남음", left)
	}
}

func TestUnlinkResetsBothPets(t *testing.T) {
	a := newDBApp(t)
	seoyeon, doyoon := newUnlinkCouple(t, a)
	other, otherPartner := newTestCouple(t, a)
	for _, pair := range [][2]core.User{{seoyeon, doyoon}, {other, otherPartner}} {
		seedTestPet(t, a, pair[0], pair[1])
		seedTestPet(t, a, pair[1], pair[0])
	}

	wantStatus(t, "신청", call(a.HandleRequestUnlink, seoyeon, http.MethodPost, ""), http.StatusNoContent)
	wantStatus(t, "동의", call(a.HandleAgreeUnlink, doyoon, http.MethodPost, ""), http.StatusNoContent)
	a.Notifying.Wait()

	assertPetReset(t, a, seoyeon.ID)
	assertPetReset(t, a, doyoon.ID)
	for _, u := range []core.User{other, otherPartner} {
		if n := countRows(t, a, `select (select count(*) from users where id = $1 and pet_started_at is not null) + (select count(*) from pet_daily_notes where user_id = $1)
			+ (select count(*) from pet_makeovers where user_id = $1) + (select count(*) from pet_mood_replies where user_id = $1)`, u.ID); n != 4 {
			t.Errorf("다른 커플의 연인 키우기 기록 = %d개, want 4개", n)
		}
	}
}

func TestAcceptInviteResetsStalePet(t *testing.T) {
	a := newDBApp(t)
	ctx := context.Background()
	// 예전 상대(ex)가 계정을 둔 채 연결만 풀려서, 서로 키우던 캐릭터가 그대로 남은 사람
	stale, ex, inviter := newTestUser(t, a), newTestUser(t, a), newTestUser(t, a)
	seedTestPet(t, a, stale, ex)
	exBefore := testPoints(t, a, ex.ID)
	if _, err := a.DB.Exec(ctx, `insert into invites (code, inviter_id, expires_at) values ('ABCDEFGHJK', $1, now() + interval '1 hour')`, inviter.ID); err != nil {
		t.Fatal(err)
	}

	r := httptest.NewRequest(http.MethodPost, "/api/invites/ABCDEFGHJK/accept", nil)
	r.SetPathValue("code", "ABCDEFGHJK")
	rec := httptest.NewRecorder()
	httpx.Handler(a.HandleAcceptInvite).ServeHTTP(rec, r.WithContext(context.WithValue(r.Context(), core.CtxKey{}, stale)))
	if rec.Code != http.StatusNoContent {
		t.Fatalf("%d %s", rec.Code, rec.Body)
	}

	assertPetReset(t, a, stale.ID)
	if after := testPoints(t, a, ex.ID); after != exBefore {
		t.Fatalf("예전 상대가 이미 쓴 실타래도 되살아나지 않아야 해요: %d → %d", exBefore, after)
	}
	var coupled bool
	if err := a.DB.QueryRow(ctx, `select couple_id is not null from users where id = $1`, stale.ID).Scan(&coupled); err != nil || !coupled {
		t.Fatalf("초대를 받으면 이어져야 해요: %v %v", coupled, err)
	}
}
