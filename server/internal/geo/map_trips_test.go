package geo

import (
	"math"
	"testing"
	"time"

	"thread-of-destiny/server/internal/core"
)

func TestTripReward(t *testing.T) {
	turtle, _ := FindTraveler("turtle")
	bolt, _ := FindTraveler("bolt")
	pigeon, _ := FindTraveler("pigeon")
	eagle, _ := FindTraveler("eagle")
	plane, _ := FindTraveler("plane")
	rocket, _ := FindTraveler("rocket")
	light, _ := FindTraveler("light")
	cases := []struct {
		spec travelerSpec
		km   float64
		want int
	}{
		{turtle, 10, 200},
		{turtle, 100, 2000},
		{turtle, 9600, 2000},
		{bolt, 20, 20},
		{pigeon, 100, 60},
		{pigeon, 326.6, 120},
		{eagle, 100, 40},
		{eagle, 326.6, 70},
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
	path := func(from, to latLng, startAfter, hours time.Duration) TripPath {
		s := start.Add(startAfter)
		return TripPath{From: from, To: to, Km: 100, StartedAt: s, ArrivesAt: s.Add(hours)}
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

func TestMeetingWithPauses(t *testing.T) {
	start := time.Date(2026, 12, 8, 12, 0, 0, 0, time.UTC)
	p1, p2 := latLng{Lat: 37.5, Lng: 127.0}, latLng{Lat: 37.5, Lng: 128.0}
	at := func(minutes float64) time.Time { return start.Add(time.Duration(minutes * float64(time.Minute))) }
	near := func(got, want time.Time) bool { return got.Sub(want).Abs() < time.Millisecond }

	// 느린 a는 100분 길을 간다. 빠른 b가 10분 길을 30분째에 떠나면 30 + 70/11분에 만난다.
	slow := TripPath{From: p1, To: p2, Km: 100, StartedAt: at(0), ArrivesAt: at(100)}
	fast := func(startMin float64) TripPath {
		return TripPath{From: p2, To: p1, Km: 100, StartedAt: at(startMin), ArrivesAt: at(startMin + 10)}
	}
	first, _, ok := meetingOf(slow, fast(30))
	if !ok || !near(first, at(30+70.0/11)) {
		t.Fatalf("처음 만나는 때가 다르다: %v %v", ok, first)
	}

	// 만나면 둘 다 5분 머물고, 다시 갈 때 5초 동안 부스터로 5분어치 길을 따라잡아서 5초만 늦게 닿는다.
	slow = slow.WithPauses([]time.Time{first})
	if !near(slow.ArrivesAt, at(100).Add(MeetBoost)) || (slow.moving()-100*time.Minute).Abs() > time.Millisecond {
		t.Fatalf("부스터를 쓴 시간만큼만 늦게 닿아야 한다: %v %v", slow.ArrivesAt, slow.moving())
	}
	if got := slow.ProgressAt(first.Add(3 * time.Minute)); math.Abs(got-slow.ProgressAt(first)) > 1e-9 {
		t.Fatalf("멈춘 동안은 그 자리에 있어야 한다: %v", got)
	}
	// 부스터를 반쯤 쓰면 2분 30초어치, 다 쓰면 5분어치를 더 갔다.
	resumed := first.Add(meetPause)
	if got, want := slow.ProgressAt(resumed.Add(MeetBoost/2)), slow.ProgressAt(first)+2.5/100; math.Abs(got-want) > 1e-6 {
		t.Fatalf("부스터를 쓰는 동안은 60배로 가야 한다: %v %v", got, want)
	}
	if got, want := slow.ProgressAt(resumed.Add(MeetBoost+time.Minute)), slow.ProgressAt(first)+6.0/100; math.Abs(got-want) > 1e-6 {
		t.Fatalf("부스터가 끝나면 평소 빠르기로 가야 한다: %v %v", got, want)
	}

	// 한 번 멈춘 것도 새로 보낸 것과 다시 만난다. 60분째에 a는 부스터를 쓴 5초만큼 덜 가 있다.
	second, spot, ok := meetingOf(slow, fast(60))
	if !ok || !near(second, at(60+(40+5.0/60)/11)) {
		t.Fatalf("멈춘 적이 있어도 다시 만나야 한다: %v %v", ok, second)
	}
	if want := 127 + slow.ProgressAt(second); math.Abs(spot.Lng-want) > 1e-9 {
		t.Fatalf("만나는 자리는 a가 간 곳이다: %v %v", spot.Lng, want)
	}

	// a가 멈춰 있는 동안 2분 길로 떠난 것은 a가 다시 가기 전에 닿아서, 서 있는 자리에서 만난다.
	resting := first.Add(time.Minute)
	b := TripPath{From: p2, To: p1, Km: 100, StartedAt: resting, ArrivesAt: resting.Add(2 * time.Minute)}
	third, _, ok := meetingOf(slow, b)
	left := 1 - slow.ProgressAt(first)
	if !ok || !near(third, resting.Add(time.Duration(left*float64(2*time.Minute)))) {
		t.Fatalf("멈춘 동안에는 서 있는 자리에서 만나야 한다: %v %v", ok, third)
	}
	// 멈춘 동안 또 만나면 마지막에 만난 때부터 5분 뒤에 다시 가고, 머문 시간이 길어진 만큼 부스터도 오래 쓴다.
	twice := slow.WithPauses([]time.Time{first, third})
	rested := third.Add(meetPause).Sub(first)
	if want := at(100).Add(time.Duration(float64(rested) / boostRate)); !near(twice.ArrivesAt, want) {
		t.Fatalf("겹친 멈춤은 한 번만 세야 한다: %v %v", twice.ArrivesAt, want)
	}

	// 부스터를 2초 쓰다가 또 만나면, 못 따라잡은 3분어치를 다음 부스터로 넘겨서 8초 동안 쓴다.
	again := resumed.Add(2 * time.Second)
	boosted := slow.WithPauses([]time.Time{first, again})
	if want := at(100).Add(2*time.Second + 8*time.Second); !near(boosted.ArrivesAt, want) {
		t.Fatalf("부스터를 쓰다 멈추면 남은 길을 다음에 따라잡아야 한다: %v %v", boosted.ArrivesAt, want)
	}
	if got, want := boosted.ProgressAt(again.Add(time.Minute)), slow.ProgressAt(first)+2.0/100; math.Abs(got-want) > 1e-6 {
		t.Fatalf("부스터를 쓰다 멈춘 자리가 다르다: %v %v", got, want)
	}

	// 만남이 없던 일이 되면 멈춤을 빼고 도착을 되돌린다.
	if back := slow.WithPauses(nil); !near(back.ArrivesAt, at(100)) {
		t.Fatalf("멈춤을 빼면 원래 도착으로 돌아가야 한다: %v", back.ArrivesAt)
	}
}

func TestMeetMessage(t *testing.T) {
	if got := meetMessage(false); got != "운명의 실 위에서 만났어요! 5분 동안 꽁냥대다 다시 출발해요" {
		t.Fatalf("보상이 없으면 인사만 한다: %s", got)
	}
	if note := meetNote(true); note.Kind != core.PushMap || note.Path != "/settings/map?travel=1" || note.Body != meetMessage(true) {
		t.Fatalf("만남 알림은 지도 알림 종류 그대로 운명의 실을 켜는 주소로 보내야 한다: %+v", note)
	}
}
