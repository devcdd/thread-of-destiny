package main

import (
	"math"
	"testing"
	"time"
)

func TestTripReward(t *testing.T) {
	turtle, _ := findTraveler("turtle")
	bolt, _ := findTraveler("bolt")
	plane, _ := findTraveler("plane")
	rocket, _ := findTraveler("rocket")
	light, _ := findTraveler("light")
	cases := []struct {
		spec travelerSpec
		km   float64
		want int
	}{
		{turtle, 10, 200},
		{turtle, 100, 2000},
		{turtle, 9600, 2000},
		{bolt, 20, 20},
		{plane, 0.3, 1},
		{rocket, 300, 0},
		{light, 300, 0},
	}
	for _, c := range cases {
		if got := tripReward(c.spec, c.km); got != c.want {
			t.Errorf("tripReward(%s, %v) = %d, want %d", c.spec.ID, c.km, got, c.want)
		}
	}
}

func TestTravelerSpecsUnique(t *testing.T) {
	seen := map[string]bool{}
	for _, spec := range travelerSpecs {
		if seen[spec.ID] || spec.Kmh <= 0 {
			t.Fatalf("수단 %s가 겹치거나 빠르기가 없다", spec.ID)
		}
		seen[spec.ID] = true
	}
}

func TestMeetingOf(t *testing.T) {
	start := time.Date(2026, 12, 7, 12, 0, 0, 0, time.UTC)
	p1, p2 := latLng{Lat: 37.5, Lng: 127.0}, latLng{Lat: 37.5, Lng: 128.0}
	path := func(from, to latLng, startAfter, hours time.Duration) tripPath {
		s := start.Add(startAfter)
		return tripPath{From: from, To: to, Km: 100, StartedAt: s, ArrivesAt: s.Add(hours)}
	}

	// 같은 빠르기로 같이 출발하면 한가운데서 반쯤 갔을 때 만난다.
	metAt, at, ok := meetingOf(path(p1, p2, 0, 2*time.Hour), path(p2, p1, 0, 2*time.Hour))
	if !ok || !metAt.Equal(start.Add(time.Hour)) || math.Abs(at.Lng-127.5) > 1e-9 {
		t.Fatalf("한가운데서 만나야 한다: %v %v %v", ok, metAt, at)
	}

	// a가 한 시간 먼저 떠나 반쯤 왔을 때 b가 같은 빠르기로 떠나면, 남은 반을 둘이 나눠서 30분 뒤에 만난다.
	metAt, at, ok = meetingOf(path(p1, p2, 0, 2*time.Hour), path(p2, p1, time.Hour, 2*time.Hour))
	if !ok || !metAt.Equal(start.Add(90*time.Minute)) || math.Abs(at.Lng-127.75) > 1e-9 {
		t.Fatalf("늦게 떠난 쪽과도 만나야 한다: %v %v %v", ok, metAt, at)
	}

	// a가 이미 닿은 뒤에 b가 떠나면 만나지 않는다.
	if _, _, ok := meetingOf(path(p1, p2, 0, time.Hour), path(p2, p1, 2*time.Hour, time.Hour)); ok {
		t.Fatal("먼저 닿은 것과는 만나지 않아야 한다")
	}

	// 그새 위치를 바꿔 실이 다르면 만나지 않는다.
	moved := latLng{Lat: 35.1, Lng: 129.0}
	if _, _, ok := meetingOf(path(p1, p2, 0, 2*time.Hour), path(moved, p1, 0, 2*time.Hour)); ok {
		t.Fatal("다른 실 위에서는 만나지 않아야 한다")
	}

	// 순서를 바꿔 넣어도 같은 때에 만난다.
	a, b := path(p1, p2, 0, 10*time.Hour), path(p2, p1, 30*time.Minute, time.Hour)
	t1, _, ok1 := meetingOf(a, b)
	t2, _, ok2 := meetingOf(b, a)
	if !ok1 || !ok2 || t1.Sub(t2).Abs() > time.Millisecond {
		t.Fatalf("넣는 순서와 상관없이 같은 때여야 한다: %v %v", t1, t2)
	}
}

func TestMeetMessage(t *testing.T) {
	if got := meetMessage(false); got != "운명의 실 위에서 만났어요! 5분 동안 꽁냥대다 다시 출발해요" {
		t.Fatalf("보상이 없으면 인사만 한다: %s", got)
	}
}
