package booth

import (
	"context"
	"testing"

	"thread-of-destiny/server/internal/core"
	"thread-of-destiny/server/internal/media"
	"thread-of-destiny/server/internal/testutil"
)

// newDBApp은 테스트마다 새 스키마를 쓰는 DB에 붙은 Service를 만든다.
func newDBApp(t *testing.T) *Service {
	c := testutil.NewDBApp(t)
	return &Service{App: c, Media: &media.Service{App: c}}
}

// newTestCouple은 네컷을 넉넉히 만들 만큼 실타래를 쥐여 준 커플이다. 실타래가 모자란 경우는 testutil.NewTestCouple로 따로 만든다.
func newTestCouple(t *testing.T, a *Service) (core.User, core.User) {
	me, partner := testutil.NewTestCouple(t, a.App)
	grantPoints(t, a, me, 100*SheetPrice)
	grantPoints(t, a, partner, 100*SheetPrice)
	return me, partner
}

func grantPoints(t *testing.T, a *Service, u core.User, amount int) {
	t.Helper()
	if _, err := a.DB.Exec(context.Background(), `insert into point_grants (user_id, amount, reason) values ($1, $2, 'admin')`, u.ID, amount); err != nil {
		t.Fatal(err)
	}
}
