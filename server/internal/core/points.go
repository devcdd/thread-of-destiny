package core

import (
	"context"
	"net/http"
	"strconv"
	"strings"
	"time"

	"github.com/jackc/pgx/v5"

	"thread-of-destiny/server/internal/httpx"
)

// 화면에서는 이 재화를 "실타래"라고 부른다. 코드와 API에서는 points다.
// 끄적끄적을 처음 남긴 날마다 실타래가 쌓인다. 같은 날 글을 지웠다가 다시 써도 그날은 한 번만 쌓인다.
const PointsPerEntry = 100

// 기념일(100일 단위, n주년, 두 사람 생일)에 남긴 글은 피버타임이라 더 받는다.
const PointsPerFeverEntry = 200

// PointsExpr는 userID(자리 번호나 열 이름)가 지금 쓸 수 있는 실타래를 세는 SQL 식이다.
// 쌓이거나 빠진 실타래에서 보낸 선물 값, 연인 키우기 옷값, 성별 교환권과 이름 바꾸기 값, 슈퍼 찌르기 초기화권 값, 네컷 값을 뺀다.
// 상대와 얽힌 줄은 커플이 풀릴 때 지워져서, account의 resetPets가 그 값을 unlink 줄로 옮겨 둔다. 그런 줄을 여기에 더하면 거기에도 더하고, 최근 내역을 보여 주는 gifts의 HandlePointHistory에도 더한다.
func PointsExpr(userID string) string {
	return strings.ReplaceAll(`(coalesce((select sum(amount) from point_grants where user_id = @), 0)::int
		- coalesce((select sum(price) from gifts where from_user_id = @), 0)::int
		- coalesce((select sum(price) from character_items where bought_by = @), 0)::int
		- coalesce((select sum(price) from pet_gender_swaps where bought_by = @), 0)::int
		- coalesce((select sum(price) from pet_renames where renamed_by = @), 0)::int
		- coalesce((select sum(price) from super_poke_resets where user_id = @), 0)::int
		- coalesce((select sum(price) from booth_purchases where user_id = @), 0)::int)`, "@", userID)
}

// GroupDigits는 12000을 12,000으로 쓴다. 화면의 toLocaleString("ko-KR")과 같은 꼴이다.
func GroupDigits(n int) string {
	digits := strconv.Itoa(n)
	sign := ""
	if n < 0 {
		sign, digits = "-", digits[1:]
	}
	for i := len(digits) - 3; i > 0; i -= 3 {
		digits = digits[:i] + "," + digits[i:]
	}
	return sign + digits
}

func PointsOf(ctx context.Context, q Queryer, userID string) (int, error) {
	var points int
	err := q.QueryRow(ctx, `select `+PointsExpr("$1"), userID).Scan(&points)
	return points, err
}

var errNotEnoughPoints = httpx.Error(http.StatusConflict, "실타래가 모자라요. 출석하고 끄적끄적을 남기면 쌓여요")

// PointsFor는 userID가 가진 실타래를 준다. price보다 모자라면 errNotEnoughPoints다.
func PointsFor(ctx context.Context, q Queryer, userID string, price int) (int, error) {
	points, err := PointsOf(ctx, q, userID)
	if err == nil && points < price {
		err = errNotEnoughPoints
	}
	return points, err
}

// LockUser는 트랜잭션이 끝날 때까지 userID의 행을 잠근다. 같은 사람의 요청이 겹쳐도 차례로 처리된다.
// for update는 그 사람을 가리키는 행을 넣는 것까지 막아서, 두 사람이 동시에 서로를 돌보면 서로 기다리다 한쪽이 실패한다.
func LockUser(ctx context.Context, tx pgx.Tx, userID string) error {
	_, err := tx.Exec(ctx, `select 1 from users where id = $1 for no key update`, userID)
	return err
}

// FeverOf는 그날이 기념일이면 그 기념일을 돌려준다. 사귄 날 기념일(1일, 100일 단위, n주년)이 생일보다 앞이다.
func FeverOf(startedOn Day, birthdays []BirthdayOf, target Day) *Anniversary {
	list := MergeAnniversaries(AnniversariesBetween(startedOn, target, target), BirthdaysBetween(birthdays, target, target))
	if len(list) == 0 {
		return nil
	}
	return &list[0]
}

// EntryPoints는 그날 처음 남긴 글로 받을 실타래다.
func EntryPoints(fever *Anniversary) int {
	if fever != nil {
		return PointsPerFeverEntry
	}
	return PointsPerEntry
}

// GrantEntryPoints는 그날 처음 남긴 글이면 amount만큼 쌓고 쌓은 양을 돌려준다. 이미 받은 날이면 0이다.
func GrantEntryPoints(ctx context.Context, tx pgx.Tx, userID string, target Day, amount int) (int, error) {
	tag, err := tx.Exec(ctx, `insert into point_grants (user_id, amount, reason, day) values ($1, $2, 'entry', $3)
		on conflict (user_id, day) where reason = 'entry' do nothing`, userID, amount, target)
	if err != nil {
		return 0, err
	}
	if tag.RowsAffected() == 0 {
		return 0, nil
	}
	return amount, nil
}

// FeverToday는 오늘이 이 커플의 기념일인지 본다. 사귄 날이 없으면 nil이다.
func (a *App) FeverToday(ctx context.Context, coupleID string) (*Anniversary, error) {
	var startedOn time.Time
	if err := a.DB.QueryRow(ctx, `select started_on from couples where id = $1`, coupleID).Scan(&startedOn); err != nil {
		return nil, err
	}
	birthdays, err := a.CoupleBirthdays(ctx, coupleID)
	if err != nil {
		return nil, err
	}
	return FeverOf(startedOn, birthdays, DayOf(a.Now())), nil
}

func (a *App) PartnerID(ctx context.Context, q Queryer, u User) (string, error) {
	var id string
	err := q.QueryRow(ctx, `select id::text from users where couple_id = $1 and id <> $2`, *u.CoupleID, u.ID).Scan(&id)
	return id, err
}
