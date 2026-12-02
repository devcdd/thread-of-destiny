package main

import "testing"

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
