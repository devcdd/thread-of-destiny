package pet

import (
	"testing"
	"time"

	"thread-of-destiny/server/internal/core"
)

func TestPetLevelOf(t *testing.T) {
	cases := []struct{ xp, level int }{{0, 1}, {129, 1}, {130, 2}, {519, 2}, {520, 3}, {130 * 29 * 29, 30}}
	for _, c := range cases {
		if got := petLevelOf(c.xp); got != c.level {
			t.Errorf("petLevelOf(%d) = %d, 기대 %d", c.xp, got, c.level)
		}
	}
	if petLevelReward(4) != 200 || petLevelReward(5) != 750 || petLevelReward(10) != 1500 {
		t.Errorf("5의 배수 레벨은 3배를 받아야 합니다: %d, %d, %d", petLevelReward(4), petLevelReward(5), petLevelReward(10))
	}
}

func TestPetXPGained(t *testing.T) {
	now := time.Date(2026, 12, 6, 12, 0, 0, 0, core.KST)
	cares := []petCare{{"feed", now.Add(-time.Hour)}}
	before := PetStatsOf(cares, now)
	after := PetStatsOf(append(cares, petCare{"feed", now}), now)
	if got := petXPGained(before, after); got != 20 {
		t.Fatalf("배부름이 90에서 100으로 오르면 70 위라 두 배인 20이어야 합니다: %d", got)
	}
	if got := petXPGained(PetStats{Fullness: 60}, PetStats{Fullness: 100}); got != 70 {
		t.Fatalf("60에서 100이면 70 밑 10과 70 위 30의 두 배를 더해 70이어야 합니다: %d", got)
	}
	if got := petXPGained(PetStats{Energy: 10}, PetStats{Energy: 50}); got != 40 {
		t.Fatalf("70 밑에서만 오르면 오른 만큼이어야 합니다: %d", got)
	}
	if got := petXPGained(after, after); got != 0 {
		t.Fatalf("100에서는 더 오르지 않아야 합니다: %d", got)
	}
}

// 1년 동안 매일 같은 때에 들러 할 수 있는 돌보기를 모두 했을 때의 경험치. 레벨 곡선을 맞출 때 기준으로 쓴다.
func yearOfCare(hours []int) int {
	actions := []string{"feed", "snack", "sleep", "walk", "sing", "hug", "pat", "pat", "pat", "love", "love"}
	start := time.Date(2026, 1, 1, 0, 0, 0, 0, core.KST)
	var recent []petCare
	xp := 0
	for d := range 365 {
		for _, h := range hours {
			now := start.AddDate(0, 0, d).Add(time.Duration(h) * time.Hour)
			kept := recent[:0]
			for _, c := range recent {
				if c.At.After(now.Add(-24 * time.Hour)) {
					kept = append(kept, c)
				}
			}
			recent = kept
			for _, action := range actions {
				if petWaitOf(recent, action, now) > 0 {
					continue
				}
				before := PetStatsOf(recent, now)
				recent = append(recent, petCare{action, now})
				xp += petXPGained(before, PetStatsOf(recent, now))
			}
		}
	}
	return xp
}

func TestPetLevelPace(t *testing.T) {
	once, twice := petLevelOf(yearOfCare([]int{21})), petLevelOf(yearOfCare([]int{9, 21}))
	if once < 29 || once > 33 || twice < 35 || twice > 39 {
		t.Fatalf("1년 뒤 레벨이 하루 1번 %d, 2번 %d입니다. 하루 한 번 들러도 1년에 30쯤 되는 속도가 바뀌었는지 확인하세요", once, twice)
	}
}
