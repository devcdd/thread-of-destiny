package geo

import (
	"context"
	"net/http"
	"net/http/httptest"
	"reflect"
	"strconv"
	"testing"

	"thread-of-destiny/server/internal/core"
)

func TestRegionLabel(t *testing.T) {
	cases := []struct{ province, district, want string }{
		{"대전광역시", "유성구", "대전 유성구"},
		{"경기도", "수원시 장안구", "경기 수원시 장안구"},
		{"세종특별자치시", "", "세종"},
		{"처음 보는 도", "어느군", "처음 보는 도 어느군"},
	}
	for _, c := range cases {
		if got := regionLabel(c.province, c.district); got != c.want {
			t.Errorf("regionLabel(%q, %q) = %q, want %q", c.province, c.district, got, c.want)
		}
	}
}

func TestRegionsAlongCutsWhereNameChanges(t *testing.T) {
	got := regionsAlong([]string{"서울 강남구", "서울 강남구", "경기 성남시", "", "", "부산 해운대구"})
	want := []tripRegion{{0, "서울 강남구"}, {0.3, "경기 성남시"}, {0.5, ""}, {0.9, "부산 해운대구"}}
	if len(got) != len(want) {
		t.Fatalf("got %v, want %v", got, want)
	}
	for i := range want {
		if got[i].Name != want[i].Name || got[i].From < want[i].From-1e-9 || got[i].From > want[i].From+1e-9 {
			t.Fatalf("got %v, want %v", got, want)
		}
	}
}

func TestReversedRegionsSwapsDirection(t *testing.T) {
	got := reversedRegions([]tripRegion{{0, "서울 강남구"}, {0.25, "대전 유성구"}, {0.75, "부산 해운대구"}})
	want := []tripRegion{{0, "부산 해운대구"}, {0.25, "대전 유성구"}, {0.75, "서울 강남구"}}
	if !reflect.DeepEqual(got, want) {
		t.Fatalf("got %v, want %v", got, want)
	}
}

// 위도로 남북을 나눠 답하는 가짜 카카오. 바다로 정한 곳은 문서 없이 답한다.
func fakeRegionServer(t *testing.T, status int) *httptest.Server {
	t.Helper()
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Path != "/v2/local/geo/coord2regioncode.json" || r.Header.Get("Authorization") != "KakaoAK key" {
			w.WriteHeader(http.StatusNotFound)
			return
		}
		if status != http.StatusOK {
			w.WriteHeader(status)
			return
		}
		lat, _ := strconv.ParseFloat(r.URL.Query().Get("y"), 64)
		switch {
		case lat >= 37:
			_, _ = w.Write([]byte(`{"documents":[{"region_type":"H","region_1depth_name":"서울특별시","region_2depth_name":"강남구"}]}`))
		case lat >= 36:
			_, _ = w.Write([]byte(`{"documents":[{"region_type":"H","region_1depth_name":"대전광역시","region_2depth_name":"유성구"}]}`))
		default:
			_, _ = w.Write([]byte(`{"documents":[]}`))
		}
	}))
	t.Cleanup(server.Close)
	return server
}

func TestLookupRegionsAlongThread(t *testing.T) {
	server := fakeRegionServer(t, http.StatusOK)
	a := &Service{App: &core.App{Cfg: core.Config{KakaoRESTAPIKey: "key"}, HTTPClient: server.Client()}, KakaoLocalBase: server.URL}
	got := a.lookupRegions(context.Background(), latLng{Lat: 37.5, Lng: 127}, latLng{Lat: 35.5, Lng: 127}, 220)
	names := []string{}
	for _, r := range got {
		names = append(names, r.Name)
	}
	if want := []string{"서울 강남구", "대전 유성구", ""}; !reflect.DeepEqual(names, want) {
		t.Fatalf("names = %v, want %v", names, want)
	}
	if got[0].From != 0 || got[1].From <= got[0].From || got[2].From <= got[1].From || got[2].From >= 1 {
		t.Fatalf("구간이 0부터 차례로 늘어야 합니다: %v", got)
	}
}

func TestLookupRegionsGivesUpOnKakaoError(t *testing.T) {
	server := fakeRegionServer(t, http.StatusForbidden)
	a := &Service{App: &core.App{Cfg: core.Config{KakaoRESTAPIKey: "key"}, HTTPClient: server.Client()}, KakaoLocalBase: server.URL}
	if got := a.lookupRegions(context.Background(), latLng{Lat: 37.5, Lng: 127}, latLng{Lat: 35.5, Lng: 127}, 220); got != nil {
		t.Fatalf("카카오가 거절하면 지역 없이 출발해야 합니다: %v", got)
	}
	off := &Service{App: &core.App{}}
	if got := off.lookupRegions(context.Background(), latLng{}, latLng{Lat: 1}, 100); got != nil {
		t.Fatalf("키가 없으면 카카오를 부르지 않아야 합니다: %v", got)
	}
}
