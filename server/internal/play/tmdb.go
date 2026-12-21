package play

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"log"
	"net/http"
	"net/url"
	"regexp"
	"strings"
	"time"
	"unicode/utf8"

	"thread-of-destiny/server/internal/core"
	"thread-of-destiny/server/internal/httpx"
	"thread-of-destiny/server/internal/imaging"
	"thread-of-destiny/server/internal/media"
)

const (
	movieQueryMaxRunes = 50
	movieResultsMax    = 10
	// 목록에 띄울 작은 포스터와 저장할 큰 포스터. 저장할 때는 PosterSide보다 크게 받아서 서버가 줄인다.
	tmdbThumbSize  = "w185"
	tmdbPosterSize = "w780"
	// w780 포스터는 보통 100KB 안팎이라 넉넉히 잡는다.
	tmdbPosterMaxBytes = 10 << 20
)

var (
	errMovieSearchOff = errors.New("지금은 찾을 수 없어요. 잠시 뒤에 다시 찾아 주세요")
	errSuperOnly      = httpx.Error(http.StatusForbidden, "슈퍼 프리미엄에서만 쓸 수 있어요")
	// TMDB poster_path 꼴. 다른 주소로 요청을 보내지 못하게 이 꼴만 받는다.
	tmdbPosterPath = regexp.MustCompile(`^/[A-Za-z0-9_-]+\.(jpg|jpeg|png|webp)$`)
)

// TMDB에서 찾는 종류. 시리즈는 TMDB에서 tv라 부른다.
const (
	tmdbKindMovie = "movie"
	tmdbKindTV    = "tv"
)

// Movie는 찾은 영화나 시리즈 하나다. 시리즈는 TMDB의 name, first_air_date를 Title, ReleaseDate에 담는다.
type Movie struct {
	ID            int    `json:"id"`
	Title         string `json:"title"`
	OriginalTitle string `json:"originalTitle"`
	// YYYY-MM-DD. TMDB에 없으면 빈 문자열이다.
	ReleaseDate string `json:"releaseDate"`
	// 포스터를 저장할 때 POST /api/plays/{id}/poster/tmdb로 다시 보낸다. 포스터가 없으면 둘 다 null이다.
	PosterPath *string `json:"posterPath"`
	// 목록에 띄울 작은 포스터. TMDB 이미지 서버 주소라 화면이 바로 불러온다.
	PosterURL *string `json:"posterUrl"`
}

func requireSuperPremium(r *http.Request) error {
	if !core.CurrentUser(r).PremiumLevel.AtLeast(core.LevelSuper) {
		return errSuperOnly
	}
	return nil
}

// tmdbRequest는 키 종류에 맞춰 인증을 붙인다. v4 읽기 토큰은 JWT라 eyJ로 시작하고 헤더로, v3 API 키는 api_key로 보낸다.
func (a *Service) tmdbRequest(ctx context.Context, path string, params url.Values) (*http.Request, error) {
	key := a.Cfg.TMDBAPIKey
	if !strings.HasPrefix(key, "eyJ") {
		params.Set("api_key", key)
	}
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, a.TMDBAPIBase+path+"?"+params.Encode(), nil)
	if err != nil {
		return nil, err
	}
	if strings.HasPrefix(key, "eyJ") {
		req.Header.Set("Authorization", "Bearer "+key)
	}
	req.Header.Set("Accept", "application/json")
	return req, nil
}

func (a *Service) searchMovies(ctx context.Context, query, kind string) ([]Movie, error) {
	params := url.Values{"query": {query}, "language": {"ko-KR"}, "include_adult": {"false"}}
	if kind == tmdbKindMovie {
		params.Set("region", "KR")
	}
	req, err := a.tmdbRequest(ctx, "/3/search/"+kind, params)
	if err != nil {
		return nil, err
	}
	res, err := a.HTTPClient.Do(req)
	if err != nil {
		return nil, err
	}
	defer res.Body.Close()
	if res.StatusCode != http.StatusOK {
		var body struct {
			Message string `json:"status_message"`
		}
		_ = json.NewDecoder(res.Body).Decode(&body)
		return nil, fmt.Errorf("tmdb search: %d %s", res.StatusCode, body.Message)
	}
	var body struct {
		Results []struct {
			ID            int     `json:"id"`
			Title         string  `json:"title"`
			OriginalTitle string  `json:"original_title"`
			ReleaseDate   string  `json:"release_date"`
			Name          string  `json:"name"`
			OriginalName  string  `json:"original_name"`
			FirstAirDate  string  `json:"first_air_date"`
			PosterPath    *string `json:"poster_path"`
		} `json:"results"`
	}
	if err := json.NewDecoder(res.Body).Decode(&body); err != nil {
		return nil, err
	}
	movies := []Movie{}
	for _, m := range body.Results {
		if len(movies) == movieResultsMax {
			break
		}
		movie := Movie{ID: m.ID, Title: m.Title, OriginalTitle: m.OriginalTitle, ReleaseDate: m.ReleaseDate}
		if kind == tmdbKindTV {
			movie.Title, movie.OriginalTitle, movie.ReleaseDate = m.Name, m.OriginalName, m.FirstAirDate
		}
		if m.PosterPath != nil && tmdbPosterPath.MatchString(*m.PosterPath) {
			movie.PosterPath = m.PosterPath
			movie.PosterURL = new(a.TMDBImageBase + "/t/p/" + tmdbThumbSize + *m.PosterPath)
		}
		movies = append(movies, movie)
	}
	return movies, nil
}

// GET /api/plays/movies?q=&kind= — 슈퍼 프리미엄만 TMDB에서 영화를 찾는다. kind가 tv면 시리즈를 찾는다. 키는 서버에만 둔다.
func (a *Service) HandleSearchMovies(w http.ResponseWriter, r *http.Request) error {
	if err := requireSuperPremium(r); err != nil {
		return err
	}
	query := strings.Join(strings.Fields(r.URL.Query().Get("q")), " ")
	if query == "" || utf8.RuneCountInString(query) > movieQueryMaxRunes {
		return httpx.Error(http.StatusBadRequest, "찾을 제목을 적어 주세요")
	}
	kind := tmdbKindMovie
	if r.URL.Query().Get("kind") == tmdbKindTV {
		kind = tmdbKindTV
	}
	if a.Cfg.TMDBAPIKey == "" {
		return httpx.Error(http.StatusServiceUnavailable, errMovieSearchOff.Error())
	}
	if wait, ok := a.MovieSearchLimiter.Allow(core.CurrentUser(r).ID, time.Now()); !ok {
		return httpx.TooManyRequests(wait, "너무 자주 찾았어요. 잠시 뒤에 다시 찾아 주세요")
	}
	movies, err := a.searchMovies(r.Context(), query, kind)
	if err != nil {
		log.Printf("movie search: %v", err)
		return httpx.Error(http.StatusBadGateway, errMovieSearchOff.Error())
	}
	return httpx.WriteJSON(w, http.StatusOK, map[string][]Movie{"movies": movies})
}

func (a *Service) fetchTMDBPoster(ctx context.Context, posterPath string) ([]byte, error) {
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, a.TMDBImageBase+"/t/p/"+tmdbPosterSize+posterPath, nil)
	if err != nil {
		return nil, err
	}
	res, err := a.HTTPClient.Do(req)
	if err != nil {
		return nil, err
	}
	defer res.Body.Close()
	if res.StatusCode != http.StatusOK {
		return nil, fmt.Errorf("tmdb poster %s: %d", posterPath, res.StatusCode)
	}
	data, err := io.ReadAll(io.LimitReader(res.Body, tmdbPosterMaxBytes+1))
	if err != nil {
		return nil, err
	}
	if len(data) > tmdbPosterMaxBytes {
		return nil, fmt.Errorf("tmdb poster %s: %d바이트가 넘는다", posterPath, tmdbPosterMaxBytes)
	}
	return data, nil
}

// POST /api/plays/{id}/poster/tmdb — 검색에서 고른 영화나 시리즈의 포스터를 TMDB에서 받아 직접 올린 포스터처럼 저장한다.
func (a *Service) HandlePutPlayTMDBPoster(w http.ResponseWriter, r *http.Request) error {
	if err := requireSuperPremium(r); err != nil {
		return err
	}
	var body struct {
		PosterPath string `json:"posterPath"`
	}
	if err := httpx.ReadJSON(r, &body, 1<<10); err != nil {
		return err
	}
	if !tmdbPosterPath.MatchString(body.PosterPath) {
		return httpx.Error(http.StatusBadRequest, "포스터 주소가 올바르지 않아요")
	}
	ctx := r.Context()
	id, coupleID := r.PathValue("id"), core.CurrentUser(r).CoupleID
	if err := a.playExists(r, id, coupleID); err != nil {
		return err
	}
	data, err := a.fetchTMDBPoster(ctx, body.PosterPath)
	if err != nil {
		log.Printf("play poster: %v", err)
		return httpx.Error(http.StatusBadGateway, "TMDB에서 포스터를 받지 못했어요. 잠시 뒤에 다시 해 주세요")
	}
	release, err := media.Acquire(ctx, a.PhotoSlots)
	if err != nil {
		return err
	}
	processed, err := func() (imaging.Photo, error) {
		defer release()
		return imaging.ProcessPhoto(data, imaging.GradePoster)
	}()
	if err != nil {
		log.Printf("play poster %s: %v", body.PosterPath, err)
		return httpx.Error(http.StatusBadGateway, "TMDB 포스터를 읽지 못했어요")
	}
	return a.savePoster(w, r, id, coupleID, processed)
}
