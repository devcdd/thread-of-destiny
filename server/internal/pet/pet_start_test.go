package pet

import (
	"context"
	"testing"
	"time"

	"thread-of-destiny/server/internal/core"
)

func TestPetStartFloor(t *testing.T) {
	start := time.Date(2026, 12, 5, 18, 0, 0, 0, core.KST)
	born := petCare{petStartAction, start, 1}
	stats := func(after time.Duration, cares ...petCare) PetStats {
		return PetStatsOf(append([]petCare{born}, cares...), start.Add(after))
	}
	for _, after := range []time.Duration{0, 6 * time.Hour, 24 * time.Hour} {
		if got := stats(after); got != (PetStats{40, 40, 40}) {
			t.Errorf("시작하고 %v 뒤에는 바닥이 40이어야 합니다: %+v", after, got)
		}
	}
	// 하루가 지나면 평소 빠르기로 빠진다. 두 시간이면 배부름 20, 기운 10, 기분 33이 준다.
	if got := stats(26 * time.Hour); got != (PetStats{20, 30, 7}) {
		t.Errorf("하루에서 두 시간이 더 지난 게이지 = %+v", got)
	}
	if got := stats(petStartWindow); got != (PetStats{}) {
		t.Errorf("돌보지 않으면 petStartWindow 안에 0까지 내려가야 합니다: %+v", got)
	}

	for action, want := range map[string]PetStats{
		"feed":  {100, 40, 40},
		"snack": {52, 40, 40},
		"sleep": {40, 100, 40},
		"hug":   {40, 40, 60},
	} {
		if got := stats(0, cared(action, start)); got != want {
			t.Errorf("시작하자마자 %s: %+v, 기대 %+v", action, got, want)
		}
	}
	// 바닥에서 100까지 채운 만큼만 남는다. 세 번이면 가득 차서 서른 번 안아도 같다.
	three, many := petCare{"hug", start, 3}, petCare{"hug", start, maxCareCount}
	if a, b := stats(3*time.Hour, three), stats(3*time.Hour, many); a != b || a.Happiness != 70 {
		t.Errorf("세 번 안았을 때 %+v, 서른 번 안았을 때 %+v", a, b)
	}
}

// 바닥이 갑자기 사라지면 어제 시작한 사람이 엎어진 캐릭터를 본다. 어느 시각에 시작해도 조금씩만 내려가야 한다.
func TestPetStartFloorFadesSmoothly(t *testing.T) {
	a := newDBApp(t)
	ctx := context.Background()
	owner, _ := newTestCouple(t, a)
	for _, hour := range []int{0, 7, 12, 17, 23} {
		start := time.Date(2026, 12, 5, hour, 0, 0, 0, core.KST)
		if _, err := a.DB.Exec(ctx, `update users set pet_started_at = $2 where id = $1`, owner.ID, start); err != nil {
			t.Fatal(err)
		}
		last := PetStats{40, 40, 40}
		for after := time.Duration(0); after <= petStartWindow+time.Hour; after += 30 * time.Minute {
			a.Now = func() time.Time { return start.Add(after) }
			cares, err := a.PetCares(ctx, a.DB, owner.ID)
			if err != nil {
				t.Fatal(err)
			}
			got := PetStatsOf(cares, a.Now())
			// 가장 빨리 빠지는 기분이 30분에 8.3이다.
			if last.Fullness-got.Fullness > 9 || last.Energy-got.Energy > 9 || last.Happiness-got.Happiness > 9 {
				t.Fatalf("%d시에 시작하고 %v 뒤에 %+v에서 %+v로 떨어졌습니다", hour, after, last, got)
			}
			last = got
		}
		if last != (PetStats{}) {
			t.Fatalf("%d시에 시작한 캐릭터의 마지막 게이지 %+v", hour, last)
		}
	}
}

func TestPickPetGenderStartsGently(t *testing.T) {
	a := newDBApp(t)
	ctx := context.Background()
	owner, caretaker := newTestCouple(t, a)
	start := time.Date(2026, 12, 5, 18, 0, 0, 0, core.KST)
	a.Now = func() time.Time { return start }
	type state struct {
		Stats     PetStats     `json:"stats"`
		Affection petAffection `json:"affection"`
		Mine      struct {
			Stats PetStats `json:"stats"`
		} `json:"mine"`
	}
	// 이 칸이 생기기 전에 시작한 캐릭터는 예전처럼 0에서 시작한다.
	if got := decodeOK[state](t, call(a.HandleGetPet, caretaker, "")); got.Stats != (PetStats{}) {
		t.Fatalf("시작한 때를 모르면 %+v", got.Stats)
	}
	gentle := PetStats{40, 40, 40}
	if got := decodeOK[state](t, call(a.HandlePickPetGender, caretaker, `{"gender":"female"}`)); got.Stats != gentle {
		t.Fatalf("성별을 고른 응답의 게이지 %+v", got.Stats)
	}
	if got := decodeOK[state](t, call(a.HandleGetPet, caretaker, "")); got.Stats != gentle || got.Mine.Stats != (PetStats{}) {
		t.Fatalf("돌보는 사람이 보는 게이지 %+v", got)
	}
	if got := decodeOK[state](t, call(a.HandleGetPet, owner, "")); got.Mine.Stats != gentle {
		t.Fatalf("캐릭터 주인이 보는 게이지 %+v", got.Mine.Stats)
	}

	// 게이지는 40에서 채우지만 경험치는 0에서 채울 때와 같다. 게이지마다 100이고, 70 위 30은 두 배라 130씩이다.
	var got state
	for _, body := range []string{`{"action":"feed"}`, `{"action":"sleep"}`} {
		got = decodeOK[state](t, call(a.HandlePetCare, caretaker, body))
	}
	if got.Stats != (PetStats{100, 100, 40}) || got.Affection.XP != 260 || got.Affection.Level != 2 {
		t.Fatalf("처음 배부름과 기운을 채운 뒤 %+v", got)
	}

	// 하루 동안은 아무것도 안 해도 게이지 알림이 갈 일이 없다.
	if _, err := a.DB.Exec(ctx, `delete from pet_cares`); err != nil {
		t.Fatal(err)
	}
	a.Notifying.Wait() // 뒤에서 도는 알림도 a.Now를 읽는다
	for _, after := range []time.Duration{23 * time.Hour, 40 * time.Hour} {
		a.Now = func() time.Time { return start.Add(after) }
		if err := a.SendPetAlerts(ctx); err != nil {
			t.Fatal(err)
		}
	}
	var alerts int
	if err := a.DB.QueryRow(ctx, `select count(*) from pet_alerts`).Scan(&alerts); err != nil || alerts != 0 {
		t.Fatalf("한 번도 올려 준 적이 없는 게이지로 알렸습니다: %d %v", alerts, err)
	}
}
