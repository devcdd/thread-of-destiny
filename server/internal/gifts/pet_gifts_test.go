package gifts

import (
	"context"
	"encoding/json"
	"net/http"
	"testing"
)

func TestListGiftsIncludesPetGifts(t *testing.T) {
	a := newDBApp(t)
	me, partner := newTestCouple(t, a)
	stranger, _ := newTestCouple(t, a)
	ctx := context.Background()
	if _, err := a.DB.Exec(ctx, `insert into pet_item_gifts (from_user_id, to_user_id, item, created_at, seen_at, thanked_at) values
		($1, $2, 'hat:cap', now() - interval '2 hours', now(), now()),
		($2, $1, 'home:rug', now() - interval '1 hour', null, null),
		($3, $1, 'top:hoodie', now(), null, null)`, me.ID, partner.ID, stranger.ID); err != nil {
		t.Fatal(err)
	}

	rec := call(a.HandleListGifts, me, http.MethodGet, "", "")
	var got struct {
		PetGifts []petGiftRecord `json:"petGifts"`
	}
	if err := json.Unmarshal(rec.Body.Bytes(), &got); err != nil || rec.Code != http.StatusOK {
		t.Fatalf("선물 목록: %d %s", rec.Code, rec.Body)
	}
	if len(got.PetGifts) != 2 {
		t.Fatalf("지금 상대와 주고받은 것만 있어야 한다: %+v", got.PetGifts)
	}
	if received := got.PetGifts[0]; received.Item != "home:rug" || received.FromMe || received.SeenAt != nil {
		t.Errorf("최근에 받은 선물이 앞에 와야 한다: %+v", received)
	}
	if sent := got.PetGifts[1]; sent.Item != "hat:cap" || !sent.FromMe || sent.SeenAt == nil || sent.ThankedAt == nil {
		t.Errorf("보낸 선물은 상대가 열어 보고 고맙다고 한 때를 담아야 한다: %+v", sent)
	}
}
