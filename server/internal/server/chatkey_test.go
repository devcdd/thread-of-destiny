package server

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"thread-of-destiny/server/internal/core"
)

func TestChatKey(t *testing.T) {
	a := newDBApp(t)
	me, partner := newTestCouple(t, a)
	a.Cfg.AdminUserIDs = []string{me.ID}
	routes := a.routes()
	request := func(token, method, path, body string) *httptest.ResponseRecorder {
		t.Helper()
		r := httptest.NewRequest(method, path, strings.NewReader(body))
		r.Header.Set("Authorization", "Bearer "+token)
		rec := httptest.NewRecorder()
		routes.ServeHTTP(rec, r)
		a.Notifying.Wait()
		return rec
	}
	issue := func() string {
		t.Helper()
		rec := call(a.Admin.HandleAdminIssueChatKey, me, http.MethodPost, "", "", "")
		var issued struct{ Key string }
		if err := json.Unmarshal(rec.Body.Bytes(), &issued); err != nil || !strings.HasPrefix(issued.Key, core.ChatKeyPrefix) {
			t.Fatalf("발급: %d %s", rec.Code, rec.Body)
		}
		return issued.Key
	}
	const messages = "/api/chat/messages"
	const message = `{"id":"00000000-0000-4000-8000-000000000001","body":"안녕"}`

	partnerLogin, err := a.SignServerToken("access", partner.ID, time.Hour, core.ServerClaims{})
	if err != nil {
		t.Fatal(err)
	}
	if rec := request(partnerLogin, http.MethodPost, "/api/admin/chat-key", ""); rec.Code != http.StatusNotFound {
		t.Fatalf("어드민이 아니면 발급받을 수 없어야 한다: %d", rec.Code)
	}

	old := issue()
	key := issue()
	if rec := request(old, http.MethodGet, messages, ""); rec.Code != http.StatusUnauthorized {
		t.Fatalf("다시 발급하면 앞의 key는 막혀야 한다: %d", rec.Code)
	}
	if rec := request(key, http.MethodGet, "/api/chat/me", ""); rec.Code != http.StatusOK || !strings.Contains(rec.Body.String(), me.ID) {
		t.Fatalf("내 id: %d %s", rec.Code, rec.Body)
	}
	if rec := request(key, http.MethodPost, "/api/chat/watch", ""); rec.Code != http.StatusNoContent {
		t.Fatalf("보고 있다고 알리기: %d %s", rec.Code, rec.Body)
	}
	if rec := request(key, http.MethodDelete, "/api/chat/watch", ""); rec.Code != http.StatusNoContent {
		t.Fatalf("눈을 뗐다고 알리기: %d %s", rec.Code, rec.Body)
	}
	if rec := request(key, http.MethodPost, messages, message); rec.Code != http.StatusCreated {
		t.Fatalf("보내기: %d %s", rec.Code, rec.Body)
	}
	if rec := request(partnerLogin, http.MethodGet, messages, ""); rec.Code != http.StatusOK || !strings.Contains(rec.Body.String(), "안녕") {
		t.Fatalf("로그인한 상대에게 보여야 한다: %d %s", rec.Code, rec.Body)
	}
	for _, path := range []string{"/api/me", "/api/calendar", "/api/chat/search?q=a", "/api/admin/users", "/api/admin/chat-key"} {
		if rec := request(key, http.MethodGet, path, ""); rec.Code != http.StatusUnauthorized {
			t.Errorf("%s: key로는 채팅 밖을 열 수 없어야 한다: %d", path, rec.Code)
		}
	}

	a.Cfg.AdminUserIDs = nil
	if rec := request(key, http.MethodGet, messages, ""); rec.Code != http.StatusForbidden {
		t.Fatalf("어드민에서 빠지면 막혀야 한다: %d", rec.Code)
	}
	a.Cfg.AdminUserIDs = []string{me.ID}
	if err := core.SignOutEverywhere(context.Background(), a.DB, me.ID); err != nil {
		t.Fatal(err)
	}
	if rec := request(key, http.MethodGet, messages, ""); rec.Code != http.StatusUnauthorized {
		t.Fatalf("모든 기기에서 로그아웃하면 막혀야 한다: %d", rec.Code)
	}

	key = issue()
	if rec := call(a.Admin.HandleAdminRevokeChatKey, me, http.MethodDelete, "", "", ""); rec.Code != http.StatusNoContent {
		t.Fatalf("폐기: %d", rec.Code)
	}
	if rec := request(key, http.MethodGet, messages, ""); rec.Code != http.StatusUnauthorized {
		t.Fatalf("폐기한 key는 막혀야 한다: %d", rec.Code)
	}
}
