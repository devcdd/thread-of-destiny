package gifts

import (
	"context"
	"net/http/httptest"
	"strings"
	"testing"

	"thread-of-destiny/server/internal/chat"
	"thread-of-destiny/server/internal/core"
	"thread-of-destiny/server/internal/httpx"
	"thread-of-destiny/server/internal/testutil"
)

// newDBApp은 테스트마다 새 스키마를 쓰는 DB에 붙은 Service를 만든다.
func newDBApp(t *testing.T) *Service {
	c := testutil.NewDBApp(t)
	return &Service{App: c, Chat: &chat.Service{App: c}}
}

func newTestCouple(t *testing.T, a *Service) (core.User, core.User) {
	return testutil.NewTestCouple(t, a.App)
}

// call은 u가 로그인한 요청을 핸들러에 보낸다. id는 주소의 {id}다.
func call(handler httpx.Handler, u core.User, method, id, body string) *httptest.ResponseRecorder {
	r := httptest.NewRequest(method, "/", strings.NewReader(body))
	r.SetPathValue("id", id)
	r = r.WithContext(context.WithValue(r.Context(), core.CtxKey{}, u))
	rec := httptest.NewRecorder()
	handler.ServeHTTP(rec, r)
	return rec
}
