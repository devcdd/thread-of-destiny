package gifts

import (
	"testing"
	"time"
)

func TestAttendanceWeek(t *testing.T) {
	// 2026-12-07은 월요일, 2026-12-13은 일요일이다.
	monday := time.Date(2026, 12, 7, 0, 0, 0, 0, time.UTC)
	sunday := time.Date(2026, 12, 13, 0, 0, 0, 0, time.UTC)
	if mondayIndex(monday) != 0 || mondayIndex(sunday) != 6 {
		t.Fatalf("월요일은 0, 일요일은 6이어야 한다: %d %d", mondayIndex(monday), mondayIndex(sunday))
	}
	if !weekStartOf(sunday).Equal(monday) || !weekStartOf(monday).Equal(monday) {
		t.Fatal("한 주는 월요일에 시작한다")
	}
	if attendancePoints[mondayIndex(sunday)] != 100 || attendancePoints[mondayIndex(monday)] != 30 {
		t.Fatal("요일별 보상이 어긋났다")
	}
}
