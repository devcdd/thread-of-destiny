package account

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"thread-of-destiny/server/internal/core"
	"thread-of-destiny/server/internal/httpx"
)

// fakeRow는 core.ScanUser가 읽을 값을 차례로 넘겨준다.
type fakeRow []any

func (f fakeRow) Scan(dest ...any) error {
	for i, d := range dest {
		switch d := d.(type) {
		case *string:
			*d = f[i].(string)
		case **string:
			*d, _ = f[i].(*string)
		case **time.Time:
			*d, _ = f[i].(*time.Time)
		}
	}
	return nil
}

func TestScanUserPartnerLeftOn(t *testing.T) {
	left := time.Date(2026, 12, 1, 0, 0, 0, 0, time.UTC)
	u, err := core.ScanUser(fakeRow{"u1", "하나", (*string)(nil), (*string)(nil), (*string)(nil), (*time.Time)(nil), &left, (*time.Time)(nil), (*string)(nil), (*string)(nil)})
	if err != nil || u.PartnerLeftOn == nil || *u.PartnerLeftOn != "2026-12-01" {
		t.Fatalf("partnerLeftOn은 YYYY-MM-DD다: %+v %v", u, err)
	}
	u, _ = core.ScanUser(fakeRow{"u1", "하나", (*string)(nil), (*string)(nil), (*string)(nil), (*time.Time)(nil), (*time.Time)(nil), (*time.Time)(nil), (*string)(nil), (*string)(nil)})
	raw, _ := json.Marshal(u)
	if !strings.Contains(string(raw), `"partnerLeftOn":null`) {
		t.Fatalf("없으면 null로 보낸다: %s", raw)
	}
}

func TestPremiumLevelFollowsCouple(t *testing.T) {
	a := newDBApp(t)
	ctx := context.Background()
	me, partner := newTestCouple(t, a)
	setLevel := func(id string, level core.PremiumLevel) {
		t.Helper()
		if _, err := a.DB.Exec(ctx, `update users set premium_level = $2 where id = $1`, id, string(level)); err != nil {
			t.Fatal(err)
		}
	}
	// 화면이 등급을 읽는 GET /api/me로 확인한다.
	levels := func(id string) (mine core.PremiumLevel, partners core.PremiumLevel) {
		t.Helper()
		u, err := a.GetUser(ctx, id)
		if err != nil {
			t.Fatal(err)
		}
		req := httptest.NewRequest(http.MethodGet, "/api/me", nil)
		rec := httptest.NewRecorder()
		if err := a.HandleMe(rec, req.WithContext(context.WithValue(req.Context(), core.CtxKey{}, u))); err != nil {
			t.Fatal(err)
		}
		var res meResponse
		if err := json.Unmarshal(rec.Body.Bytes(), &res); err != nil {
			t.Fatal(err)
		}
		if res.Partner != nil {
			partners = res.Partner.PremiumLevel
		}
		return res.User.PremiumLevel, partners
	}

	for _, c := range []struct{ mine, partners, want core.PremiumLevel }{
		{core.LevelGeneral, core.LevelGeneral, core.LevelGeneral},
		{core.LevelSuper, core.LevelGeneral, core.LevelSuper},
		{core.LevelGeneral, core.LevelSuper, core.LevelSuper},
		{core.LevelPremium, core.LevelSuper, core.LevelSuper},
		{core.LevelGeneral, core.LevelPremium, core.LevelPremium},
	} {
		setLevel(me.ID, c.mine)
		setLevel(partner.ID, c.partners)
		if mine, partners := levels(me.ID); mine != c.want || partners != c.want {
			t.Fatalf("%s와 %s면 둘 다 %s여야 합니다: %s, %s", c.mine, c.partners, c.want, mine, partners)
		}
	}

	// 닉네임을 바꾼 응답으로도 화면의 등급이 바뀌므로 같은 값이어야 한다.
	setLevel(me.ID, core.LevelGeneral)
	setLevel(partner.ID, core.LevelSuper)
	req := httptest.NewRequest(http.MethodPatch, "/api/me", strings.NewReader(`{"nickname":"하나"}`))
	rec := httptest.NewRecorder()
	if err := a.HandleUpdateMe(rec, req.WithContext(context.WithValue(req.Context(), core.CtxKey{}, me))); err != nil {
		t.Fatal(err)
	}
	if !strings.Contains(rec.Body.String(), `"premiumLevel":"super"`) {
		t.Fatalf("닉네임을 바꿔도 두 사람의 등급으로 답해야 합니다: %s", rec.Body)
	}

	if _, err := a.DB.Exec(ctx, `update users set couple_id = null where id = $1`, partner.ID); err != nil {
		t.Fatal(err)
	}
	if mine, _ := levels(me.ID); mine != core.LevelGeneral {
		t.Fatalf("연결이 풀리면 자기 등급으로 돌아가야 합니다: %s", mine)
	}
	if mine, _ := levels(partner.ID); mine != core.LevelSuper {
		t.Fatalf("이어지지 않은 사람은 자기 등급이어야 합니다: %s", mine)
	}
}

func TestMeTellsPartnerMutedReminder(t *testing.T) {
	a := newDBApp(t)
	u, partner := newTestCouple(t, a)
	partnerMuted := func(who core.User, kinds ...string) bool {
		t.Helper()
		ctx := context.WithValue(context.Background(), core.CtxKey{}, u)
		if _, err := a.DB.Exec(ctx, `update users set push_muted = $2 where id = $1`, who.ID, kinds); err != nil {
			t.Fatal(err)
		}
		rec := httptest.NewRecorder()
		httpx.Handler(a.HandleMe).ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/api/me", nil).WithContext(ctx))
		var me meResponse
		if err := json.Unmarshal(rec.Body.Bytes(), &me); err != nil || rec.Code != http.StatusOK {
			t.Fatalf("내 정보: %d %s", rec.Code, rec.Body)
		}
		return me.PartnerReminderMuted
	}
	if partnerMuted(partner, core.PushPoke) {
		t.Fatal("상대가 다른 알림만 껐으면 일정 알림은 켜져 있다")
	}
	if partnerMuted(u, core.PushReminder) {
		t.Fatal("내가 끈 것은 상대가 끈 것이 아니다")
	}
	if !partnerMuted(partner, core.PushReminder) {
		t.Fatal("상대가 일정 알림을 껐으면 알려 줘야 한다")
	}
}
