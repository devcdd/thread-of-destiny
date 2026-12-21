package play

import (
	"context"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"thread-of-destiny/server/internal/core"
	"thread-of-destiny/server/internal/ratelimit"
)

// withFakeTMDB는 검색과 포스터를 흉내 내는 서버를 붙이고, 받은 검색 요청을 돌려준다.
func withFakeTMDB(t *testing.T, a *Service, key string) *[]*http.Request {
	t.Helper()
	jpg := testJPEG(t)
	var searches []*http.Request
	fake := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		switch {
		case r.URL.Path == "/3/search/movie":
			searches = append(searches, r)
			w.Write([]byte(`{"results":[
				{"id":1,"title":"호프","original_title":"Hope","release_date":"2025-07-01","poster_path":"/hope.jpg"},
				{"id":2,"title":"포스터 없음","original_title":"No Poster","release_date":"","poster_path":null},
				{"id":3,"title":"이상한 경로","original_title":"Odd","release_date":"","poster_path":"/../etc/passwd"}
			]}`))
		case r.URL.Path == "/3/search/tv":
			searches = append(searches, r)
			w.Write([]byte(`{"results":[{"id":7,"name":"흑백요리사","original_name":"Culinary Class Wars","first_air_date":"2024-09-17","poster_path":"/chef.jpg"}]}`))
		case r.URL.Path == "/t/p/"+tmdbPosterSize+"/hope.jpg":
			w.Write(jpg)
		default:
			http.NotFound(w, r)
		}
	}))
	t.Cleanup(fake.Close)
	a.Cfg.TMDBAPIKey = key
	a.HTTPClient = fake.Client()
	a.TMDBAPIBase, a.TMDBImageBase = fake.URL, fake.URL
	a.MovieSearchLimiter = ratelimit.New(30, time.Minute)
	return &searches
}

func withPremiumLevel(t *testing.T, a *Service, u core.User, level core.PremiumLevel) core.User {
	t.Helper()
	if _, err := a.DB.Exec(context.Background(), `update users set premium_level = $2, premium_since = now() where id = $1`, u.ID, string(level)); err != nil {
		t.Fatal(err)
	}
	u, err := a.GetUser(context.Background(), u.ID)
	if err != nil {
		t.Fatal(err)
	}
	return u
}

func TestSearchMoviesOnlySuperPremium(t *testing.T) {
	a := newDBApp(t)
	me, partner := newTestCouple(t, a)
	searches := withFakeTMDB(t, a, "v3-key")
	premium := withPremiumLevel(t, a, partner, core.LevelPremium)

	for _, u := range []core.User{me, premium} {
		if rec := call(t, a.HandleSearchMovies, u, http.MethodGet, "/api/plays/movies?q=호프", "", nil); rec.Code != http.StatusForbidden {
			t.Fatalf("슈퍼 프리미엄이 아니면 막아야 합니다(%v): %d", u.PremiumLevel, rec.Code)
		}
	}
	if len(*searches) != 0 {
		t.Fatal("막은 요청이 TMDB까지 갔습니다")
	}

	super := withPremiumLevel(t, a, me, core.LevelSuper)
	rec := call(t, a.HandleSearchMovies, super, http.MethodGet, "/api/plays/movies?q=+호프+", "", nil)
	movies := decode[struct{ Movies []Movie }](t, rec).Movies
	if rec.Code != http.StatusOK || len(movies) != 3 {
		t.Fatalf("검색 %d %s", rec.Code, rec.Body)
	}
	if movies[0].PosterURL == nil || *movies[0].PosterURL != a.TMDBImageBase+"/t/p/w185/hope.jpg" || movies[0].OriginalTitle != "Hope" {
		t.Fatalf("첫 결과 = %+v", movies[0])
	}
	if movies[1].PosterPath != nil || movies[2].PosterPath != nil {
		t.Fatalf("포스터가 없거나 꼴이 이상하면 비워야 합니다: %+v %+v", movies[1], movies[2])
	}
	sent := (*searches)[0]
	if q := sent.URL.Query(); q.Get("query") != "호프" || q.Get("language") != "ko-KR" || q.Get("api_key") != "v3-key" || sent.Header.Get("Authorization") != "" {
		t.Fatalf("v3 키는 api_key로 보내야 합니다: %s %q", sent.URL, sent.Header.Get("Authorization"))
	}

	a.Cfg.TMDBAPIKey = "eyJ.v4.token"
	call(t, a.HandleSearchMovies, super, http.MethodGet, "/api/plays/movies?q=호프", "", nil)
	if sent := (*searches)[1]; sent.URL.Query().Has("api_key") || sent.Header.Get("Authorization") != "Bearer eyJ.v4.token" {
		t.Fatalf("v4 토큰은 헤더로 보내야 합니다: %s %q", sent.URL, sent.Header.Get("Authorization"))
	}

	rec = call(t, a.HandleSearchMovies, super, http.MethodGet, "/api/plays/movies?q=흑백요리사&kind=tv", "", nil)
	series := decode[struct{ Movies []Movie }](t, rec).Movies
	if rec.Code != http.StatusOK || len(series) != 1 || series[0].Title != "흑백요리사" || series[0].OriginalTitle != "Culinary Class Wars" || series[0].ReleaseDate != "2024-09-17" {
		t.Fatalf("kind=tv면 시리즈를 찾아 이름과 첫 방영일을 담아야 합니다: %d %s", rec.Code, rec.Body)
	}
	if sent := (*searches)[2]; sent.URL.Path != "/3/search/tv" || sent.URL.Query().Has("region") {
		t.Fatalf("시리즈는 /3/search/tv로 region 없이 찾아야 합니다: %s", sent.URL)
	}
}

func TestPutPlayTMDBPoster(t *testing.T) {
	a := newDBApp(t)
	me, partner := newTestCouple(t, a)
	withFakeTMDB(t, a, "v3-key")
	today := core.FormatDay(core.DayOf(a.Now()))
	created := decode[PlayItem](t, call(t, a.HandleCreatePlay, me, http.MethodPost, "/api/plays", "", strings.NewReader(`{"title":"호프","category":"movie","seenOn":"`+today+`"}`)))
	target := "/api/plays/" + created.ID + "/poster/tmdb"

	if rec := call(t, a.HandlePutPlayTMDBPoster, partner, http.MethodPost, target, created.ID, strings.NewReader(`{"posterPath":"/hope.jpg"}`)); rec.Code != http.StatusForbidden {
		t.Fatalf("슈퍼 프리미엄이 아니면 막아야 합니다: %d", rec.Code)
	}
	super := withPremiumLevel(t, a, me, core.LevelSuper)
	for _, path := range []string{"https://evil.example/x.jpg", "/../hope.jpg", "/hope.jpg?x=1"} {
		if rec := call(t, a.HandlePutPlayTMDBPoster, super, http.MethodPost, target, created.ID, strings.NewReader(`{"posterPath":"`+path+`"}`)); rec.Code != http.StatusBadRequest {
			t.Fatalf("%s는 막아야 합니다: %d", path, rec.Code)
		}
	}
	if rec := call(t, a.HandlePutPlayTMDBPoster, super, http.MethodPost, target, created.ID, strings.NewReader(`{"posterPath":"/missing.jpg"}`)); rec.Code != http.StatusBadGateway {
		t.Fatalf("TMDB에 없는 포스터는 502여야 합니다: %d", rec.Code)
	}

	rec := call(t, a.HandlePutPlayTMDBPoster, super, http.MethodPost, target, created.ID, strings.NewReader(`{"posterPath":"/hope.jpg"}`))
	if saved := decode[PlayItem](t, rec); rec.Code != http.StatusOK || saved.Poster == nil {
		t.Fatalf("TMDB 포스터 저장 %d %s", rec.Code, rec.Body)
	}

	stranger, _ := newTestCouple(t, a)
	stranger = withPremiumLevel(t, a, stranger, core.LevelSuper)
	if rec := call(t, a.HandlePutPlayTMDBPoster, stranger, http.MethodPost, target, created.ID, strings.NewReader(`{"posterPath":"/hope.jpg"}`)); rec.Code != http.StatusNotFound {
		t.Fatalf("다른 커플의 기록에는 넣지 못해야 합니다: %d", rec.Code)
	}
}
