package account

import (
	"encoding/json"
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
