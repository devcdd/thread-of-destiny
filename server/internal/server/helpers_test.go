package server

import (
	"testing"

	"thread-of-destiny/server/internal/core"
	"thread-of-destiny/server/internal/testutil"
)

// newDBApp은 운영과 같은 조립으로 테스트 DB에 붙은 Service를 만든다.
func newDBApp(t *testing.T) *Service { return newServices(testutil.NewDBApp(t)) }

func newTestUser(t *testing.T, a *Service) core.User { return testutil.NewTestUser(t, a.App) }

func newTestCouple(t *testing.T, a *Service) (core.User, core.User) {
	return testutil.NewTestCouple(t, a.App)
}
