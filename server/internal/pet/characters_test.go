package pet

import (
	"context"
	"encoding/json"
	"testing"
)

func TestIsCharacterObject(t *testing.T) {
	cases := map[string]bool{
		`{"hair":["bowl","#3a312b"]}`: true,
		` {} `:                        true,
		`null`:                        false,
		`[]`:                          false,
		`"bowl"`:                      false,
		`{"hair":`:                    false,
		``:                            false,
	}
	for raw, want := range cases {
		if got := isCharacterObject([]byte(raw)); got != want {
			t.Errorf("isCharacterObject(%q) = %v, want %v", raw, got, want)
		}
	}
	big := make([]byte, characterMaxBytes+1)
	for i := range big {
		big[i] = ' '
	}
	big[0], big[1] = '{', '}'
	if !isCharacterObject(big) {
		t.Error("뒤쪽 공백은 잘라 내고 봐야 합니다")
	}
}

func TestKeepsWornItemsWithoutOwning(t *testing.T) {
	a := newDBApp(t)
	ctx := context.Background()
	_, partner := newTestCouple(t, a)
	// 예전 상대가 사 줬던 모자와 소파가 옷장에서는 사라지고 캐릭터와 방에만 남은 상태
	if _, err := a.DB.Exec(ctx, `update users set character = $2, home = '{"furniture":["sofa"]}' where id = $1`, partner.ID, testCharacterWithCap); err != nil {
		t.Fatal(err)
	}
	owned := map[string]bool{}
	recolored := json.RawMessage(`{"hair":["bowl","#3a312b"],"hat":["cap","#e8695a"],"top":["tee","#ffffff"],"bottom":["pants","#7f9ccb"]}`)
	if err := checkCharacterItems(ctx, a.DB, partner.ID, recolored, owned); err != nil {
		t.Fatalf("입고 있던 모자는 두고 바지만 바꾸면 저장되어야 합니다: %v", err)
	}
	other := json.RawMessage(`{"hair":["bowl","#3a312b"],"hat":["beanie","#e8695a"],"top":["tee","#ffffff"],"bottom":["shorts","#7f9ccb"]}`)
	if err := checkCharacterItems(ctx, a.DB, partner.ID, other, owned); err == nil {
		t.Fatal("갖고 있지도 입고 있지도 않은 모자는 막아야 합니다")
	}
	if err := checkHomeItems(ctx, a.DB, partner.ID, json.RawMessage(`{"wall":"cream","furniture":["sofa"]}`), owned); err != nil {
		t.Fatalf("놓여 있던 소파는 두고 벽지만 바꾸면 저장되어야 합니다: %v", err)
	}
	if err := checkHomeItems(ctx, a.DB, partner.ID, json.RawMessage(`{"furniture":["sofa","teddy"]}`), owned); err == nil {
		t.Fatal("갖고 있지도 놓여 있지도 않은 가구는 막아야 합니다")
	}
}
