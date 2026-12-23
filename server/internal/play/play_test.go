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

func TestPlayNumbersStay(t *testing.T) {
	a := newDBApp(t)
	me, partner := newTestCouple(t, a)
	create := func(u core.User, title string) PlayItem {
		t.Helper()
		return decode[PlayItem](t, call(t, a.HandleCreatePlay, u, http.MethodPost, "/api/plays", "", strings.NewReader(`{"title":"`+title+`","category":"movie","seenOn":null}`)))
	}
	// 번호를 저장하기 전에 추가한 것은 추가한 순서대로 번호가 붙는다.
	ctx := context.Background()
	if _, err := a.DB.Exec(ctx, `insert into play_items (couple_id, author_id, title, category, created_at) values
		($1, $2, '둘째', 'movie', now() - interval '1 day'), ($1, $2, '첫째', 'show', now() - interval '2 days')`, me.CoupleID, me.ID); err != nil {
		t.Fatal(err)
	}
	for range 2 {
		if _, err := a.DB.Exec(ctx, core.SchemaSQL); err != nil {
			t.Fatal(err)
		}
	}
	third := create(me, "셋째")
	if rec := call(t, a.HandleDeletePlay, me, http.MethodDelete, "/api/plays/"+third.ID, third.ID, nil); rec.Code != http.StatusNoContent {
		t.Fatalf("지우기 %d", rec.Code)
	}
	create(partner, "넷째")
	want := map[string]int{"첫째": 1, "둘째": 2, "넷째": 4}
	got := listPlays(t, a, me)
	if len(got) != len(want) {
		t.Fatalf("목록 = %+v", got)
	}
	for _, item := range got {
		if item.No != want[item.Title] {
			t.Errorf("%s: %d번이어야 하는데 %d번입니다", item.Title, want[item.Title], item.No)
		}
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

func TestPlaySeenMarkAndNote(t *testing.T) {
	a := newDBApp(t)
	me, partner := newTestCouple(t, a)
	stranger, _ := newTestCouple(t, a)
	notes := func(to core.User) []string {
		t.Helper()
		flushPushes(a, me)
		flushPushes(a, partner)
		var titles []string
		if err := a.DB.QueryRow(context.Background(), `select coalesce(array_agg(title order by created_at, id), '{}') from inbox_items where user_id = $1 and title like '%체크했어요'`, to.ID).Scan(&titles); err != nil {
			t.Fatal(err)
		}
		return titles
	}
	wish := decode[PlayItem](t, call(t, a.HandleCreatePlay, me, http.MethodPost, "/", "", strings.NewReader(`{"title":"레미제라블","category":"show","memo":"","seenOn":null}`)))
	if wish.SeenBy != nil || wish.SeenAt != nil {
		t.Fatalf("안 본 것에는 체크한 사람이 없어야 합니다: %+v", wish)
	}
	set := func(u core.User, body string) PlayItem {
		t.Helper()
		return decode[PlayItem](t, call(t, a.HandleSetPlaySeen, u, http.MethodPut, "/", wish.ID, strings.NewReader(body)))
	}

	checked := set(partner, `{"seen":true,"seenOn":"2026-01-02"}`)
	if checked.SeenBy == nil || *checked.SeenBy != partner.ID || checked.SeenAt == nil {
		t.Fatalf("체크한 사람과 때가 남아야 합니다: %+v", checked)
	}
	if got, want := notes(me), []string{partner.Nickname + "님이 놀도감에 본 공연을 체크했어요"}; !slices.Equal(got, want) {
		t.Fatalf("봤다고 체크하면 상대에게 한 번 알려야 합니다: %v", got)
	}
	moved := decode[PlayItem](t, call(t, a.HandleUpdatePlay, me, http.MethodPut, "/", wish.ID, strings.NewReader(`{"title":"레미제라블","category":"show","memo":"","seenOn":"2026-01-03"}`)))
	if *moved.SeenOn != "2026-01-03" || *moved.SeenBy != partner.ID || len(notes(partner)) != 0 {
		t.Fatalf("본 날을 고치기만 하면 처음 체크한 사람을 그대로 두고 알리지 않아야 합니다: %+v", moved)
	}

	if undone := set(me, `{"seen":false,"seenOn":"2026-01-03"}`); undone.SeenBy != nil || undone.SeenAt != nil {
		t.Fatalf("체크를 풀면 체크한 사람도 비워야 합니다: %+v", undone)
	}
	mark, _ := json.Marshal(map[string]any{"by": checked.SeenBy, "at": checked.SeenAt})
	restored := set(me, `{"seen":true,"seenOn":"2026-01-03","restore":`+string(mark)+`}`)
	if *restored.SeenBy != partner.ID || !restored.SeenAt.Equal(*checked.SeenAt) || len(notes(partner)) != 0 {
		t.Fatalf("되돌리면 체크한 사람과 때까지 돌아오고 알리지 않아야 합니다: %+v", restored)
	}
	set(me, `{"seen":false}`)
	if other := set(me, `{"seen":true,"seenOn":"2026-01-03","restore":{"by":"`+stranger.ID+`","at":null}}`); other.SeenBy != nil || other.SeenAt != nil {
		t.Fatalf("이 커플이 아닌 사람은 체크한 사람으로 적지 않아야 합니다: %+v", other)
	}

	set(me, `{"seen":false}`)
	call(t, a.HandleUpdatePlay, me, http.MethodPut, "/", wish.ID, strings.NewReader(`{"title":"레미제라블","category":"show","memo":"","seenOn":"2026-01-03"}`))
	if got := notes(partner); len(got) != 1 {
		t.Fatalf("수정 창에서 본 날을 처음 적어도 알려야 합니다: %v", got)
	}
}

func TestPlayUpdateConflict(t *testing.T) {
	a := newDBApp(t)
	me, partner := newTestCouple(t, a)
	opened := decode[PlayItem](t, call(t, a.HandleCreatePlay, me, http.MethodPost, "/api/plays", "", strings.NewReader(`{"title":"위키드","category":"show","memo":"","seenOn":null}`)))
	update := func(memo string, base *time.Time) *httptest.ResponseRecorder {
		t.Helper()
		in := map[string]any{"title": "위키드", "category": "show", "memo": memo, "seenOn": nil}
		if base != nil {
			in["baseUpdatedAt"] = base
		}
		body, _ := json.Marshal(in)
		return call(t, a.HandleUpdatePlay, me, http.MethodPut, "/", opened.ID, bytes.NewReader(body))
	}
	checked := decode[PlayItem](t, call(t, a.HandleSetPlaySeen, partner, http.MethodPut, "/", opened.ID, strings.NewReader(`{"seen":true,"seenOn":"2026-01-02"}`)))
	if rec := update("옥주현 회차", &opened.UpdatedAt); rec.Code != http.StatusConflict {
		t.Fatalf("창을 연 뒤에 상대가 체크했으면 막아야 합니다: %d %s", rec.Code, rec.Body)
	}
	if got := listPlays(t, a, me)[0]; got.SeenOn == nil || *got.SeenOn != "2026-01-02" || got.Memo != "" {
		t.Fatalf("막은 저장이 상대가 남긴 체크를 건드리면 안 됩니다: %+v", got)
	}
	poster := decode[PlayItem](t, call(t, a.HandlePutPlayPoster, partner, http.MethodPost, "/", opened.ID, bytes.NewReader(testJPEG(t))))
	if rec := update("옥주현 회차", &checked.UpdatedAt); rec.Code != http.StatusConflict {
		t.Fatalf("창을 연 뒤에 상대가 포스터를 올렸으면 막아야 합니다: %d %s", rec.Code, rec.Body)
	}
	if rec := update("옥주현 회차", &poster.UpdatedAt); rec.Code != http.StatusOK {
		t.Fatalf("그사이 바뀌지 않았으면 저장돼야 합니다: %d %s", rec.Code, rec.Body)
	}
	if rec := update("예전 화면", nil); rec.Code != http.StatusOK || decode[PlayItem](t, rec).Memo != "예전 화면" {
		t.Fatalf("baseUpdatedAt을 안 보내는 예전 화면은 지금처럼 저장돼야 합니다: %d %s", rec.Code, rec.Body)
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
	flushPushes(a, me)

	var path string
	if err := a.DB.QueryRow(context.Background(), `select path from inbox_items where user_id = $1 and kind = $2`, partner.ID, core.PushPlay).Scan(&path); err != nil {
		t.Fatal(err)
	}
	if path != "/gifts/plays?item="+created.ID {
		t.Fatalf("놀도감 알림이 그 카드를 가리켜야 한다: %s", path)
	}
}

func TestPlayPlace(t *testing.T) {
	a := newDBApp(t)
	me, _ := newTestCouple(t, a)
	rec := call(t, a.HandleCreatePlay, me, http.MethodPost, "/api/plays", "", strings.NewReader(`{"title":"호프","category":"movie","seenOn":null,"place":{"label":"씨네큐브","address":"서울 종로구","lat":37.569512345,"lng":126.9726}}`))
	created := decode[PlayItem](t, rec)
	if rec.Code != http.StatusCreated || created.Place == nil || created.Place.Label != "씨네큐브" || created.Place.Lat != 37.5695 || created.MapHidden {
		t.Fatalf("장소를 붙여 추가하지 못했다: %d %s", rec.Code, rec.Body)
	}
	update := func(body string) PlayItem {
		t.Helper()
		rec := call(t, a.HandleUpdatePlay, me, http.MethodPut, "/api/plays/"+created.ID, created.ID, strings.NewReader(body))
		if rec.Code != http.StatusOK {
			t.Fatalf("수정하기 %d %s", rec.Code, rec.Body)
		}
		return decode[PlayItem](t, rec)
	}
	if _, err := a.DB.Exec(context.Background(), `update play_items set map_hidden = true where id::text = $1`, created.ID); err != nil {
		t.Fatal(err)
	}
	if kept := update(`{"title":"호프","category":"movie","seenOn":null}`); kept.Place == nil || !kept.MapHidden {
		t.Fatalf("장소를 안 보내면 그대로 둬야 한다: %+v", kept)
	}
	if kept := update(`{"title":"호프","category":"movie","seenOn":null,"place":{"label":"씨네큐브","address":"서울 종로구","lat":37.5695,"lng":126.9726}}`); !kept.MapHidden {
		t.Fatalf("같은 장소를 다시 보내면 뽑은 채로 둬야 한다: %+v", kept)
	}
	if moved := update(`{"title":"호프","category":"movie","seenOn":null,"place":{"label":"메가박스","address":"","lat":37.5,"lng":127}}`); moved.Place == nil || moved.Place.Label != "메가박스" || moved.MapHidden {
		t.Fatalf("장소를 바꾸면 지도에 다시 떠야 한다: %+v", moved)
	}
	if removed := update(`{"title":"호프","category":"movie","seenOn":null,"place":null}`); removed.Place != nil {
		t.Fatalf("null이면 장소를 빼야 한다: %+v", removed)
	}
	if rec := call(t, a.HandleCreatePlay, me, http.MethodPost, "/api/plays", "", strings.NewReader(`{"title":"x","category":"movie","place":{"label":"x","lat":200,"lng":0}}`)); rec.Code != http.StatusBadRequest {
		t.Fatalf("좌표가 틀리면 막아야 한다: %d", rec.Code)
	}
}

func TestPlaySchedules(t *testing.T) {
	a := newDBApp(t)
	me, _ := newTestCouple(t, a)
	created := decode[PlayItem](t, call(t, a.HandleCreatePlay, me, http.MethodPost, "/api/plays", "", strings.NewReader(`{"title":"호프","category":"movie","seenOn":null}`)))
	if created.Schedules == nil || len(created.Schedules) != 0 {
		t.Fatalf("이은 일정이 없으면 빈 목록이어야 한다: %+v", created.Schedules)
	}
	if _, err := a.DB.Exec(context.Background(), `insert into schedules (couple_id, author_id, title, starts_on, ends_on, start_time, play_id)
		values ($1, $2, '두 번째', '2026-12-30', '2026-12-30', null, $3), ($1, $2, '첫 번째', '2026-12-24', '2026-12-24', '19:30', $3)`, me.CoupleID, me.ID, created.ID); err != nil {
		t.Fatal(err)
	}
	got := listPlays(t, a, me)[0].Schedules
	if len(got) != 2 || got[0].Title != "첫 번째" || got[0].StartsOn != "2026-12-24" || got[0].StartTime == nil || *got[0].StartTime != "19:30" || got[1].StartTime != nil || got[1].Repeats {
		t.Fatalf("이은 일정 = %+v", got)
	}
}
