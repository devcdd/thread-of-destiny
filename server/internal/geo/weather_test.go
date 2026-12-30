package geo

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"testing"
	"time"

	"thread-of-destiny/server/internal/core"
	"thread-of-destiny/server/internal/httpx"
)

func TestToWeatherGrid(t *testing.T) {
	cases := []struct {
		name     string
		lat, lng float64
		want     weatherGrid
	}{
		{"서울시청", 37.5665, 126.9780, weatherGrid{60, 127}},
		{"부산시청", 35.1796, 129.0756, weatherGrid{98, 76}},
	}
	for _, c := range cases {
		got, ok := toWeatherGrid(c.lat, c.lng)
		if !ok || got != c.want {
			t.Errorf("%s: got %+v %v, want %+v", c.name, got, ok, c.want)
		}
	}
	if g, ok := toWeatherGrid(35.6812, 139.7671); ok {
		t.Errorf("도쿄는 격자 밖이어야 하는데 %+v", g)
	}
}

func TestWeatherBaseTime(t *testing.T) {
	cases := []struct{ now, want string }{
		{"2026-12-17T14:44:00+09:00", "2026-12-17T13:30:00+09:00"},
		{"2026-12-17T14:45:00+09:00", "2026-12-17T14:30:00+09:00"},
		{"2026-12-18T00:10:00+09:00", "2026-12-17T23:30:00+09:00"},
	}
	for _, c := range cases {
		now, _ := time.Parse(time.RFC3339, c.now)
		want, _ := time.Parse(time.RFC3339, c.want)
		if got := weatherBaseTime(now); !got.Equal(want) {
			t.Errorf("%s: got %s, want %s", c.now, got, c.want)
		}
	}
}

const sampleUltraShortForecast = `{"response":{"header":{"resultCode":"00","resultMsg":"NORMAL_SERVICE"},"body":{"dataType":"JSON","items":{"item":[
	{"category":"SKY","fcstDate":"20261217","fcstTime":"1600","fcstValue":"1"},
	{"category":"T1H","fcstDate":"20261217","fcstTime":"1600","fcstValue":"9"},
	{"category":"PTY","fcstDate":"20261217","fcstTime":"1600","fcstValue":"0"},
	{"category":"SKY","fcstDate":"20261217","fcstTime":"1500","fcstValue":"4"},
	{"category":"T1H","fcstDate":"20261217","fcstTime":"1500","fcstValue":"5.6"},
	{"category":"PTY","fcstDate":"20261217","fcstTime":"1500","fcstValue":"1"},
	{"category":"RN1","fcstDate":"20261217","fcstTime":"1500","fcstValue":"1mm"}
]},"pageNo":1,"numOfRows":60,"totalCount":7}}}`

func TestParseUltraShortForecast(t *testing.T) {
	got, err := parseUltraShortForecast(http.StatusOK, []byte(sampleUltraShortForecast))
	if err != nil {
		t.Fatal(err)
	}
	if want := (weather{Kind: weatherRain, TempC: 6}); *got != want {
		t.Fatalf("가장 이른 15시 예보를 써야 하는데 %+v", *got)
	}
	noData := `{"response":{"header":{"resultCode":"03","resultMsg":"NO_DATA"}}}`
	if _, err := parseUltraShortForecast(http.StatusOK, []byte(noData)); err == nil {
		t.Fatal("결과 코드가 00이 아니면 오류여야 한다")
	}
}

func TestWeatherKindOf(t *testing.T) {
	cases := []struct {
		sky, pty string
		want     weatherKind
	}{
		{"1", "0", weatherClear},
		{"3", "0", weatherPartly},
		{"4", "0", weatherCloudy},
		{"1", "5", weatherRain},
		{"4", "2", weatherSnow},
		{"4", "7", weatherSnow},
	}
	for _, c := range cases {
		if got := weatherKindOf(c.sky, c.pty); got != c.want {
			t.Errorf("SKY %s PTY %s: got %s, want %s", c.sky, c.pty, got, c.want)
		}
	}
}

func TestSunAltitudeNight(t *testing.T) {
	noon, _ := time.Parse(time.RFC3339, "2026-12-17T12:30:00+09:00")
	night, _ := time.Parse(time.RFC3339, "2026-12-17T19:00:00+09:00")
	if alt := sunAltitude(noon, 37.5665, 126.978); alt < 25 || alt > 35 {
		t.Errorf("동지 무렵 서울 한낮의 해 높이는 29도쯤인데 %.1f", alt)
	}
	if alt := sunAltitude(night, 37.5665, 126.978); alt > -0.833 {
		t.Errorf("저녁 7시면 해가 져 있어야 하는데 %.1f", alt)
	}
}

func TestDaylightAt(t *testing.T) {
	cases := []struct {
		at            string
		night, golden bool
	}{
		{"2026-12-17T07:10:00+09:00", true, false},
		{"2026-12-17T08:00:00+09:00", false, true},
		{"2026-12-17T12:30:00+09:00", false, false},
		{"2026-12-17T16:50:00+09:00", false, true},
		{"2026-12-17T19:00:00+09:00", true, false},
	}
	for _, c := range cases {
		at, _ := time.Parse(time.RFC3339, c.at)
		if night, golden := daylightAt(at, 37.5665, 126.978); night != c.night || golden != c.golden {
			t.Errorf("%s: night %v golden %v, want %v %v", c.at, night, golden, c.night, c.golden)
		}
	}
}

func TestForecastAtCachesPerIssue(t *testing.T) {
	calls, fail := 0, false
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		calls++
		if fail {
			http.Error(w, "busy", http.StatusServiceUnavailable)
			return
		}
		w.Write([]byte(sampleUltraShortForecast))
	}))
	defer srv.Close()
	a := &Service{App: &core.App{Cfg: core.Config{WeatherAPIKey: "key"}, HTTPClient: srv.Client()}, weatherAPIBase: srv.URL}
	grid := weatherGrid{60, 127}
	at := func(s string) time.Time {
		v, _ := time.Parse(time.RFC3339, s)
		return v
	}
	ctx := context.Background()

	if a.forecastAt(ctx, grid, at("2026-12-17T14:50:00+09:00")) == nil || calls != 1 {
		t.Fatalf("처음에는 받아야 하는데 %d번 불렀다", calls)
	}
	a.forecastAt(ctx, grid, at("2026-12-17T15:40:00+09:00"))
	if calls != 1 {
		t.Fatalf("같은 발표 시각이면 다시 부르지 않아야 하는데 %d번 불렀다", calls)
	}

	fail = true
	if a.forecastAt(ctx, grid, at("2026-12-17T15:50:00+09:00")) == nil || calls != 2 {
		t.Fatalf("새 예보를 못 받으면 받아 둔 예보를 써야 한다(%d번)", calls)
	}
	a.forecastAt(ctx, grid, at("2026-12-17T15:53:00+09:00"))
	if calls != 2 {
		t.Fatalf("실패하고 5분 안에는 다시 부르지 않아야 하는데 %d번 불렀다", calls)
	}
	if got := a.forecastAt(ctx, grid, at("2026-12-17T18:50:00+09:00")); got != nil {
		t.Fatalf("3시간 넘게 지난 예보는 버려야 하는데 %+v", *got)
	}
}

func TestHandleGetWeatherUsesLiveLocation(t *testing.T) {
	a := newDBApp(t)
	now := time.Now()
	a.Now = func() time.Time { return now }
	// 격자의 nx를 기온으로 돌려줘서 어느 자리의 날씨인지 기온만 보고 안다.
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		nx := r.URL.Query().Get("nx")
		w.Write([]byte(`{"response":{"header":{"resultCode":"00"},"body":{"items":{"item":[
			{"category":"SKY","fcstDate":"20261217","fcstTime":"1500","fcstValue":"1"},
			{"category":"PTY","fcstDate":"20261217","fcstTime":"1500","fcstValue":"0"},
			{"category":"T1H","fcstDate":"20261217","fcstTime":"1500","fcstValue":"` + nx + `"}]}}}}`))
	}))
	defer srv.Close()
	a.Cfg.WeatherAPIKey = "key"
	a.weatherAPIBase = srv.URL
	a.HTTPClient = srv.Client()
	me, partner := newTestCouple(t, a)
	ctx := context.Background()
	for _, u := range []core.User{me, partner} {
		if _, err := a.DB.Exec(ctx, `update users set location_label = '서울', location_lat = 37.5665, location_lng = 126.978 where id = $1`, u.ID); err != nil {
			t.Fatal(err)
		}
	}
	get := func(query string) coupleWeather {
		t.Helper()
		r := httptest.NewRequest(http.MethodGet, "/api/map/weather"+query, nil)
		r = r.WithContext(context.WithValue(r.Context(), core.CtxKey{}, me))
		rec := httptest.NewRecorder()
		httpx.Handler(a.HandleGetWeather).ServeHTTP(rec, r)
		var res coupleWeather
		if err := json.Unmarshal(rec.Body.Bytes(), &res); err != nil || res.Mine == nil || res.Partner == nil {
			t.Fatalf("응답 %d %s", rec.Code, rec.Body)
		}
		return res
	}
	if res := get(""); res.Mine.TempC != 60 || res.Partner.TempC != 60 {
		t.Fatalf("공유 전에는 둘 다 등록 위치(서울)여야 한다: %+v %+v", *res.Mine, *res.Partner)
	}

	busan := `{"lat":35.1796,"lng":129.0756}`
	for _, u := range []core.User{me, partner} {
		if code := liveRequest(t, a, u, http.MethodPut, busan); code != http.StatusNoContent {
			t.Fatalf("위치를 공유하지 못했다: %d", code)
		}
	}
	if res := get(""); res.Mine.TempC != 60 || res.Partner.TempC != 98 {
		t.Fatalf("상대는 공유 위치(부산), 나는 mine=live 없이는 등록 위치여야 한다: %+v %+v", *res.Mine, *res.Partner)
	}
	if res := get("?mine=live"); res.Mine.TempC != 98 {
		t.Fatalf("mine=live면 내 공유 위치(부산)여야 한다: %+v", *res.Mine)
	}
}
