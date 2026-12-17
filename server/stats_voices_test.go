package main

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"testing"
	"time"
)

// newTestCouple은 두 사람을 한 커플로 묶어 돌려준다.
func newTestCouple(t *testing.T, a *app) (user, user) {
	t.Helper()
	ctx := context.Background()
	var coupleID string
	if err := a.db.QueryRow(ctx, `insert into couples (started_on) values (current_date) returning id::text`).Scan(&coupleID); err != nil {
		t.Fatal(err)
	}
	pair := [2]user{}
	for i := range pair {
		u := newTestUser(t, a)
		if _, err := a.db.Exec(ctx, `update users set couple_id = $1 where id = $2`, coupleID, u.ID); err != nil {
			t.Fatal(err)
		}
		u.CoupleID = &coupleID
		pair[i] = u
	}
	return pair[0], pair[1]
}

func addVoiceComment(t *testing.T, a *app, entryAuthor, author user, day string, at time.Time) string {
	t.Helper()
	ctx := context.Background()
	var entryID, commentID string
	if err := a.db.QueryRow(ctx, `insert into entries (user_id, day, body) values ($1, $2, '글')
		on conflict (user_id, day) do update set body = excluded.body returning id::text`, entryAuthor.ID, day).Scan(&entryID); err != nil {
		t.Fatal(err)
	}
	if err := a.db.QueryRow(ctx, `insert into comments (entry_id, user_id, body, created_at, voice_id, voice_ms, voice_ext, voice_wave)
		values ($1, $2, '', $3, gen_random_uuid(), 3200, 'm4a', '\x0102'::bytea) returning id::text`, entryID, author.ID, at).Scan(&commentID); err != nil {
		t.Fatal(err)
	}
	return commentID
}

func getStatsVoices(t *testing.T, a *app, u user, query string) (ids []string, next *int) {
	t.Helper()
	r := httptest.NewRequest(http.MethodGet, "/api/stats/voices?offset="+query, nil)
	rec := httptest.NewRecorder()
	handler(a.handleStatsVoices).ServeHTTP(rec, r.WithContext(context.WithValue(r.Context(), ctxKey{}, u)))
	if rec.Code != http.StatusOK {
		t.Fatalf("status = %d: %s", rec.Code, rec.Body)
	}
	var body struct {
		Voices []galleryVoice `json:"voices"`
		Next   *int           `json:"nextOffset"`
	}
	if err := json.Unmarshal(rec.Body.Bytes(), &body); err != nil {
		t.Fatal(err)
	}
	for _, v := range body.Voices {
		if v.Voice.URL == "" || v.Voice.DurationMs != 3200 || len(v.Voice.Wave) != 2 {
			t.Fatalf("음성 정보가 비었습니다: %+v", v)
		}
		ids = append(ids, v.ID)
	}
	return ids, body.Next
}

func TestStatsVoicesListsOwnCoupleNewestFirst(t *testing.T) {
	a := newDBApp(t)
	me, partner := newTestCouple(t, a)
	other, _ := newTestCouple(t, a)
	base := time.Date(2026, 12, 1, 12, 0, 0, 0, time.UTC)
	older := addVoiceComment(t, a, me, partner, "2026-12-01", base)
	newer := addVoiceComment(t, a, partner, me, "2026-12-02", base.Add(time.Hour))
	addVoiceComment(t, a, other, other, "2026-12-02", base.Add(2*time.Hour))
	if _, err := a.db.Exec(context.Background(), `insert into comments (entry_id, user_id, body)
		select id, $1, '글 댓글' from entries where user_id = $1`, me.ID); err != nil {
		t.Fatal(err)
	}

	ids, next := getStatsVoices(t, a, me, "0")
	if len(ids) != 2 || ids[0] != newer || ids[1] != older || next != nil {
		t.Fatalf("ids = %v next = %v, want [%s %s] nil", ids, next, newer, older)
	}
	if ids, _ := getStatsVoices(t, a, me, "0&who=mine"); len(ids) != 1 || ids[0] != newer {
		t.Fatalf("내 것 = %v, want [%s]", ids, newer)
	}
	if ids, _ := getStatsVoices(t, a, me, "0&who=partner"); len(ids) != 1 || ids[0] != older {
		t.Fatalf("상대 것 = %v, want [%s]", ids, older)
	}
	r := httptest.NewRequest(http.MethodGet, "/api/stats/voices?who=both", nil)
	rec := httptest.NewRecorder()
	handler(a.handleStatsVoices).ServeHTTP(rec, r.WithContext(context.WithValue(r.Context(), ctxKey{}, me)))
	if rec.Code != http.StatusBadRequest {
		t.Fatalf("who=both = %d, want 400", rec.Code)
	}
}

func TestStatsVoicesPages(t *testing.T) {
	a := newDBApp(t)
	me, partner := newTestCouple(t, a)
	base := time.Date(2026, 11, 1, 12, 0, 0, 0, time.UTC)
	for i := range statsVoicesPage + 1 {
		addVoiceComment(t, a, partner, me, base.AddDate(0, 0, i).Format("2006-01-02"), base.AddDate(0, 0, i))
	}
	first, next := getStatsVoices(t, a, me, "0")
	if len(first) != statsVoicesPage || next == nil || *next != statsVoicesPage {
		t.Fatalf("첫 쪽 %d개 next = %v", len(first), next)
	}
	rest, next := getStatsVoices(t, a, me, "30")
	if len(rest) != 1 || next != nil {
		t.Fatalf("둘째 쪽 %d개 next = %v", len(rest), next)
	}
	r := httptest.NewRequest(http.MethodGet, "/api/stats/voices?offset=-1", nil)
	rec := httptest.NewRecorder()
	handler(a.handleStatsVoices).ServeHTTP(rec, r.WithContext(context.WithValue(r.Context(), ctxKey{}, me)))
	if rec.Code != http.StatusBadRequest {
		t.Fatalf("offset=-1 = %d, want 400", rec.Code)
	}
}

func TestStatsPhotosFiltersByAuthor(t *testing.T) {
	a := newDBApp(t)
	me, partner := newTestCouple(t, a)
	ctx := context.Background()
	photoOf := func(author user) string {
		var id string
		if err := a.db.QueryRow(ctx, `with e as (insert into entries (user_id, day, body) values ($1, current_date, '글') returning id)
			insert into entry_photos (entry_id, width, height, bytes) select id, 10, 10, 1 from e returning id::text`, author.ID).Scan(&id); err != nil {
			t.Fatal(err)
		}
		return id
	}
	mine, theirs := photoOf(me), photoOf(partner)
	for who, want := range map[string][]string{"": {mine, theirs}, "mine": {mine}, "partner": {theirs}} {
		r := httptest.NewRequest(http.MethodGet, "/api/stats/photos?who="+who, nil)
		rec := httptest.NewRecorder()
		handler(a.handleStatsPhotos).ServeHTTP(rec, r.WithContext(context.WithValue(r.Context(), ctxKey{}, me)))
		var body struct {
			Photos []galleryPhoto `json:"photos"`
		}
		if err := json.Unmarshal(rec.Body.Bytes(), &body); err != nil {
			t.Fatal(err)
		}
		got := map[string]bool{}
		for _, p := range body.Photos {
			got[p.ID] = true
		}
		if len(got) != len(want) {
			t.Errorf("who=%q 사진 %d장, want %d", who, len(got), len(want))
		}
		for _, id := range want {
			if !got[id] {
				t.Errorf("who=%q에 %s가 없습니다", who, id)
			}
		}
	}
}
