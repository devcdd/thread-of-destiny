package account

import (
	"context"
	"encoding/json"
	"net/http"
	"strings"
	"testing"
	"time"

	"thread-of-destiny/server/internal/core"
)

func TestNewInviteCode(t *testing.T) {
	seen := map[string]bool{}
	for range 200 {
		code, err := newInviteCode()
		if err != nil {
			t.Fatal(err)
		}
		if len(code) != 10 || strings.Trim(code, inviteAlphabet) != "" {
			t.Fatalf("이상한 코드 %q", code)
		}
		if seen[code] {
			t.Fatalf("코드가 겹쳤다 %q", code)
		}
		seen[code] = true
	}
	if normalizeInviteCode(" ab3x ") != "AB3X" {
		t.Fatal("받은 코드는 대문자로 맞춰야 한다")
	}
}

func TestInviteStatusOf(t *testing.T) {
	now := time.Date(2026, 11, 30, 12, 0, 0, 0, core.KST)
	if got := inviteStatusOf(now.Add(time.Minute), nil, nil, now); got != inviteValid {
		t.Fatalf("got %s", got)
	}
	if got := inviteStatusOf(now, nil, nil, now); got != inviteExpired {
		t.Fatalf("만료 시각이 되면 만료다: %s", got)
	}
	before := now.Add(-time.Minute)
	if got := inviteStatusOf(now.Add(time.Hour), &before, nil, now); got != inviteUsed {
		t.Fatalf("got %s", got)
	}
	if got := inviteStatusOf(before, nil, &before, now); got != inviteReplaced {
		t.Fatalf("새 링크로 바뀐 초대는 만료됐어도 바뀌었다고 알린다: %s", got)
	}
}

func TestPublicInviteOf(t *testing.T) {
	avatar, color, leaving := "/api/users/u1/avatar?v=1", "#ff0000", "2027-01-01"
	res := inviteResponse{
		Code:      "ABCDEFGHJK",
		Inviter:   core.User{ID: "u1", Nickname: "하나", AvatarURL: &avatar, Color: &color, LeavingOn: &leaving},
		ExpiresAt: time.Date(2026, 12, 1, 13, 0, 0, 0, core.KST),
		Status:    inviteValid,
		StartedOn: "2026-11-01",
	}
	got := publicInviteOf(res, nil)
	if got.Inviter == nil || got.Inviter.Nickname != "하나" || got.Code != res.Code || got.Mine != nil {
		t.Fatalf("쓸 수 있는 초대는 이름과 사진을 준다: %+v", got)
	}
	raw, _ := json.Marshal(got)
	if strings.Contains(string(raw), `"id"`) || strings.Contains(string(raw), "leavingOn") || strings.Contains(string(raw), "mine") {
		t.Fatalf("공개 응답에 id, leavingOn이 나가면 안 된다: %s", raw)
	}
	inviter := &core.User{ID: "u1"}
	if got := publicInviteOf(res, inviter); got.Mine == nil || !*got.Mine {
		t.Fatal("내가 만든 초대면 mine이 true다")
	}
	if got := publicInviteOf(res, &core.User{ID: "u2"}); got.Mine == nil || *got.Mine {
		t.Fatal("남이 만든 초대면 mine이 false다")
	}
	for _, status := range []inviteStatus{inviteExpired, inviteUsed, inviteReplaced} {
		res.Status = status
		raw, _ := json.Marshal(publicInviteOf(res, inviter))
		if string(raw) != `{"status":"`+string(status)+`"}` {
			t.Fatalf("쓸 수 없는 초대는 상태만 준다: %s", raw)
		}
	}
}

// invite는 from이 만든 초대의 코드를 돌려준다.
func invite(t *testing.T, a *Service, from core.User, startedOn string) string {
	t.Helper()
	rec := call(a.HandleCreateInvite, from, http.MethodPost, `{"startedOn":"`+startedOn+`"}`)
	var res inviteResponse
	if err := json.Unmarshal(rec.Body.Bytes(), &res); err != nil || rec.Code != http.StatusCreated {
		t.Fatalf("초대 만들기 = %d %s", rec.Code, rec.Body)
	}
	return res.Code
}

func accept(a *Service, u core.User, code string) int {
	return call(a.HandleAcceptInvite, u, http.MethodPost, "", "code", code).Code
}

// 링크를 보내고 앱을 닫아 둔 사람도 상대가 초대를 받은 것을 안다.
func TestAcceptInviteTellsInviter(t *testing.T) {
	a := newDBApp(t)
	inviter, invitee := newTestUser(t, a), newTestUser(t, a)
	mustExec(t, a, `update users set nickname = '바다', quiet_mode = true where id::text = $1`, invitee.ID)
	code := invite(t, a, inviter, "2026-01-01")

	if status := accept(a, inviter, code); status != http.StatusBadRequest {
		t.Fatalf("내 초대 받기 = %d, want 400", status)
	}
	if status := accept(a, invitee, code); status != http.StatusNoContent {
		t.Fatalf("초대 받기 = %d, want 204", status)
	}
	wantInbox(t, a, inviter.ID, "바다님과 이어졌어요")
	wantInbox(t, a, invitee.ID)
	if status := accept(a, newTestUser(t, a), code); status != http.StatusConflict {
		t.Fatalf("쓴 초대 다시 받기 = %d, want 409", status)
	}
	wantInbox(t, a, inviter.ID, "바다님과 이어졌어요")
}

func myInvite(t *testing.T, a *Service, u core.User) *inviteResponse {
	t.Helper()
	var res struct{ Invite *inviteResponse }
	rec := call(a.HandleGetMyInvite, u, http.MethodGet, "")
	if err := json.Unmarshal(rec.Body.Bytes(), &res); err != nil || rec.Code != http.StatusOK {
		t.Fatalf("내 초대 = %d %s", rec.Code, rec.Body)
	}
	return res.Invite
}

// 링크를 새로 만들면 앞의 링크를 연 사람에게 바뀌었다고 알리고, 만료된 뒤에도 고른 사귄 날은 남는다.
func TestReplacedAndExpiredInvite(t *testing.T) {
	a := newDBApp(t)
	inviter, invitee := newTestUser(t, a), newTestUser(t, a)
	first := invite(t, a, inviter, "2026-01-01")
	if left := time.Until(myInvite(t, a, inviter).ExpiresAt); left < 23*time.Hour || left > 24*time.Hour {
		t.Fatalf("남은 시간 = %s, want 하루", left)
	}
	second := invite(t, a, inviter, "2026-02-02")

	if rec := call(a.HandleGetInvite, core.User{}, http.MethodGet, "", "code", first); strings.TrimSpace(rec.Body.String()) != `{"status":"replaced"}` {
		t.Fatalf("바뀐 링크 = %s", rec.Body)
	}
	if status := accept(a, invitee, first); status != http.StatusGone {
		t.Fatalf("바뀐 링크로 받기 = %d, want 410", status)
	}
	if got := myInvite(t, a, inviter); got == nil || got.Code != second {
		t.Fatalf("내 초대 = %+v, want %s", got, second)
	}

	mustExec(t, a, `update invites set expires_at = now() where code = $1`, second)
	if got := myInvite(t, a, inviter); got == nil || got.Status != inviteExpired || got.StartedOn != "2026-02-02" {
		t.Fatalf("만료된 내 초대 = %+v", got)
	}
	if status := accept(a, invitee, second); status != http.StatusGone {
		t.Fatalf("만료된 링크로 받기 = %d, want 410", status)
	}
}

// 이미 이어진 두 사람이 대화에 남은 초대 카드를 다시 열면 막지 않게, 서로의 초대인지 알려 준다.
func TestInviteOpenedAfterLinking(t *testing.T) {
	a := newDBApp(t)
	ctx := context.Background()
	inviter, invitee, stranger := newTestUser(t, a), newTestUser(t, a), newTestUser(t, a)
	unused := invite(t, a, invitee, "2026-01-01")
	used := invite(t, a, inviter, "2026-01-01")
	if status := accept(a, invitee, used); status != http.StatusNoContent {
		t.Fatalf("초대 받기 = %d, want 204", status)
	}
	other, _ := newTestCouple(t, a)
	linked := func(code, viewerID string) bool {
		t.Helper()
		res, err := a.loadInvite(ctx, code)
		if err != nil {
			t.Fatal(err)
		}
		viewer, err := a.GetUser(ctx, viewerID)
		if err != nil {
			t.Fatal(err)
		}
		return publicInviteOf(res, &viewer).Linked
	}
	for _, code := range []string{used, unused} {
		for _, u := range []core.User{inviter, invitee} {
			if !linked(code, u.ID) {
				t.Errorf("이어진 두 사람이 연 초대 %s가 linked가 아니다", code)
			}
		}
		for _, u := range []core.User{stranger, other} {
			if linked(code, u.ID) {
				t.Errorf("다른 사람이 연 초대 %s가 linked다", code)
			}
		}
	}

	// 답을 못 받아 다시 보내거나 남은 링크를 받아도 이미 이어진 사이면 성공이고, 소식은 한 번만 간다.
	for _, code := range []string{used, unused} {
		for _, u := range []core.User{inviter, invitee} {
			if (u.ID == inviter.ID) == (code == used) {
				continue
			}
			if status := accept(a, u, code); status != http.StatusNoContent {
				t.Errorf("이미 이어진 상대의 초대 받기 = %d, want 204", status)
			}
		}
	}
	if n := len(inboxOf(t, a, inviter.ID)); n != 1 {
		t.Errorf("이어졌다는 소식이 %d번 갔다", n)
	}
	if status := accept(a, other, unused); status != http.StatusConflict {
		t.Errorf("상대가 있는 다른 사람이 받기 = %d, want 409", status)
	}
}

// 이어지기 전에 서로 링크를 만들어 뒀어도, 연결이 끊긴 뒤 초대 화면에 예전 상대와 사귄 날이 나오면 안 된다.
func TestLeftoverInviteGoesWithCouple(t *testing.T) {
	a := newDBApp(t)
	leaver, stay := newTestUser(t, a), newTestUser(t, a)
	invite(t, a, stay, "2026-01-01")
	if status := accept(a, stay, invite(t, a, leaver, "2026-01-01")); status != http.StatusNoContent {
		t.Fatalf("초대 받기 = %d, want 204", status)
	}
	call(a.HandleDeleteMe, leaver, http.MethodDelete, "")
	if done, err := a.PurgeUser(context.Background(), leaver.ID, true); err != nil || !done {
		t.Fatalf("탈퇴 정리 = %v, %v", done, err)
	}
	if got := myInvite(t, a, stay); got != nil {
		t.Errorf("연결이 끊긴 뒤에도 남은 초대 = %+v", got)
	}
}

func coupleOf(t *testing.T, a *Service, userID string) coupleInfo {
	t.Helper()
	u, err := a.GetUser(context.Background(), userID)
	if err != nil {
		t.Fatal(err)
	}
	var me struct{ Couple *coupleInfo }
	rec := call(a.HandleMe, u, http.MethodGet, "")
	if err := json.Unmarshal(rec.Body.Bytes(), &me); err != nil || me.Couple == nil {
		t.Fatalf("내 정보 = %d %s", rec.Code, rec.Body)
	}
	return *me.Couple
}

// 이어진 화면은 두 사람이 저마다 한 번씩 본다. 이 화면이 생기기 전에 이어진 커플에게는 뜨지 않는다.
func TestJustLinkedUntilSeen(t *testing.T) {
	a := newDBApp(t)
	inviter, invitee := newTestUser(t, a), newTestUser(t, a)
	if status := accept(a, invitee, invite(t, a, inviter, "2026-01-01")); status != http.StatusNoContent {
		t.Fatalf("초대 받기 = %d, want 204", status)
	}
	today := core.FormatDay(core.DayOf(time.Now()))
	for _, u := range []core.User{inviter, invitee} {
		if c := coupleOf(t, a, u.ID); !c.JustLinked || c.LinkedOn != today || c.HasWritten {
			t.Fatalf("막 이어진 사람의 커플 정보 = %+v", c)
		}
	}

	call(a.HandleSeeLink, inviter, http.MethodPost, "")
	if coupleOf(t, a, inviter.ID).JustLinked {
		t.Error("이어진 화면을 봤는데 또 띄운다")
	}
	if !coupleOf(t, a, invitee.ID).JustLinked {
		t.Error("한 사람이 봤다고 상대에게도 띄우지 않는다")
	}

	mustExec(t, a, `insert into entries (user_id, day, body) values ($1, current_date, '첫 글')`, inviter.ID)
	if !coupleOf(t, a, inviter.ID).HasWritten || coupleOf(t, a, invitee.ID).HasWritten {
		t.Error("글을 남긴 사람만 hasWritten이어야 한다")
	}

	before, _ := newTestCouple(t, a)
	if c := coupleOf(t, a, before.ID); c.JustLinked || c.LinkedOn != "" {
		t.Errorf("전부터 이어져 있던 커플의 정보 = %+v", c)
	}
}
