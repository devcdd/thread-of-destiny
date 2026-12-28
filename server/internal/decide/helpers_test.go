package decide

import (
	"context"
	"encoding/json"
	"net/http"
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
	app := testutil.NewDBApp(t)
	return &Service{App: app, Chat: &chat.Service{App: app}}
}

func newTestCouple(t *testing.T, a *Service) (core.User, core.User) {
	return testutil.NewTestCouple(t, a.App)
}

// call은 u로 로그인한 요청을 h에 보낸다. id가 있으면 경로의 {id}로 넣는다. 답이 질문이면 풀어서 준다.
func call(t *testing.T, h httpx.Handler, u core.User, method, id, body string) (int, questionDetail) {
	t.Helper()
	return callPath(t, h, u, method, map[string]string{"id": id}, body)
}

func callPath(t *testing.T, h httpx.Handler, u core.User, method string, path map[string]string, body string) (int, questionDetail) {
	t.Helper()
	r := httptest.NewRequest(method, "/api/questions/"+path["id"], strings.NewReader(body))
	for name, value := range path {
		r.SetPathValue(name, value)
	}
	r = r.WithContext(context.WithValue(r.Context(), core.CtxKey{}, u))
	rec := httptest.NewRecorder()
	h.ServeHTTP(rec, r)
	var d questionDetail
	if rec.Code < http.StatusMultipleChoices && rec.Code != http.StatusNoContent {
		if err := json.Unmarshal(rec.Body.Bytes(), &d); err != nil {
			t.Fatal(err)
		}
	}
	return rec.Code, d
}

func setQuiet(t *testing.T, a *Service, u core.User, on bool) {
	t.Helper()
	if _, err := a.DB.Exec(context.Background(), `update users set quiet_mode = $2 where id = $1`, u.ID, on); err != nil {
		t.Fatal(err)
	}
}

func clearInbox(t *testing.T, a *Service) {
	t.Helper()
	a.Notifying.Wait()
	if _, err := a.DB.Exec(context.Background(), `delete from inbox_items`); err != nil {
		t.Fatal(err)
	}
}
