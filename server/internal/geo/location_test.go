package geo

import (
	"context"
	"errors"
	"net/http"
	"net/http/httptest"
	"net/url"
	"slices"
	"testing"

	"thread-of-destiny/server/internal/core"
)

func TestDistanceKm(t *testing.T) {
	// 서울역과 부산역은 직선으로 약 325km 떨어져 있다.
	if got := distanceKm(37.5547, 126.9707, 35.1151, 129.0422); got < 320 || got > 330 {
		t.Fatalf("서울역과 부산역 거리가 이상하다: %.1f", got)
	}
	if got := distanceKm(37.5, 127, 37.5, 127); got != 0 {
		t.Fatalf("같은 곳은 0이어야 한다: %f", got)
	}
}

func TestRoundLocation(t *testing.T) {
	if got := core.RoundCoordinate(37.554712); got != 37.5547 {
		t.Fatalf("좌표는 소수 넷째 자리까지: %v", got)
	}
	if got := core.RoundCoordinate(-126.976251); got != -126.9763 {
		t.Fatalf("음수도 반올림: %v", got)
	}
	if got := roundDistance(325.4499); got != 325.4 {
		t.Fatalf("거리는 소수 첫째 자리까지: %v", got)
	}
}

func TestSearchPlaces(t *testing.T) {
	var gotAuth string
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		gotAuth = r.Header.Get("Authorization")
		switch r.URL.Path {
		case "/v2/local/search/address.json":
			_, _ = w.Write([]byte(`{"documents":[{"address_name":"서울 중구 봉래동2가 122","road_address":{"address_name":"서울 중구 한강대로 405"},"x":"126.9707","y":"37.5547"}]}`))
		case "/v2/local/search/keyword.json":
			_, _ = w.Write([]byte(`{"documents":[
				{"place_name":"서울역","road_address_name":"서울 중구 한강대로 405","address_name":"서울 중구 봉래동2가 122","x":"126.9707","y":"37.5547"},
				{"place_name":"서울역","road_address_name":"","address_name":"중복","x":"126","y":"37"},
				{"place_name":"좌표 없음","x":"","y":""}]}`))
		}
	}))
	defer srv.Close()
	a := &Service{App: &core.App{Cfg: core.Config{KakaoRESTAPIKey: "KEY"}, HTTPClient: srv.Client()}, KakaoLocalBase: srv.URL}

	places, err := a.searchPlaces(context.Background(), "서울역", nil)
	if err != nil {
		t.Fatal(err)
	}
	if gotAuth != "KakaoAK KEY" {
		t.Fatalf("인증 헤더가 다르다: %s", gotAuth)
	}
	if len(places) != 2 || places[0].Label != "서울 중구 봉래동2가 122" || places[0].Address != "서울 중구 한강대로 405" || places[1].Label != "서울역" {
		t.Fatalf("주소를 먼저, 같은 이름과 좌표 없는 곳은 빼고 이어 붙여야 한다: %+v", places)
	}
	if places[1].Lat != 37.5547 || places[1].Lng != 126.9707 {
		t.Fatalf("x는 경도, y는 위도다: %+v", places[1])
	}
}

// nearSearchServer는 가까운 순(sort=distance) 이름 검색과 정확도 순 이름 검색에 다른 결과를 주는 가짜 카카오 서버다.
func nearSearchServer(t *testing.T, nearby, accurate, addresses string) (*Service, func() url.Values, func()) {
	t.Helper()
	var nearbyQuery url.Values
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		switch r.URL.Path {
		case "/v2/local/search/address.json":
			if r.URL.Query().Has("x") {
				t.Errorf("주소 검색에는 위치를 보내지 않는다: %s", r.URL.RawQuery)
			}
			_, _ = w.Write([]byte(`{"documents":[` + addresses + `]}`))
		case "/v2/local/search/keyword.json":
			if r.URL.Query().Get("sort") == "distance" {
				nearbyQuery = r.URL.Query()
				_, _ = w.Write([]byte(`{"documents":[` + nearby + `]}`))
				return
			}
			_, _ = w.Write([]byte(`{"documents":[` + accurate + `]}`))
		}
	}))
	a := &Service{App: &core.App{Cfg: core.Config{KakaoRESTAPIKey: "KEY"}, HTTPClient: srv.Client()}, KakaoLocalBase: srv.URL}
	return a, func() url.Values { return nearbyQuery }, srv.Close
}

func labels(places []place) []string {
	out := make([]string, len(places))
	for i, p := range places {
		out[i] = p.Label
	}
	return out
}

func TestSearchPlacesNearChainStore(t *testing.T) {
	a, nearbyQuery, done := nearSearchServer(t,
		`{"place_name":"세븐일레븐 역삼점","road_address_name":"서울 강남구 역삼로 1","x":"127.03","y":"37.50","distance":"120"},
		 {"place_name":"세븐일레븐 강남점","road_address_name":"서울 강남구 강남대로 2","x":"127.02","y":"37.49","distance":"830"},
		 {"place_name":"편의점 골목","road_address_name":"서울 강남구 3","x":"127.02","y":"37.49","distance":"900"}`,
		`{"place_name":"세븐일레븐 부산점","road_address_name":"부산 중구 1","x":"129.03","y":"35.10","distance":"320000"}`,
		`{"address_name":"서울 중구 세븐길 1","x":"126.97","y":"37.55"}`)
	defer done()

	places, err := a.searchPlaces(context.Background(), "세븐일레븐", &latLng{Lat: 37.5, Lng: 127.03})
	if err != nil {
		t.Fatal(err)
	}
	q := nearbyQuery()
	if q.Get("x") != "127.030000" || q.Get("y") != "37.500000" || q.Get("radius") != "20000" {
		t.Fatalf("가까운 순 검색은 x에 경도, y에 위도를 넣고 반경을 걸어야 한다: %v", q)
	}
	want := []string{"세븐일레븐 역삼점", "세븐일레븐 강남점", "서울 중구 세븐길 1", "세븐일레븐 부산점"}
	if !slices.Equal(labels(places), want) {
		t.Fatalf("이름이 맞는 가까운 가게, 주소, 나머지 순이어야 한다: %v", labels(places))
	}
	if places[0].DistanceM == nil || *places[0].DistanceM != 120 || places[2].DistanceM != nil {
		t.Fatalf("이름 검색 결과에만 거리를 붙여야 한다: %+v", places)
	}
}

func TestSearchPlacesNearLandmarkFarAway(t *testing.T) {
	// 강남에서 "서울역"을 찾으면 카카오의 가까운 순 결과는 이름에 "역"이 든 강남 가게로 채워진다.
	a, _, done := nearSearchServer(t,
		`{"place_name":"기운 강남역본점","road_address_name":"서울 강남구 도곡로7길 25","x":"127.03","y":"37.49","distance":"77"},
		 {"place_name":"세븐일레븐 서울역점","road_address_name":"서울 중구 한강대로 405","x":"126.97","y":"37.55","distance":"9100"}`,
		`{"place_name":"서울역 공항철도","road_address_name":"서울 용산구 1","x":"126.97","y":"37.55","distance":"9200"},
		 {"place_name":"서울 역","road_address_name":"서울 중구 한강대로 405","x":"126.9707","y":"37.5547","distance":"9000"}`,
		``)
	defer done()

	places, err := a.searchPlaces(context.Background(), "서울역", &latLng{Lat: 37.49, Lng: 127.03})
	if err != nil {
		t.Fatal(err)
	}
	want := []string{"서울 역", "세븐일레븐 서울역점", "서울역 공항철도"}
	if !slices.Equal(labels(places), want) {
		t.Fatalf("이름이 똑같은 곳을 맨 앞에 두고, 이름에 검색어가 없는 가까운 가게는 빼야 한다: %v", labels(places))
	}
}

func TestParseNear(t *testing.T) {
	if got := parseNear(url.Values{"lat": {"37.5"}, "lng": {"127.1"}}); got == nil || got.Lat != 37.5 || got.Lng != 127.1 {
		t.Fatalf("parseNear = %+v", got)
	}
	for _, q := range []url.Values{{}, {"lat": {"37.5"}}, {"lat": {"abc"}, "lng": {"127"}}, {"lat": {"95"}, "lng": {"127"}}} {
		if got := parseNear(q); got != nil {
			t.Fatalf("parseNear(%v) = %+v; 위치 없이 찾아야 한다", q, got)
		}
	}
}

func TestSearchPlacesServiceOff(t *testing.T) {
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.WriteHeader(http.StatusForbidden)
		_, _ = w.Write([]byte(`{"errorType":"NotAuthorizedError","message":"App disabled OPEN_MAP_AND_LOCAL service."}`))
	}))
	defer srv.Close()
	a := &Service{App: &core.App{Cfg: core.Config{KakaoRESTAPIKey: "KEY"}, HTTPClient: srv.Client()}, KakaoLocalBase: srv.URL}
	if _, err := a.searchPlaces(context.Background(), "서울역", nil); !errors.Is(err, errLocalSearchOff) {
		t.Fatalf("카카오맵이 꺼져 있으면 errLocalSearchOff여야 한다: %v", err)
	}
}
