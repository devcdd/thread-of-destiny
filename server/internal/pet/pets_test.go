package pet

import (
	"slices"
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
		{"feed", now.Add(-2 * time.Hour)},
		{"feed", now.Add(-10 * time.Hour)},
		{"sleep", now.Add(-5 * time.Hour)},
		{"hug", now},
		{"pat", now.Add(-6 * time.Hour)},
		{"hug", now.Add(-13 * time.Hour)},
	}, now)
	// 배부름은 마지막 밥 기준 100-10*2, 기운은 100-5*5, 기분은 방금 안아 준 20이다. 6시간 지난 쓰다듬기는 다 빠졌다.
	if got != (PetStats{Fullness: 80, Energy: 75, Happiness: 20}) {
		t.Fatalf("petStatsOf = %+v", got)
	}
	if got := PetStatsOf([]petCare{{"feed", now.Add(-20 * time.Hour)}}, now); got.Fullness != 0 {
		t.Fatalf("오래 지나도 바닥값 밑으로 내려가면 안 됩니다: %d", got.Fullness)
	}
	// 간식은 밥과 따로 더하고, 노래와 산책과 사랑해는 기분에 더한다.
	got = PetStatsOf([]petCare{
		{"snack", now},
		{"snack", now.Add(-2 * time.Hour)},
		{"walk", now},
		{"sing", now},
		{"love", now.Add(-6 * time.Hour)},
	}, now)
	if got != (PetStats{Fullness: 18, Energy: 0, Happiness: 40}) {
		t.Fatalf("간식과 산책, 노래, 사랑해 = %+v", got)
	}
	var hugs []petCare
	for range 10 {
		hugs = append(hugs, petCare{"hug", now})
	}
	if got := PetStatsOf(hugs, now); got.Happiness != 100 {
		t.Fatalf("기분은 100을 넘지 않아야 합니다: %d", got.Happiness)
	}
}

func TestPetActionsHaveMessages(t *testing.T) {
	for action := range petActions {
		if petBusyMessages[action] == "" {
			t.Errorf("%s의 쿨다운 안내가 없습니다", action)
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
	cares := []petCare{{"feed", now.Add(-10 * time.Minute)}, {"sleep", now.Add(-3 * time.Hour)}}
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
	got := petLowGaugesOf([]petCare{{"feed", fed}, {"sleep", slept}, {"pat", now.Add(-11 * time.Hour)}}, now)
	// 배부름은 10시간이 지나 0이라 알리고, 기운은 90이라 알리지 않는다. 기분은 6시간이 지나 0이라 알린다.
	if len(got) != 2 || !got["fullness"].Equal(fed) || got["happiness"].IsZero() {
		t.Fatalf("petLowGaugesOf = %v", got)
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
	if got := PetStatsOf([]petCare{{"feed", at(5, 23)}}, at(6, 9)); got.Fullness != 80 {
		t.Fatalf("밤에는 배부름이 줄면 안 됩니다: %d", got.Fullness)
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
	if got := petMoodPushBody("콩이", "분노"); got != "콩이님의 지금 상태는 '분노'예요" {
		t.Fatalf("받침 없는 상태 뒤에는 예요가 붙어야 합니다: %s", got)
	}
	if got := petMoodPushBody("콩이", "설렘"); got != "콩이님의 지금 상태는 '설렘'이에요" {
		t.Fatalf("받침 있는 상태 뒤에는 이에요가 붙어야 합니다: %s", got)
	}
}
