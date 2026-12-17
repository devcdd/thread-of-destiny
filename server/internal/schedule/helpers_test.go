package schedule

import (
	"testing"

	"thread-of-destiny/server/internal/core"
	"thread-of-destiny/server/internal/gifts"
	"thread-of-destiny/server/internal/testutil"
)

// newDBApp은 테스트마다 새 스키마를 쓰는 DB에 붙은 Service를 만든다.
func newDBApp(t *testing.T) *Service {
	c := testutil.NewDBApp(t)
	return &Service{App: c, Gifts: &gifts.Service{App: c}}
}

func newTestUser(t *testing.T, a *Service) core.User { return testutil.NewTestUser(t, a.App) }

func newTestCouple(t *testing.T, a *Service) (core.User, core.User) {
	return testutil.NewTestCouple(t, a.App)
}

func mustDay(t *testing.T, s string) core.Day {
	t.Helper()
	d, err := core.ParseDay(s)
	if err != nil {
		t.Fatal(err)
	}
	return d
}
