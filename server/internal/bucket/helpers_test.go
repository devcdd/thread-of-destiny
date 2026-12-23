package bucket

import (
	"testing"

	"thread-of-destiny/server/internal/core"
	"thread-of-destiny/server/internal/food"
	"thread-of-destiny/server/internal/media"
	"thread-of-destiny/server/internal/testutil"
)

// newDBApp은 테스트마다 새 스키마를 쓰는 DB에 붙은 Service를 만든다. 사진 파일은 테스트 임시 폴더에 쓴다.
func newDBApp(t *testing.T) *Service {
	c := testutil.NewDBApp(t)
	c.Cfg.PhotoDir = t.TempDir()
	m := &media.Service{App: c}
	return &Service{App: c, Food: &food.Service{App: c, Media: m}, Media: m}
}

func newTestUser(t *testing.T, a *Service) core.User { return testutil.NewTestUser(t, a.App) }

func newTestCouple(t *testing.T, a *Service) (core.User, core.User) {
	return testutil.NewTestCouple(t, a.App)
}

// flushPushes는 u가 담거나 체크해서 모아 둔 알림을 기다리지 않고 보낸다.
func flushPushes(a *Service, u core.User) {
	if pushes := a.pushes.Take(u.ID); pushes != nil {
		a.sendPush(pushes)
	}
	a.Notifying.Wait()
}
