package gifts

import (
	"context"
	"net/http"
	"time"

	"github.com/jackc/pgx/v5"

	"thread-of-destiny/server/internal/core"
	"thread-of-destiny/server/internal/httpx"
)

// 출석 보상. 하루(한국 날짜)에 한 번, 그날 요일에 정한 실타래를 받는다. 연속으로 들르지 않아도 요일 값 그대로다.
// 월요일부터 일요일까지 순서이고 주말에 더 준다.
var attendancePoints = [7]int{30, 30, 50, 30, 50, 100, 100}

var attendanceLabels = [7]string{"월", "화", "수", "목", "금", "토", "일"}

// mondayIndex는 월요일을 0으로 센 요일이다.
func mondayIndex(d core.Day) int { return (int(d.Weekday()) + 6) % 7 }

func weekStartOf(d core.Day) core.Day { return d.AddDate(0, 0, -mondayIndex(d)) }

type attendanceDay struct {
	Day     string `json:"day"`
	Label   string `json:"label"`
	Points  int    `json:"points"`
	Claimed bool   `json:"claimed"`
	IsToday bool   `json:"isToday"`
}

type attendanceState struct {
	// 이번 주 월요일부터 일요일까지
	Week []attendanceDay `json:"week"`
	// 오늘 받을 실타래와 이미 받았는지
	TodayPoints  int  `json:"todayPoints"`
	ClaimedToday bool `json:"claimedToday"`
}

func attendanceOf(ctx context.Context, q core.RowsQueryer, userID string, today core.Day) (attendanceState, error) {
	start := weekStartOf(today)
	rows, err := q.Query(ctx, `select day from point_grants where user_id = $1 and reason = 'attendance' and day between $2 and $3`,
		userID, start, start.AddDate(0, 0, 6))
	if err != nil {
		return attendanceState{}, err
	}
	days, err := pgx.CollectRows(rows, pgx.RowTo[time.Time])
	if err != nil {
		return attendanceState{}, err
	}
	claimed := map[string]bool{}
	for _, d := range days {
		claimed[core.FormatDay(d)] = true
	}
	state := attendanceState{TodayPoints: attendancePoints[mondayIndex(today)], ClaimedToday: claimed[core.FormatDay(today)]}
	for i := range 7 {
		d := core.FormatDay(start.AddDate(0, 0, i))
		state.Week = append(state.Week, attendanceDay{Day: d, Label: attendanceLabels[i], Points: attendancePoints[i], Claimed: claimed[d], IsToday: d == core.FormatDay(today)})
	}
	return state, nil
}

// GET /api/attendance — 이번 주 출석과 오늘 받을 실타래. 화면은 오늘 받지 않았으면 앱을 열 때 저절로 받는다.
func (a *Service) HandleGetAttendance(w http.ResponseWriter, r *http.Request) error {
	state, err := attendanceOf(r.Context(), a.DB, core.CurrentUser(r).ID, core.DayOf(a.Now()))
	if err != nil {
		return err
	}
	return httpx.WriteJSON(w, http.StatusOK, state)
}

// POST /api/attendance — 오늘 출석 보상을 받는다. 이미 받았으면 409라서, 여러 기기가 같이 열려 있어도 받은 화면 하나만 토스트를 띄운다.
func (a *Service) HandleClaimAttendance(w http.ResponseWriter, r *http.Request) error {
	ctx := r.Context()
	u := core.CurrentUser(r)
	today := core.DayOf(a.Now())
	amount := attendancePoints[mondayIndex(today)]
	tag, err := a.DB.Exec(ctx, `insert into point_grants (user_id, amount, reason, day, note) values ($1, $2, 'attendance', $3, '출석 보상')
		on conflict (user_id, day) where reason = 'attendance' do nothing`, u.ID, amount, today)
	if err != nil {
		return err
	}
	if tag.RowsAffected() == 0 {
		return httpx.Error(http.StatusConflict, "오늘 출석 보상은 이미 받았어요")
	}
	state, err := attendanceOf(ctx, a.DB, u.ID, today)
	if err != nil {
		return err
	}
	points, err := core.PointsOf(ctx, a.DB, u.ID)
	if err != nil {
		return err
	}
	return httpx.WriteJSON(w, http.StatusOK, map[string]any{"attendance": state, "claimed": amount, "points": points})
}
