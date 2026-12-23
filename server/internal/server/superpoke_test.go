package server

import (
	"context"
	"encoding/json"
	"net/http"
	"testing"
	"time"

	"thread-of-destiny/server/internal/core"
)

type superPokeState struct {
	Left   int                      `json:"left"`
	Unseen []core.ReceivedSuperPoke `json:"unseen"`
}

func getSuperPoke(t *testing.T, a *Service, u core.User) superPokeState {
	t.Helper()
	rec := call(a.HandleGetSuperPoke, u, http.MethodGet, "", "", "")
	var s superPokeState
	if rec.Code != http.StatusOK || json.Unmarshal(rec.Body.Bytes(), &s) != nil {
		t.Fatalf("get super poke: %d %s", rec.Code, rec.Body)
	}
	return s
}

func TestSuperPokeOncePerDayAndResetWithPoints(t *testing.T) {
	a := newDBApp(t)
	me, partner := newTestCouple(t, a)
	now := time.Date(2026, 12, 18, 23, 0, 0, 0, core.KST)
	a.Now = func() time.Time { return now }

	if code := call(a.HandleSuperPoke, me, http.MethodPost, "", "", `{"count":1000}`).Code; code != http.StatusOK {
		t.Fatalf("first super poke: %d", code)
	}
	if code := call(a.HandleSuperPoke, me, http.MethodPost, "", "", `{"count":5}`).Code; code != http.StatusConflict {
		t.Fatalf("second super poke without reset: %d", code)
	}
	if code := call(a.HandleSuperPoke, me, http.MethodPost, "", "", `{"count":1001}`).Code; code != http.StatusBadRequest {
		t.Fatalf("over max: %d", code)
	}

	// 실타래가 모자라면 초기화권을 못 산다.
	if code := call(a.HandleBuySuperPokeReset, me, http.MethodPost, "", "", "").Code; code != http.StatusConflict {
		t.Fatalf("reset without points: %d", code)
	}
	if _, err := a.DB.Exec(context.Background(), `insert into point_grants (user_id, amount, reason) values ($1, 500, 'admin')`, me.ID); err != nil {
		t.Fatal(err)
	}
	for range 2 {
		if code := call(a.HandleBuySuperPokeReset, me, http.MethodPost, "", "", "").Code; code != http.StatusOK {
			t.Fatalf("buy reset: %d", code)
		}
		// 남은 게 있으면 더 사지 못한다.
		if code := call(a.HandleBuySuperPokeReset, me, http.MethodPost, "", "", "").Code; code != http.StatusConflict {
			t.Fatalf("buy reset while left: %d", code)
		}
		if code := call(a.HandleSuperPoke, me, http.MethodPost, "", "", `{"count":7}`).Code; code != http.StatusOK {
			t.Fatalf("super poke after reset: %d", code)
		}
	}
	if points, err := core.PointsOf(context.Background(), a.DB, me.ID); err != nil || points != 100 {
		t.Fatalf("points = %d, %v", points, err)
	}

	// 한국 시간으로 날이 바뀌면 무료 한 번이 다시 생긴다.
	// 찌른 알림이 뒤에서 a.Now를 읽어서, 끝나기를 기다린 뒤에 시계를 넘긴다.
	a.Notifying.Wait()
	now = now.Add(2 * time.Hour)
	if got := getSuperPoke(t, a, me).Left; got != 1 {
		t.Fatalf("left on next day = %d", got)
	}

	var total int
	if err := a.DB.QueryRow(context.Background(), `select total from poke_totals where user_id = $1`, me.ID).Scan(&total); err != nil || total != 1014 {
		t.Fatalf("poke total = %d, %v", total, err)
	}

	got := getSuperPoke(t, a, partner)
	if len(got.Unseen) != 3 || got.Unseen[0].Count != 1000 {
		t.Fatalf("unseen = %+v", got.Unseen)
	}
	// 받은 사람만 표시할 수 있다.
	ids, _ := json.Marshal(map[string][]string{"ids": {got.Unseen[0].ID}})
	call(a.HandleSeeSuperPokes, me, http.MethodPost, "", "", string(ids))
	if n := len(getSuperPoke(t, a, partner).Unseen); n != 3 {
		t.Fatalf("sender marked seen: %d left", n)
	}
	if code := call(a.HandleSeeSuperPokes, partner, http.MethodPost, "", "", string(ids)).Code; code != http.StatusNoContent {
		t.Fatalf("see: %d", code)
	}
	if n := len(getSuperPoke(t, a, partner).Unseen); n != 2 {
		t.Fatalf("unseen after see = %d", n)
	}
}

func TestQuietPokesStayOffPartnerScreen(t *testing.T) {
	a := newDBApp(t)
	me, partner := newTestCouple(t, a)
	ctx := context.Background()
	poke := func(quiet bool) {
		t.Helper()
		if _, err := a.DB.Exec(ctx, `update users set quiet_mode = $2 where id = $1`, me.ID, quiet); err != nil {
			t.Fatal(err)
		}
		if _, err := a.DB.Exec(ctx, `update pokes set created_at = created_at - interval '1 minute'`); err != nil {
			t.Fatal(err)
		}
		if _, err := a.DB.Exec(ctx, `delete from super_pokes`); err != nil {
			t.Fatal(err)
		}
		if accepted, _, err := a.PokePartner(ctx, me, 3); err != nil || !accepted {
			t.Fatalf("poke: %v %v", accepted, err)
		}
		if _, err := a.SuperPokePartner(ctx, me, 100); err != nil {
			t.Fatal(err)
		}
		a.Notifying.Wait()
	}
	shown := func() (count, superPokes, inbox int) {
		t.Helper()
		var got struct {
			Count int `json:"count"`
		}
		rec := call(a.HandleGetPoke, partner, http.MethodGet, "", "", "")
		if rec.Code != http.StatusOK || json.Unmarshal(rec.Body.Bytes(), &got) != nil {
			t.Fatalf("get poke: %d %s", rec.Code, rec.Body)
		}
		return got.Count, len(getSuperPoke(t, a, partner).Unseen), len(shownInbox(t, a, partner))
	}

	poke(true)
	if count, superPokes, inbox := shown(); count != 0 || superPokes != 0 || inbox != 0 {
		t.Fatalf("quiet: count %d, super %d, inbox %d", count, superPokes, inbox)
	}
	poke(false)
	if count, superPokes, inbox := shown(); count != 3 || superPokes != 1 || inbox != 2 {
		t.Fatalf("not quiet: count %d, super %d, inbox %d", count, superPokes, inbox)
	}
}
