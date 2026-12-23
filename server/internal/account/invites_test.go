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
	if got := inviteStatusOf(now.Add(time.Minute), nil, now); got != inviteValid {
		t.Fatalf("got %s", got)
	}
	if got := inviteStatusOf(now, nil, now); got != inviteExpired {
		t.Fatalf("만료 시각이 되면 만료다: %s", got)
	}
	used := now.Add(-time.Minute)
	if got := inviteStatusOf(now.Add(time.Hour), &used, now); got != inviteUsed {
		t.Fatalf("got %s", got)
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
	got := publicInviteOf(res, "")
	if got.Inviter == nil || got.Inviter.Nickname != "하나" || got.Code != res.Code || got.Mine != nil {
		t.Fatalf("쓸 수 있는 초대는 이름과 사진을 준다: %+v", got)
	}
	raw, _ := json.Marshal(got)
	if strings.Contains(string(raw), `"id"`) || strings.Contains(string(raw), "leavingOn") || strings.Contains(string(raw), "mine") {
		t.Fatalf("공개 응답에 id, leavingOn이 나가면 안 된다: %s", raw)
	}
	if got := publicInviteOf(res, "u1"); got.Mine == nil || !*got.Mine {
		t.Fatal("내가 만든 초대면 mine이 true다")
	}
	if got := publicInviteOf(res, "u2"); got.Mine == nil || *got.Mine {
		t.Fatal("남이 만든 초대면 mine이 false다")
	}
	for _, status := range []inviteStatus{inviteExpired, inviteUsed} {
		res.Status = status
		raw, _ := json.Marshal(publicInviteOf(res, "u1"))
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
