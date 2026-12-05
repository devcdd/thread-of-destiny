package main

import (
	"testing"
	"time"
)

func TestPetStatsOf(t *testing.T) {
	now := time.Date(2026, 12, 5, 12, 0, 0, 0, time.UTC)
	if got := petStatsOf(nil, now); got != (petStats{Fullness: 30, Energy: 30, Happiness: 30}) {
		t.Fatalf("기록이 없으면 모두 바닥값이어야 합니다: %+v", got)
	}
	got := petStatsOf([]petCare{
		{"feed", now.Add(-2 * time.Hour)},
		{"feed", now.Add(-10 * time.Hour)},
		{"sleep", now.Add(-5 * time.Hour)},
		{"hug", now},
		{"pat", now.Add(-6 * time.Hour)},
		{"hug", now.Add(-13 * time.Hour)},
	}, now)
	// 배부름은 마지막 밥 기준 100-6*2, 기운은 100-4*5, 기분은 30+20+10*0.5다.
	if got != (petStats{Fullness: 88, Energy: 80, Happiness: 55}) {
		t.Fatalf("petStatsOf = %+v", got)
	}
	if got := petStatsOf([]petCare{{"feed", now.Add(-20 * time.Hour)}}, now); got.Fullness != 30 {
		t.Fatalf("오래 지나도 바닥값 밑으로 내려가면 안 됩니다: %d", got.Fullness)
	}
	// 간식은 밥과 따로 더하고, 노래와 산책과 사랑해는 기분에 더한다.
	got = petStatsOf([]petCare{
		{"snack", now},
		{"snack", now.Add(-2 * time.Hour)},
		{"walk", now},
		{"sing", now},
		{"love", now.Add(-6 * time.Hour)},
	}, now)
	if got != (petStats{Fullness: 48, Energy: 30, Happiness: 75}) {
		t.Fatalf("간식과 산책, 노래, 사랑해 = %+v", got)
	}
	var hugs []petCare
	for range 10 {
		hugs = append(hugs, petCare{"hug", now})
	}
	if got := petStatsOf(hugs, now); got.Happiness != 100 {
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
