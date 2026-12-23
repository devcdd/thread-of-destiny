package gifts

import (
	"context"
	"net/http"
	"strings"
	"sync"
	"testing"
	"time"

	"thread-of-destiny/server/internal/core"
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

func TestAttendanceIsClaimedOnceADay(t *testing.T) {
	a := newDBApp(t)
	me, _ := newTestCouple(t, a)
	// 수요일 밤 11시 59분에 두 기기가 같이 열고, 자정이 지나 다시 받는다.
	now := time.Date(2026, 12, 23, 23, 59, 0, 0, core.KST)
	a.Now = func() time.Time { return now }

	codes := make([]int, 2)
	var wg sync.WaitGroup
	for i := range codes {
		wg.Go(func() { codes[i] = call(a.HandleClaimAttendance, me, http.MethodPost, "", "").Code })
	}
	wg.Wait()
	if codes[0]+codes[1] != http.StatusOK+http.StatusConflict {
		t.Fatalf("한 기기만 받아야 한다: %v", codes)
	}

	now = now.Add(2 * time.Minute)
	if rec := call(a.HandleGetAttendance, me, http.MethodGet, "", ""); !strings.Contains(rec.Body.String(), `"claimedToday":false`) {
		t.Fatalf("날이 바뀌면 다시 받을 수 있어야 한다: %s", rec.Body)
	}
	if rec := call(a.HandleClaimAttendance, me, http.MethodPost, "", ""); rec.Code != http.StatusOK || !strings.Contains(rec.Body.String(), `"claimed":30`) {
		t.Fatalf("새 날의 출석: %d %s", rec.Code, rec.Body)
	}
	if points, err := core.PointsOf(context.Background(), a.DB, me.ID); err != nil || points != 50+30 {
		t.Fatalf("points = %d, %v", points, err)
	}
}
