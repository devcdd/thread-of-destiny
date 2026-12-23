package play

import (
	"bytes"
	"context"
	"encoding/json"
	"image"
	"image/color"
	"image/jpeg"
	"io"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"slices"
	"strings"
	"testing"
	"time"

	"thread-of-destiny/server/internal/core"
	"thread-of-destiny/server/internal/httpx"
)

func TestCleanPlayTitle(t *testing.T) {
	if got, err := cleanPlayTitle("  어벤져스:   둠스데이 \n"); err != nil || got != "어벤져스: 둠스데이" {
		t.Fatalf("cleanPlayTitle = %q, %v", got, err)
	}
	if _, err := cleanPlayTitle(" "); err == nil {
		t.Fatal("빈 제목을 받아들였습니다")
	}
	if _, err := cleanPlayTitle(strings.Repeat("가", playTitleMaxRunes+1)); err == nil {
		t.Fatal("너무 긴 제목을 받아들였습니다")
	}
}

func TestParseSeenOn(t *testing.T) {
	today := time.Date(2026, 12, 18, 0, 0, 0, 0, time.UTC)
	if got, err := parseSeenOn(nil, today); err != nil || got != nil {
		t.Fatalf("안 본 것은 nil이어야 합니다: %v, %v", got, err)
	}
	if _, err := parseSeenOn(new("2026-12-18"), today); err != nil {
		t.Fatalf("오늘 본 것은 받아야 합니다: %v", err)
	}
	for _, s := range []string{"2026-12-19", "", "12월 18일"} {
		if _, err := parseSeenOn(&s, today); err == nil {
			t.Fatalf("parseSeenOn(%q)를 받아들였습니다", s)
		}
	}
}

func TestPushKindsIncludePlay(t *testing.T) {
	if !slices.Contains(core.PushKinds, core.PushPlay) {
		t.Fatal("PushKinds에 play가 없습니다")
	}
}

func asUser(r *http.Request, u core.User) *http.Request {
	return r.WithContext(context.WithValue(r.Context(), core.CtxKey{}, u))
}

func call(t *testing.T, h httpx.Handler, u core.User, method, target, id string, body io.Reader) *httptest.ResponseRecorder {
	t.Helper()
	r := asUser(httptest.NewRequest(method, target, body), u)
	if id != "" {
		r.SetPathValue("id", id)
	}
	rec := httptest.NewRecorder()
	h.ServeHTTP(rec, r)
	return rec
}

func decode[T any](t *testing.T, rec *httptest.ResponseRecorder) T {
	t.Helper()
	var v T
	if err := json.Unmarshal(rec.Body.Bytes(), &v); err != nil {
		t.Fatalf("%d %s: %v", rec.Code, rec.Body, err)
	}
	return v
}

func listPlays(t *testing.T, a *Service, u core.User) []PlayItem {
	t.Helper()
	return decode[struct{ Items []PlayItem }](t, call(t, a.HandleListPlays, u, http.MethodGet, "/api/plays", "", nil)).Items
}

func TestPlayCRUD(t *testing.T) {
	a := newDBApp(t)
	me, partner := newTestCouple(t, a)
	stranger, _ := newTestCouple(t, a)
	today := core.FormatDay(core.DayOf(a.Now()))

	rec := call(t, a.HandleCreatePlay, me, http.MethodPost, "/api/plays", "", strings.NewReader(`{"title":" 호프 ","category":"movie","memo":"","seenOn":"`+today+`"}`))
	if rec.Code != http.StatusCreated {
		t.Fatalf("남기기 %d %s", rec.Code, rec.Body)
	}
	created := decode[PlayItem](t, rec)
	if created.Title != "호프" || created.Category != "movie" || created.SeenOn == nil || *created.SeenOn != today || created.Poster != nil {
		t.Fatalf("남긴 것 = %+v", created)
	}
	seriesFan, _ := newTestCouple(t, a)
	if rec := call(t, a.HandleCreatePlay, seriesFan, http.MethodPost, "/api/plays", "", strings.NewReader(`{"title":"흑백요리사","category":"series","seenOn":null}`)); rec.Code != http.StatusCreated {
		t.Fatalf("시리즈도 담아야 합니다: %d %s", rec.Code, rec.Body)
	}
	if rec := call(t, a.HandleCreatePlay, me, http.MethodPost, "/api/plays", "", strings.NewReader(`{"title":"뮤지컬","category":"concert","seenOn":"`+today+`"}`)); rec.Code != http.StatusBadRequest {
		t.Fatalf("모르는 카테고리는 막아야 합니다: %d", rec.Code)
	}

	rec = call(t, a.HandleUpdatePlay, partner, http.MethodPut, "/api/plays/"+created.ID, created.ID, strings.NewReader(`{"title":"호프","category":"movie","memo":"팝콘 다 먹음","seenOn":"2026-01-02"}`))
	if updated := decode[PlayItem](t, rec); rec.Code != http.StatusOK || updated.Memo != "팝콘 다 먹음" || updated.SeenOn == nil || *updated.SeenOn != "2026-01-02" {
		t.Fatalf("상대도 고칠 수 있어야 합니다: %d %+v", rec.Code, updated)
	}
	if rec := call(t, a.HandleUpdatePlay, stranger, http.MethodPut, "/api/plays/"+created.ID, created.ID, strings.NewReader(`{"title":"x","category":"show","seenOn":"2026-01-02"}`)); rec.Code != http.StatusNotFound {
		t.Fatalf("다른 커플은 고치지 못해야 합니다: %d", rec.Code)
	}
	if got := listPlays(t, a, stranger); len(got) != 0 {
		t.Fatalf("다른 커플의 놀도감이 보입니다: %+v", got)
	}

	jpg := testJPEG(t)
	rec = call(t, a.HandlePutPlayPoster, me, http.MethodPost, "/api/plays/"+created.ID+"/poster", created.ID, bytes.NewReader(jpg))
	withPoster := decode[PlayItem](t, rec)
	if rec.Code != http.StatusOK || withPoster.Poster == nil {
		t.Fatalf("포스터 올리기 %d %s", rec.Code, rec.Body)
	}
	posterFile := filepath.Join(a.Cfg.PhotoDir, withPoster.Poster.ID+".jpg")
	if _, err := os.Stat(posterFile); err != nil {
		t.Fatalf("포스터 파일이 없습니다: %v", err)
	}

	if rec := call(t, a.HandleDeletePlay, partner, http.MethodDelete, "/api/plays/"+created.ID, created.ID, nil); rec.Code != http.StatusNoContent {
		t.Fatalf("지우기 %d", rec.Code)
	}
	if _, err := os.Stat(posterFile); !os.IsNotExist(err) {
		t.Fatalf("지우면 포스터 파일도 지워야 합니다: %v", err)
	}
	if got := listPlays(t, a, me); len(got) != 0 {
		t.Fatalf("지운 뒤 목록 = %+v", got)
	}
}

func testJPEG(t *testing.T) []byte {
	t.Helper()
	img := image.NewRGBA(image.Rect(0, 0, 20, 30))
	for x := range 20 {
		for y := range 30 {
			img.Set(x, y, color.RGBA{200, 140, 150, 255})
		}
	}
	var buf bytes.Buffer
	if err := jpeg.Encode(&buf, img, nil); err != nil {
		t.Fatal(err)
	}
	return buf.Bytes()
}

func TestPlaySeenToggle(t *testing.T) {
	a := newDBApp(t)
	me, partner := newTestCouple(t, a)
	stranger, _ := newTestCouple(t, a)
	today := core.FormatDay(core.DayOf(a.Now()))

	rec := call(t, a.HandleCreatePlay, me, http.MethodPost, "/api/plays", "", strings.NewReader(`{"title":"레미제라블","category":"show","memo":"","seenOn":null}`))
	wish := decode[PlayItem](t, rec)
	if rec.Code != http.StatusCreated || wish.SeenOn != nil {
		t.Fatalf("안 본 것으로 담아야 합니다: %d %s", rec.Code, rec.Body)
	}
	setSeen := func(u core.User, seen string) (int, PlayItem) {
		rec := call(t, a.HandleSetPlaySeen, u, http.MethodPut, "/", wish.ID, strings.NewReader(`{"seen":`+seen+`}`))
		if rec.Code != http.StatusOK {
			return rec.Code, PlayItem{}
		}
		return rec.Code, decode[PlayItem](t, rec)
	}
	if _, got := setSeen(partner, "true"); got.SeenOn == nil || *got.SeenOn != today {
		t.Fatalf("봤다고 체크하면 오늘이 본 날이어야 합니다: %+v", got)
	}
	if _, err := a.DB.Exec(context.Background(), `update play_items set seen_on = '2026-01-02' where id = $1`, wish.ID); err != nil {
		t.Fatal(err)
	}
	if _, got := setSeen(me, "true"); got.SeenOn == nil || *got.SeenOn != "2026-01-02" {
		t.Fatalf("이미 본 것을 다시 체크해도 본 날을 바꾸지 않아야 합니다: %+v", got)
	}
	rec = call(t, a.HandleSetPlaySeen, me, http.MethodPut, "/", wish.ID, strings.NewReader(`{"seen":true,"seenOn":"2025-12-24"}`))
	if got := decode[PlayItem](t, rec); got.SeenOn == nil || *got.SeenOn != "2025-12-24" {
		t.Fatalf("고른 날을 본 날로 넣어야 합니다: %d %s", rec.Code, rec.Body)
	}
	if rec := call(t, a.HandleSetPlaySeen, me, http.MethodPut, "/", wish.ID, strings.NewReader(`{"seen":true,"seenOn":"2999-01-01"}`)); rec.Code != http.StatusBadRequest {
		t.Fatalf("앞날은 고르지 못해야 합니다: %d", rec.Code)
	}
	if rec := call(t, a.HandleSetPlaySeen, me, http.MethodPut, "/", wish.ID, strings.NewReader(`{"seen":false,"seenOn":"2026-01-02"}`)); rec.Code != http.StatusConflict {
		t.Fatalf("화면에 보이던 날과 다른 날이 적혀 있으면 지우지 않아야 합니다: %d %s", rec.Code, rec.Body)
	}
	rec = call(t, a.HandleSetPlaySeen, me, http.MethodPut, "/", wish.ID, strings.NewReader(`{"seen":false,"seenOn":"2025-12-24"}`))
	if got := decode[PlayItem](t, rec); rec.Code != http.StatusOK || got.SeenOn != nil {
		t.Fatalf("화면에 보이던 날 그대로면 체크를 풀어야 합니다: %d %s", rec.Code, rec.Body)
	}
	if _, got := setSeen(me, "true"); got.SeenOn == nil {
		t.Fatalf("다시 체크하면 본 날이 있어야 합니다: %+v", got)
	}
	if _, got := setSeen(me, "false"); got.SeenOn != nil {
		t.Fatalf("체크를 끄면 본 날을 비워야 합니다: %+v", got)
	}
	if code, _ := setSeen(stranger, "true"); code != http.StatusNotFound {
		t.Fatalf("다른 커플은 체크하지 못해야 합니다: %d", code)
	}
}

func TestPlayCreatedTitle(t *testing.T) {
	if got := playCreatedTitle("도윤", "movie", true); got != "도윤님이 놀도감에 본 영화를 추가했어요" {
		t.Fatal(got)
	}
	if got := playCreatedTitle("도윤", "show", false); got != "도윤님이 놀도감에 볼 공연을 추가했어요" {
		t.Fatal(got)
	}
}

func TestPlayNotePointsAtItem(t *testing.T) {
	a := newDBApp(t)
	me, partner := newTestCouple(t, a)

	rec := call(t, a.HandleCreatePlay, me, http.MethodPost, "/api/plays", "", strings.NewReader(`{"title":"호프","category":"movie","memo":""}`))
	if rec.Code != http.StatusCreated {
		t.Fatalf("남기기 %d %s", rec.Code, rec.Body)
	}
	created := decode[PlayItem](t, rec)
	a.Notifying.Wait()

	var path string
	if err := a.DB.QueryRow(context.Background(), `select path from inbox_items where user_id = $1 and kind = $2`, partner.ID, core.PushPlay).Scan(&path); err != nil {
		t.Fatal(err)
	}
	if path != "/gifts/plays?item="+created.ID {
		t.Fatalf("놀도감 알림이 그 카드를 가리켜야 한다: %s", path)
	}
}
