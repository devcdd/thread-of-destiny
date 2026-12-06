package main

import (
	"context"
	"errors"
	"net/http"
	"net/http/httptest"
	"testing"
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
	if got := roundCoordinate(37.554712); got != 37.5547 {
		t.Fatalf("좌표는 소수 넷째 자리까지: %v", got)
	}
	if got := roundCoordinate(-126.976251); got != -126.9763 {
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
	a := &app{cfg: config{KakaoRESTAPIKey: "KEY"}, httpClient: srv.Client(), kakaoLocalBase: srv.URL}

	places, err := a.searchPlaces(context.Background(), "서울역")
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

func TestSearchPlacesServiceOff(t *testing.T) {
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.WriteHeader(http.StatusForbidden)
		_, _ = w.Write([]byte(`{"errorType":"NotAuthorizedError","message":"App disabled OPEN_MAP_AND_LOCAL service."}`))
	}))
	defer srv.Close()
	a := &app{cfg: config{KakaoRESTAPIKey: "KEY"}, httpClient: srv.Client(), kakaoLocalBase: srv.URL}
	if _, err := a.searchPlaces(context.Background(), "서울역"); !errors.Is(err, errLocalSearchOff) {
		t.Fatalf("카카오맵이 꺼져 있으면 errLocalSearchOff여야 한다: %v", err)
	}
}
