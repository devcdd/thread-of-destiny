package geo

import (
	"context"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"thread-of-destiny/server/internal/core"
	"thread-of-destiny/server/internal/httpx"
)

func pullRequest(t *testing.T, a *Service, u core.User, path, id, body string, h httpx.Handler) int {
	t.Helper()
	if path == "" {
		path = "/"
	}
	r := httptest.NewRequest(http.MethodPost, path, strings.NewReader(body))
	r.SetPathValue("id", id)
	r = r.WithContext(context.WithValue(r.Context(), core.CtxKey{}, u))
	rec := httptest.NewRecorder()
	h.ServeHTTP(rec, r)
	return rec.Code
}

func flagsOf(t *testing.T, a *Service, u core.User) []MapFlag {
	t.Helper()
	flags, err := MapFlagsOf(context.Background(), a.DB, u)
	if err != nil {
		t.Fatal(err)
	}
	return flags
}
