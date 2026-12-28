package account

import (
	"context"
	"net/http/httptest"
	"strings"
	"testing"

	"thread-of-destiny/server/internal/chat"
	"thread-of-destiny/server/internal/core"
	"thread-of-destiny/server/internal/decide"
	"thread-of-destiny/server/internal/geo"
	"thread-of-destiny/server/internal/httpx"
	"thread-of-destiny/server/internal/media"
	"thread-of-destiny/server/internal/testutil"
)

// newDBApp은 테스트마다 새 스키마를 쓰는 DB에 붙은 Service를 만든다.
func newDBApp(t *testing.T) *Service {
	c := testutil.NewDBApp(t)
	return &Service{App: c, Chat: &chat.Service{App: c}, Decide: &decide.Service{App: c}, Geo: &geo.Service{App: c}, Media: &media.Service{App: c}}
}

func newTestUser(t *testing.T, a *Service) core.User { return testutil.NewTestUser(t, a.App) }

func newTestCouple(t *testing.T, a *Service) (core.User, core.User) {
	return testutil.NewTestCouple(t, a.App)
}

// call은 u로 로그인한 요청으로 핸들러를 부른다. 주소에서 읽는 값은 이름과 값을 번갈아 넘긴다.
func call(h httpx.Handler, u core.User, method, body string, pathValues ...string) *httptest.ResponseRecorder {
	r := httptest.NewRequest(method, "/", strings.NewReader(body))
	for i := 0; i+1 < len(pathValues); i += 2 {
		r.SetPathValue(pathValues[i], pathValues[i+1])
	}
	rec := httptest.NewRecorder()
	h.ServeHTTP(rec, r.WithContext(context.WithValue(r.Context(), core.CtxKey{}, u)))
	return rec
}

func countRows(t *testing.T, a *Service, query string, args ...any) int {
	t.Helper()
	var n int
	if err := a.DB.QueryRow(context.Background(), query, args...).Scan(&n); err != nil {
		t.Fatal(err)
	}
	return n
}

func mustExec(t *testing.T, a *Service, query string, args ...any) {
	t.Helper()
	if _, err := a.DB.Exec(context.Background(), query, args...); err != nil {
		t.Fatal(err)
	}
}
