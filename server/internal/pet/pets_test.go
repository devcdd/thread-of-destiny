package pet

import (
	"context"
	"fmt"
	"net/http"
	"net/http/httptest"
	"slices"
	"strings"
	"testing"
	"time"

	"thread-of-destiny/server/internal/core"
)

func TestPetStatsOf(t *testing.T) {
	now := time.Date(2026, 12, 5, 12, 0, 0, 0, time.UTC)
	if got := PetStatsOf(nil, now); got != (PetStats{Fullness: 0, Energy: 0, Happiness: 0}) {
		t.Fatalf("기록이 없으면 모두 바닥값이어야 합니다: %+v", got)
	}
	got := PetStatsOf([]petCare{
		cared("hug", now.Add(-13*time.Hour)),
		cared("feed", now.Add(-10*time.Hour)),
		cared("pat", now.Add(-6*time.Hour)),
		cared("sleep", now.Add(-5*time.Hour)),
		cared("feed", now.Add(-2*time.Hour)),
		cared("hug", now),
	}, now)
	// 배부름은 마지막 밥 기준 100-10*2, 기운은 100-5*5, 기분은 방금 안아 준 20이다. 6시간 지난 쓰다듬기는 다 빠졌다.
	if got != (PetStats{Fullness: 80, Energy: 75, Happiness: 20}) {
		t.Fatalf("petStatsOf = %+v", got)
	}
	if got := PetStatsOf([]petCare{cared("feed", now.Add(-20*time.Hour))}, now); got.Fullness != 0 {
		t.Fatalf("오래 지나도 바닥값 밑으로 내려가면 안 됩니다: %d", got.Fullness)
	}
	// 간식은 밥과 따로 더하고, 노래와 산책과 사랑해는 기분에 더한다.
	got = PetStatsOf([]petCare{
		cared("love", now.Add(-6*time.Hour)),
		cared("snack", now.Add(-2*time.Hour)),
		cared("snack", now),
		cared("walk", now),
		cared("sing", now),
	}, now)
	if got != (PetStats{Fullness: 18, Energy: 0, Happiness: 40}) {
		t.Fatalf("간식과 산책, 노래, 사랑해 = %+v", got)
	}
	var hugs []petCare
	for range 10 {
		hugs = append(hugs, cared("hug", now))
	}
	if got := PetStatsOf(hugs, now); got.Happiness != 100 {
		t.Fatalf("기분은 100을 넘지 않아야 합니다: %d", got.Happiness)
	}
}

// 가득 찬 뒤에 더 안아 준 양이 남으면 기분이 늦게 빠져서, 많이 안아 준 사람이 다음에 채울 자리와 경험치가 준다.
func TestPetGaugesDropOverflow(t *testing.T) {
	start := time.Date(2026, 12, 5, 9, 0, 0, 0, core.KST)
	// 200분마다 다섯 번 들러 hugs번씩 안아 준 날에 쌓인 경험치와, 들를 때마다 본 기분
	day := func(hugs int) (int, []int) {
		var cares []petCare
		var happiness []int
		xp := 0
		for visit := range 5 {
			now := start.Add(time.Duration(visit) * 200 * time.Minute)
			before := PetStatsOf(cares, now)
			cares = append(cares, petCare{"hug", now, hugs})
			xp += petXPGained(before, PetStatsOf(cares, now))
			happiness = append(happiness, before.Happiness)
		}
		return xp, happiness
	}
	// 처음 100을 채운 130과, 44에서 100으로 네 번 채운 86씩이다.
	for _, hugs := range []int{5, 6, maxCareCount} {
		if xp, happiness := day(hugs); xp != 130+4*86 || !slices.Equal(happiness, []int{0, 44, 44, 44, 44}) {
			t.Errorf("%d번씩 안아 준 날의 경험치 %d, 들를 때 기분 %v", hugs, xp, happiness)
		}
	}
	// 넘치지 않으면 앞서 안아 준 만큼이 남아 있는 채로 더한다.
	later := start.Add(200 * time.Minute)
	if got := PetStatsOf([]petCare{{"hug", start, 5}, cared("hug", later)}, later); got.Happiness != 64 {
		t.Errorf("기분 44에서 한 번 안아 주면 64여야 합니다: %d", got.Happiness)
	}
	// 배부름도 밥 전후에 먹은 간식이 100 위로 얹히지 않는다.
	for _, order := range [][]string{{"feed", "snack"}, {"snack", "feed"}} {
		cares := []petCare{cared(order[0], start), cared(order[1], start.Add(time.Minute))}
		if got := PetStatsOf(cares, start.Add(time.Hour)); got.Fullness != 90 {
			t.Errorf("%v 순서로 먹이고 한 시간 뒤 배부름 = %d, 밥만 먹은 90이어야 합니다", order, got.Fullness)
		}
	}
}

// 게이지를 세는 방법이 바뀌어도 이미 쌓인 경험치와 레벨은 내려가지 않고, 많이 안아 줘도 다음에 쌓일 경험치가 줄지 않는다.
func TestPetCareKeepsEarnedXP(t *testing.T) {
	a := newDBApp(t)
	ctx := context.Background()
	owner, caretaker := newTestCouple(t, a)
	start := time.Date(2026, 12, 5, 9, 0, 0, 0, core.KST)
	if _, err := a.DB.Exec(ctx, `insert into pet_cares (from_user_id, to_user_id, action, created_at, xp)
		select $1, $2, 'hug', $3, case when g = 1 then $4::int else 0 end from generate_series(1, 30) g`, caretaker.ID, owner.ID, start.Add(-time.Minute), petLevelXP(3)); err != nil {
		t.Fatal(err)
	}
	type state struct {
		Stats     PetStats     `json:"stats"`
		Affection petAffection `json:"affection"`
	}
	for _, step := range []struct {
		after time.Duration
		xp    int
	}{{0, petLevelXP(3)}, {200 * time.Minute, petLevelXP(3) + 86}, {400 * time.Minute, petLevelXP(3) + 2*86}} {
		a.Now = func() time.Time { return start.Add(step.after) }
		got := decodeOK[state](t, call(a.HandlePetCare, caretaker, fmt.Sprintf(`{"action":"hug","count":%d}`, maxCareCount)))
		if got.Stats.Happiness != 100 || got.Affection.XP != step.xp || got.Affection.Level != 3 {
			t.Fatalf("%v 뒤에 안아 주면 경험치가 %d여야 합니다: %+v", step.after, step.xp, got)
		}
	}
	var hugs int
	if err := a.DB.QueryRow(ctx, `select count(*) from pet_cares where to_user_id = $1`, owner.ID).Scan(&hugs); err != nil {
		t.Fatal(err)
	}
	if hugs != 4*maxCareCount {
		t.Fatalf("넘친 돌보기도 통계에서는 모두 세야 합니다: %d번", hugs)
	}
}

// 가득 찬 게이지를 채우려고 하면 오르는 것 없이 기다림만 생기니 돌본 것으로 세지 않는다.
func TestPetCareRefusesFullGauge(t *testing.T) {
	a := newDBApp(t)
	ctx := context.Background()
	owner, caretaker := newTestCouple(t, a)
	start := time.Date(2026, 12, 6, 0, 0, 0, 0, core.KST)
	type state struct {
		WaitSeconds map[string]int `json:"waitSeconds"`
	}
	care := func(after time.Duration, body string) *httptest.ResponseRecorder {
		a.Now = func() time.Time { return start.Add(after) }
		return call(a.HandlePetCare, caretaker, body)
	}
	refused := func(after time.Duration, action string) {
		t.Helper()
		rec := care(after, fmt.Sprintf(`{"action":%q}`, action))
		if rec.Code != http.StatusConflict || !strings.Contains(rec.Body.String(), petFullMessages[action]) {
			t.Fatalf("%s: 가득 찬 게이지에는 말로만 답해야 합니다: %d %s", action, rec.Code, rec.Body)
		}
	}
	decodeOK[state](t, care(0, `{"action":"feed"}`))
	decodeOK[state](t, care(0, `{"action":"sleep"}`))
	decodeOK[state](t, care(0, `{"action":"hug","count":5}`))
	for _, action := range []string{"snack", "walk", "sing"} {
		refused(0, action)
	}
	// 밤에는 게이지가 줄지 않아서 기다림이 끝나도 기운이 가득하다.
	refused(3*time.Hour, "sleep")
	got := decodeOK[state](t, care(3*time.Hour, `{"action":"hug"}`))
	for action, wait := range got.WaitSeconds {
		if wait != 0 {
			t.Errorf("%s가 %d초를 기다리게 합니다", action, wait)
		}
	}
	var counts string
	if err := a.DB.QueryRow(ctx, `select string_agg(action || n, ' ' order by action) from (select action, count(*) n from pet_cares where to_user_id = $1 group by action) cares`, owner.ID).Scan(&counts); err != nil {
		t.Fatal(err)
	}
	if counts != "feed1 hug6 sleep1" {
		t.Fatalf("말로만 답한 것은 통계에 세지 않아야 합니다: %s", counts)
	}
	if got := decodeOK[state](t, care(10*time.Hour, `{"action":"walk"}`)); got.WaitSeconds["walk"] == 0 {
		t.Fatalf("기분이 빠진 뒤에는 산책을 가고 기다려야 합니다: %+v", got)
	}
}

func TestPetActionsHaveMessages(t *testing.T) {
	for action := range petActions {
		if petBusyMessages[action] == "" {
			t.Errorf("%s의 쿨다운 안내가 없습니다", action)
		}
		if hasWait, hasMessage := petActions[action] > 0, petFullMessages[action] != ""; hasWait != hasMessage {
			t.Errorf("%s는 기다림이 있으면(%v) 가득 찼을 때 할 말도 있어야 합니다", action, hasWait)
		}
		if _, isHappy := petHappyWeights[action]; !isHappy && action != "feed" && action != "snack" && action != "sleep" {
			t.Errorf("%s가 어느 게이지에도 들어가지 않습니다", action)
		}
		gauges := 0
		for _, actions := range petGaugeActions {
			if slices.Contains(actions, action) {
				gauges++
			}
		}
		if gauges != 1 {
			t.Errorf("%s는 개발용 바닥 내리기에서 게이지 하나에만 묶여야 합니다: %d", action, gauges)
		}
	}
}

func TestPetWaitOf(t *testing.T) {
	now := time.Date(2026, 12, 5, 12, 0, 0, 0, time.UTC)
	cares := []petCare{cared("sleep", now.Add(-3*time.Hour)), cared("feed", now.Add(-10*time.Minute))}
	if got := petWaitOf(cares, "feed", now); got != 20*time.Minute {
		t.Fatalf("feed 대기 = %v", got)
	}
	if got := petWaitOf(cares, "sleep", now); got != 0 {
		t.Fatalf("sleep 대기 = %v", got)
	}
	if got := petWaitOf(cares, "hug", now); got != 0 {
		t.Fatalf("hug 대기 = %v", got)
	}
}

func TestPetLowGaugesOf(t *testing.T) {
	now := time.Date(2026, 12, 5, 12, 0, 0, 0, time.UTC)
	if got := petLowGaugesOf(nil, now); len(got) != 0 {
		t.Fatalf("한 번도 돌보지 않은 게이지로는 알리지 않습니다: %v", got)
	}
	fed := now.Add(-14 * time.Hour)
	slept := now.Add(-2 * time.Hour)
	hugged := now.Add(-11 * time.Hour)
	got := petLowGaugesOf([]petCare{cared("feed", fed), cared("hug", hugged), cared("sleep", slept)}, now)
	// 배부름은 10시간이 지나 0이라 알리고, 기운은 90이라 알리지 않는다. 기분은 6시간이 지나 0이라 알린다.
	if len(got) != 2 || !got["fullness"].Equal(fed) || !got["happiness"].Equal(hugged) {
		t.Fatalf("petLowGaugesOf = %v", got)
	}
	// 바닥난 뒤에 조금 올린 돌보기는 올린 때로 세지 않아서, 앞서 보낸 알림이 다시 가지 않는다.
	got = petLowGaugesOf([]petCare{cared("feed", fed), cared("hug", hugged), cared("snack", now.Add(-5*time.Minute)), {"pat", now.Add(-time.Minute), 3}}, now)
	if len(got) != 2 || !got["fullness"].Equal(fed) || !got["happiness"].Equal(hugged) {
		t.Fatalf("낮은 채로 조금 올린 돌보기를 올린 때로 셌습니다: %v", got)
	}
	// 한 번도 petAlertBelow 위로 올려 준 적이 없는 게이지로는 알리지 않는다.
	if got := petLowGaugesOf([]petCare{cared("pat", hugged), cared("love", now.Add(-time.Hour))}, now); len(got) != 0 {
		t.Fatalf("쓰다듬기만 한 게이지로 알렸습니다: %v", got)
	}
	// 다시 petAlertBelow 위로 올렸다가 떨어지면 그때를 돌려줘서 새로 알린다.
	walked := now.Add(-5 * time.Hour)
	if got := petLowGaugesOf([]petCare{cared("hug", hugged), cared("walk", walked)}, now); !got["happiness"].Equal(walked) {
		t.Fatalf("다시 올렸다가 떨어진 게이지 = %v", got)
	}
	for gauge := range petGaugeActions {
		if petAlertMessages[gauge] == "" {
			t.Errorf("%s의 알림 문구가 없습니다", gauge)
		}
	}
}

func TestPetGenderDefaultsUseFreeItems(t *testing.T) {
	for gender, raw := range petGenderDefaults {
		if !isCharacterObject(raw) {
			t.Fatalf("%s 기본 모습이 캐릭터 객체가 아닙니다", gender)
		}
		worn, err := wornItemsOf(raw)
		if err != nil {
			t.Fatal(err)
		}
		colors, err := wornColorsOf(raw)
		if err != nil {
			t.Fatal(err)
		}
		if missing := missingItemsOf(append(worn, colors...), map[string]bool{}); len(missing) > 0 {
			t.Errorf("%s 기본 모습에 사야 하는 옷이 있습니다: %v", gender, missing)
		}
	}
}

func TestPetAwakeBetween(t *testing.T) {
	at := func(day, hour int) time.Time { return time.Date(2026, 12, day, hour, 0, 0, 0, core.KST) }
	cases := []struct {
		from, to time.Time
		want     time.Duration
	}{
		{at(5, 10), at(5, 14), 4 * time.Hour},
		{at(5, 22), at(6, 9), 3 * time.Hour},
		{at(6, 1), at(6, 7), 0},
		{at(6, 3), at(6, 10), 2 * time.Hour},
		{at(5, 9), at(7, 9), 32 * time.Hour},
	}
	for _, c := range cases {
		if got := petAwakeBetween(c.from, c.to); got != c.want {
			t.Errorf("petAwakeBetween(%v, %v) = %v, want %v", c.from, c.to, got, c.want)
		}
	}
	// 밤 11시에 밥을 먹고 아침 9시에 보면 깨어 있던 2시간만 줄어든다.
	if got := PetStatsOf([]petCare{cared("feed", at(5, 23))}, at(6, 9)); got.Fullness != 80 {
		t.Fatalf("밤에는 배부름이 줄면 안 됩니다: %d", got.Fullness)
	}
}

// 어느 시각에 돌봤든 게이지가 0까지 다 내려간 뒤에야 기록이 읽는 기간을 벗어나야 한다.
func TestPetCareWindowCoversDecay(t *testing.T) {
	day := time.Date(2026, 12, 5, 0, 0, 0, 0, core.KST)
	for minute := range 24 * 60 {
		at := day.Add(time.Duration(minute) * time.Minute)
		for action := range petActions {
			if got := PetStatsOf([]petCare{cared(action, at)}, at.Add(petCareWindow)); got != (PetStats{}) {
				t.Fatalf("%s에 한 %s가 petCareWindow 뒤에도 게이지에 남아 있습니다: %+v", at.Format("15:04"), action, got)
			}
		}
	}
}

// 매일 밤 들르는 사람이 어제보다 조금 늦어도 기운이 이어서 줄고, 20 밑으로 내려가면 한 번만 알린다.
func TestPetEnergyKeepsFadingAfterADay(t *testing.T) {
	a := newDBApp(t)
	ctx := context.Background()
	owner, caretaker := newTestCouple(t, a)
	filled := time.Date(2026, 12, 5, 21, 0, 0, 0, core.KST)
	if _, err := a.DB.Exec(ctx, `update users set pet_gender = 'female' where id = $1`, owner.ID); err != nil {
		t.Fatal(err)
	}
	if _, err := a.DB.Exec(ctx, `insert into pet_cares (from_user_id, to_user_id, action, created_at)
		select $1, $2, action, $3 from unnest(array['feed', 'sleep', 'walk', 'hug', 'hug', 'hug', 'hug']) action`, caretaker.ID, owner.ID, filled); err != nil {
		t.Fatal(err)
	}
	statsAfter := func(d time.Duration) PetStats {
		t.Helper()
		a.Now = func() time.Time { return filled.Add(d) }
		cares, err := a.PetCares(ctx, a.DB, owner.ID)
		if err != nil {
			t.Fatal(err)
		}
		return PetStatsOf(cares, a.Now())
	}
	for _, c := range []struct {
		after  time.Duration
		energy int
	}{{24*time.Hour - time.Minute, 20}, {24*time.Hour + time.Minute, 20}, {26 * time.Hour, 10}, {petCareWindow, 0}} {
		if got := statsAfter(c.after); got.Energy != c.energy {
			t.Errorf("%v 뒤 기운 = %d, 기대 %d", c.after, got.Energy, c.energy)
		}
	}

	alertedAfter := func(d time.Duration) time.Duration {
		t.Helper()
		a.Now = func() time.Time { return filled.Add(d) }
		if err := a.SendPetAlerts(ctx); err != nil {
			t.Fatal(err)
		}
		var at *time.Time
		if err := a.DB.QueryRow(ctx, `select max(sent_at) from pet_alerts where user_id = $1 and gauge = 'energy'`, owner.ID).Scan(&at); err != nil {
			t.Fatal(err)
		}
		if at == nil {
			return 0
		}
		return at.Sub(filled)
	}
	if got := alertedAfter(24 * time.Hour); got != 0 {
		t.Fatalf("기운이 20이면 아직 알리지 않아야 합니다: %v", got)
	}
	first := 24*time.Hour + 10*time.Minute
	for _, d := range []time.Duration{first, first + time.Minute, petCareWindow - time.Minute, petCareWindow + time.Hour} {
		if got := alertedAfter(d); got != first {
			t.Fatalf("기운 알림은 20 밑으로 내려간 %v에 한 번만 가야 합니다: %v 뒤에 보니 %v", first, d, got)
		}
	}
}

func TestFreshPetMood(t *testing.T) {
	now := time.Date(2026, 12, 6, 12, 0, 0, 0, time.UTC)
	mood := func(s string) *string { return &s }
	at := func(d time.Duration) *time.Time { v := now.Add(-d); return &v }
	if got := freshPetMood(mood("happy"), at(time.Hour), now); got == nil || got.Mood != "happy" {
		t.Fatalf("한 시간 전 기분은 보여야 합니다: %+v", got)
	}
	if got := freshPetMood(mood("happy"), at(petMoodTTL), now); got != nil {
		t.Fatalf("petMoodTTL이 지난 기분은 숨겨야 합니다: %+v", got)
	}
	if got := freshPetMood(mood("unknown"), at(time.Minute), now); got != nil {
		t.Fatalf("모르는 기분은 숨겨야 합니다: %+v", got)
	}
	if got := freshPetMood(nil, nil, now); got != nil {
		t.Fatalf("고르지 않았으면 nil이어야 합니다: %+v", got)
	}
}

func TestPetMoodPushBody(t *testing.T) {
	if got := petMoodPushBody("콩이", petMoods["cheer"]); got != "콩이님의 지금 상태는 '응원할게'예요" {
		t.Errorf("응원할게 = %q", got)
	}
	if got := petMoodPushBody("콩이", "분노"); got != "콩이님의 지금 상태는 '분노'예요" {
		t.Fatalf("받침 없는 상태 뒤에는 예요가 붙어야 합니다: %s", got)
	}
	if got := petMoodPushBody("콩이", "설렘"); got != "콩이님의 지금 상태는 '설렘'이에요" {
		t.Fatalf("받침 있는 상태 뒤에는 이에요가 붙어야 합니다: %s", got)
	}
}
