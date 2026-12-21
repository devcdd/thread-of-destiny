package server

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"thread-of-destiny/server/internal/core"
	"thread-of-destiny/server/internal/geo"
	"thread-of-destiny/server/internal/httpx"
	"thread-of-destiny/server/internal/schedule"
)

// call은 u로 로그인한 요청으로 h를 부른다.
func call(h httpx.Handler, u core.User, method, path, id, body string) *httptest.ResponseRecorder {
	if path == "" {
		path = "/"
	}
	r := httptest.NewRequest(method, path, strings.NewReader(body))
	r.SetPathValue("id", id)
	r = r.WithContext(context.WithValue(r.Context(), core.CtxKey{}, u))
	rec := httptest.NewRecorder()
	h.ServeHTTP(rec, r)
	return rec
}

func pullRequest(u core.User, path, id, body string, h httpx.Handler) int {
	return call(h, u, http.MethodPost, path, id, body).Code
}

type savedBucket struct {
	ID    string `json:"id"`
	Place *struct {
		FlagID string `json:"flagId"`
	} `json:"place"`
}

// bucketRequest는 method로 담기(POST)와 지우기(DELETE) 핸들러를 부른다.
func bucketRequest(t *testing.T, a *Service, u core.User, method, id, body string) (int, savedBucket) {
	t.Helper()
	h := a.Bucket.HandleDeleteBucket
	if method == http.MethodPost {
		h = a.Bucket.HandleCreateBucket
	}
	rec := call(h, u, method, "/api/bucket/"+id, id, body)
	var item savedBucket
	if rec.Code == http.StatusCreated {
		if err := json.Unmarshal(rec.Body.Bytes(), &item); err != nil {
			t.Fatal(err)
		}
	}
	return rec.Code, item
}

type plantedFlag struct {
	FlagID string        `json:"flagId"`
	Flags  []geo.MapFlag `json:"flags"`
}

func plantFlag(t *testing.T, a *Service, u core.User, body string) (int, plantedFlag) {
	t.Helper()
	rec := call(a.Geo.HandlePlantFlag, u, http.MethodPost, "/api/map/flags", "", body)
	var planted plantedFlag
	if rec.Code == http.StatusOK {
		if err := json.Unmarshal(rec.Body.Bytes(), &planted); err != nil {
			t.Fatal(err)
		}
	}
	return rec.Code, planted
}

func flagsOf(t *testing.T, a *Service, u core.User) []geo.MapFlag {
	t.Helper()
	flags, err := geo.MapFlagsOf(context.Background(), a.DB, u)
	if err != nil {
		t.Fatal(err)
	}
	return flags
}

func schedulePlaces(t *testing.T, a *Service, u core.User) []schedule.Schedule {
	t.Helper()
	rec := call(a.Schedule.HandleListSchedulePlaces, u, http.MethodGet, "/api/schedules/places", "", "")
	var body struct {
		Schedules []schedule.Schedule `json:"schedules"`
	}
	if err := json.Unmarshal(rec.Body.Bytes(), &body); err != nil || rec.Code != http.StatusOK {
		t.Fatalf("장소 일정 목록: %d %s", rec.Code, rec.Body)
	}
	return body.Schedules
}
