package main

import (
	"encoding/json"
	"errors"
	"strings"
	"testing"
)

func TestIsAdmin(t *testing.T) {
	a := &app{cfg: config{AdminUserIDs: []string{"admin-id"}}}
	if !a.isAdmin(user{ID: "admin-id"}) || a.isAdmin(user{ID: "other"}) {
		t.Fatal("운영에서는 ADMIN_USER_IDS에 든 사람만 관리자다")
	}
	a.cfg.DevLogin = true
	if !a.isAdmin(user{ID: "other"}) {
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
	if got := pointsGrantMessage(30); got != "운명의 실 운영자가 실타래 30개를 지급했어요!" {
		t.Errorf("pointsGrantMessage = %q", got)
	}
	if got := passGrantMessage(2); got != "운명의 실 운영자가 지난 날짜 쓰기 이용권 2장을 지급했어요!" {
		t.Errorf("passGrantMessage = %q", got)
	}
}

func TestPushStatsRecord(t *testing.T) {
	var s pushStats
	s.record(nil)
	s.record(errDeviceGone)
	s.record(errors.New("APNs 500"))
	got := s.snapshot()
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
		if _, err := parseDay(n.Day); err != nil {
			t.Errorf("%s: %v", n.Day, err)
		}
		if _, err := cleanPatchNoteItems(n.Items); err != nil {
			t.Errorf("%s: %v", n.Day, err)
		}
	}
}
