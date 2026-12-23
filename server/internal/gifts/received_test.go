package gifts

import (
	"context"
	"encoding/json"
	"maps"
	"net/http"
	"testing"
)

func TestReceivedGiftsCountsUsedKinds(t *testing.T) {
	a := newDBApp(t)
	me, partner := newTestCouple(t, a)
	ctx := context.Background()
	if _, err := a.DB.Exec(ctx, `insert into gifts (from_user_id, to_user_id, kind, price, exchanged_at) values
		($2, $1, 'candy', 300, now()), ($2, $1, 'candy', 300, null), ($2, $1, 'ring', 10000, now()), ($1, $2, 'cookie', 350, null)`, me.ID, partner.ID); err != nil {
		t.Fatal(err)
	}

	rec := call(a.HandleReceivedGifts, me, http.MethodGet, "", "")
	var got struct {
		Gifts          []gift         `json:"gifts"`
		ReceivedCounts map[string]int `json:"receivedCounts"`
	}
	if err := json.Unmarshal(rec.Body.Bytes(), &got); err != nil || rec.Code != http.StatusOK {
		t.Fatalf("받은 선물: %d %s", rec.Code, rec.Body)
	}
	if len(got.Gifts) != 1 || got.Gifts[0].Kind != "candy" {
		t.Errorf("쓰지 않은 선물만 목록에 있어야 한다: %+v", got.Gifts)
	}
	if want := map[string]int{"candy": 2, "ring": 1}; !maps.Equal(got.ReceivedCounts, want) {
		t.Errorf("다 쓴 종류까지 받은 수에 있어야 한다: %v, want %v", got.ReceivedCounts, want)
	}
}
