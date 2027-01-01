package pet

import (
	"context"
	"net/http"
	"sync"
	"sync/atomic"
	"testing"

	"thread-of-destiny/server/internal/httpx"
)

// 가진 실타래로 다 살 수 없는 것들을 같은 순간에 사도 잔액이 음수가 되지 않는다.
func TestSpendingAtOnceNeverOverdraws(t *testing.T) {
	a := newDBApp(t)
	one, _ := newTestCouple(t, a)
	if rec := call(a.HandlePickPetGender, one, `{"gender":"female"}`); rec.Code != http.StatusOK {
		t.Fatalf("%d %s", rec.Code, rec.Body)
	}
	// 처음 한 번은 무료라서 미리 짓는다.
	if rec := call(a.HandleRenamePet, one, `{"name":"별"}`); rec.Code != http.StatusOK {
		t.Fatalf("%d %s", rec.Code, rec.Body)
	}
	grantTestPoints(t, a, one.ID, petGenderSwapPrice)
	var bought atomic.Int32
	var wg sync.WaitGroup
	for _, buy := range []struct {
		handler httpx.Handler
		body    string
	}{
		{a.HandleSwapPetGender, `{"to":"male"}`},
		{a.HandleSwapPetGender, `{"to":"male"}`},
		{a.HandleRenamePet, `{"name":"달"}`},
		{a.HandleBuyCharacterItem, `{"id":"home:bigbear"}`},
		{a.HandlePetCheckout, `{"ids":["home:piano","home:arcade","home:fireplace"]}`},
		{a.HandlePetCheckout, `{"ids":["home:drums","home:vending","home:popcorn"],"gift":true}`},
	} {
		wg.Go(func() {
			switch rec := call(buy.handler, one, buy.body); rec.Code {
			case http.StatusOK:
				bought.Add(1)
			case http.StatusConflict:
			default:
				t.Errorf("%s: %d %s", buy.body, rec.Code, rec.Body)
			}
		})
	}
	wg.Wait()
	if points := testPointsOf(t, a, one.ID); points < 0 || bought.Load() == 0 {
		t.Fatalf("%d번 사서 잔액 %d", bought.Load(), points)
	}
}

// 두 기기에서 같은 순간에 눌러도 레벨 보상은 한 번만 나간다.
func TestLevelRewardAtOnceIsGivenOnce(t *testing.T) {
	a := newDBApp(t)
	one, two := newTestCouple(t, a)
	if _, err := a.DB.Exec(context.Background(), `insert into pet_cares (from_user_id, to_user_id, action, created_at, xp) values ($1, $2, 'feed', now(), $3)`, one.ID, two.ID, petLevelXP(3)); err != nil {
		t.Fatal(err)
	}
	before := testPointsOf(t, a, one.ID)
	var given atomic.Int32
	var wg sync.WaitGroup
	for range 6 {
		wg.Go(func() {
			switch rec := call(a.HandleClaimPetLevelReward, one, `{}`); rec.Code {
			case http.StatusOK:
				given.Add(1)
			case http.StatusConflict:
			default:
				t.Errorf("%d %s", rec.Code, rec.Body)
			}
		})
	}
	wg.Wait()
	if got, want := testPointsOf(t, a, one.ID)-before, petLevelReward(2)+petLevelReward(3); given.Load() != 1 || got != want {
		t.Fatalf("%d번 받아서 %d개, 원한 것 %d개", given.Load(), got, want)
	}
}
