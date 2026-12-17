package main

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"io"
	"log"
	"math"
	"net/http"
	"net/url"
	"sort"
	"strconv"
	"strings"
	"sync"
	"time"
)

// 기상청 단기예보 조회서비스(공공데이터포털)의 초단기예보. 매시 30분에 발표하고 45분쯤부터 받을 수 있다.
const (
	weatherAPIBase = "https://apis.data.go.kr/1360000/VilageFcstInfoService_2.0"
	// 발표하고 받을 수 있을 때까지 걸리는 시간. 이보다 이르면 아직 없다는 오류(03 NO_DATA)가 온다.
	weatherReadyAfter = 15 * time.Minute
	// 받지 못하면 이 시간 동안은 다시 부르지 않는다. 포털이 느릴 때 지도를 열 때마다 기다리게 하지 않는다.
	weatherRetryAfter = 5 * time.Minute
	// 새 예보를 못 받아도 이만큼 지나지 않은 예보는 그대로 보여 준다.
	weatherStaleLimit   = 3 * time.Hour
	weatherFetchTimeout = 4 * time.Second
)

type weatherKind string

const (
	weatherClear  weatherKind = "clear"
	weatherPartly weatherKind = "partly"
	weatherCloudy weatherKind = "cloudy"
	weatherRain   weatherKind = "rain"
	weatherSnow   weatherKind = "snow"
)

type weather struct {
	Kind  weatherKind `json:"kind"`
	TempC int         `json:"tempC"`
	// 해가 진 뒤면 맑음과 구름많음을 달로 그린다.
	Night bool `json:"night"`
}

type coupleWeather struct {
	Mine    *weather `json:"mine"`
	Partner *weather `json:"partner"`
}

type weatherGrid struct{ nx, ny int }

type weatherCacheEntry struct {
	// 받아 둔 예보의 발표 시각(yyyymmddHHMM).
	base     string
	issuedAt time.Time
	forecast *weather
	failedAt time.Time
}

type weatherCache struct {
	mu      sync.Mutex
	entries map[weatherGrid]weatherCacheEntry
}

// GET /api/map/weather — 두 사람이 있는 곳의 지금 날씨. 위치 공유를 켠 사람은 공유 중인 위치로, 아니면 등록 위치로 본다.
// 내 공유 위치는 mine=live일 때만 쓴다. 공유를 끄는 요청과 엇갈려 지워지기 전의 위치를 쓰지 않게 화면이 정한다.
func (a *app) handleGetWeather(w http.ResponseWriter, r *http.Request) {
	ctx := r.Context()
	u := currentUser(r)
	now := a.now()
	locations, err := a.locationsOf(ctx, u)
	if err != nil {
		a.internalError(w, r, err)
		return
	}
	mine := spotOf(locations.Mine)
	if r.URL.Query().Get("mine") == "live" {
		live, err := myLiveOf(ctx, a.db, u, now)
		if err != nil {
			a.internalError(w, r, err)
			return
		}
		if live != nil {
			mine = &weatherSpot{live.Lat, live.Lng}
		}
	}
	partner := spotOf(locations.Partner)
	live, err := partnerLiveOf(ctx, a.db, u, now)
	if err != nil {
		a.internalError(w, r, err)
		return
	}
	if live != nil {
		partner = &weatherSpot{live.Lat, live.Lng}
	}
	writeJSON(w, http.StatusOK, coupleWeather{Mine: a.weatherAt(ctx, mine, now), Partner: a.weatherAt(ctx, partner, now)})
}

type weatherSpot struct{ lat, lng float64 }

func spotOf(loc *userLocation) *weatherSpot {
	if loc == nil {
		return nil
	}
	return &weatherSpot{loc.Lat, loc.Lng}
}

// weatherAt은 그 자리의 지금 날씨다. 자리가 없거나 기상청 격자 밖(해외)이거나 받지 못하면 nil이다.
func (a *app) weatherAt(ctx context.Context, spot *weatherSpot, now time.Time) *weather {
	if spot == nil || a.cfg.WeatherAPIKey == "" {
		return nil
	}
	grid, ok := toWeatherGrid(spot.lat, spot.lng)
	if !ok {
		return nil
	}
	forecast := a.forecastAt(ctx, grid, now)
	if forecast == nil {
		return nil
	}
	res := *forecast
	res.Night = sunAltitude(now, spot.lat, spot.lng) < -0.833
	return &res
}

func (a *app) forecastAt(ctx context.Context, grid weatherGrid, now time.Time) *weather {
	issuedAt := weatherBaseTime(now)
	base := issuedAt.Format("200601021504")
	c := &a.weather
	c.mu.Lock()
	entry, ok := c.entries[grid]
	c.mu.Unlock()
	if ok && (entry.base == base || now.Sub(entry.failedAt) < weatherRetryAfter) {
		return freshForecast(entry, now)
	}

	ctx, cancel := context.WithTimeout(ctx, weatherFetchTimeout)
	defer cancel()
	forecast, err := a.fetchUltraShortForecast(ctx, grid, issuedAt)

	c.mu.Lock()
	defer c.mu.Unlock()
	if c.entries == nil {
		c.entries = map[weatherGrid]weatherCacheEntry{}
	}
	if err != nil {
		log.Printf("날씨 받기(%d,%d): %v", grid.nx, grid.ny, err)
		entry.failedAt = now
		c.entries[grid] = entry
		return freshForecast(entry, now)
	}
	entry = weatherCacheEntry{base: base, issuedAt: issuedAt, forecast: forecast}
	c.entries[grid] = entry
	return forecast
}

func freshForecast(entry weatherCacheEntry, now time.Time) *weather {
	if entry.forecast == nil || now.Sub(entry.issuedAt) > weatherStaleLimit {
		return nil
	}
	return entry.forecast
}

// weatherBaseTime은 지금 받을 수 있는 가장 최근 초단기예보의 발표 시각(한국 시간 HH:30)이다.
func weatherBaseTime(now time.Time) time.Time {
	t := now.In(kst).Add(-30*time.Minute - weatherReadyAfter)
	return time.Date(t.Year(), t.Month(), t.Day(), t.Hour(), 30, 0, 0, kst)
}

func (a *app) fetchUltraShortForecast(ctx context.Context, grid weatherGrid, issuedAt time.Time) (*weather, error) {
	q := url.Values{
		"ServiceKey": {dataPortalKey(a.cfg.WeatherAPIKey)},
		"dataType":   {"JSON"},
		"numOfRows":  {"60"},
		"pageNo":     {"1"},
		"base_date":  {issuedAt.Format("20060102")},
		"base_time":  {issuedAt.Format("1504")},
		"nx":         {strconv.Itoa(grid.nx)},
		"ny":         {strconv.Itoa(grid.ny)},
	}
	base := a.weatherAPIBase
	if base == "" {
		base = weatherAPIBase
	}
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, base+"/getUltraSrtFcst?"+q.Encode(), nil)
	if err != nil {
		return nil, err
	}
	res, err := a.httpClient.Do(req)
	if err != nil {
		return nil, err
	}
	defer res.Body.Close()
	body, err := io.ReadAll(io.LimitReader(res.Body, 1<<20))
	if err != nil {
		return nil, err
	}
	return parseUltraShortForecast(res.StatusCode, body)
}

// parseUltraShortForecast는 앞으로 6시간 예보 가운데 가장 이른 시각 것을 지금 날씨로 쓴다.
func parseUltraShortForecast(status int, body []byte) (*weather, error) {
	if trimmed := bytes.TrimSpace(body); len(trimmed) > 0 && trimmed[0] == '<' {
		return nil, fmt.Errorf("오류 응답(%d): %s", status, xmlText(trimmed, "returnAuthMsg", "resultMsg"))
	}
	if status != http.StatusOK {
		return nil, fmt.Errorf("응답 %d", status)
	}
	var payload struct {
		Response struct {
			Header struct {
				ResultCode string `json:"resultCode"`
				ResultMsg  string `json:"resultMsg"`
			} `json:"header"`
			Body struct {
				Items struct {
					Item []struct {
						Category  string `json:"category"`
						FcstDate  string `json:"fcstDate"`
						FcstTime  string `json:"fcstTime"`
						FcstValue string `json:"fcstValue"`
					} `json:"item"`
				} `json:"items"`
			} `json:"body"`
		} `json:"response"`
	}
	if err := json.Unmarshal(body, &payload); err != nil {
		return nil, fmt.Errorf("응답 읽기: %w", err)
	}
	if code := payload.Response.Header.ResultCode; code != "00" {
		return nil, fmt.Errorf("결과 %s %s", code, payload.Response.Header.ResultMsg)
	}
	values := map[string]map[string]string{}
	for _, it := range payload.Response.Body.Items.Item {
		at := it.FcstDate + it.FcstTime
		if values[at] == nil {
			values[at] = map[string]string{}
		}
		values[at][it.Category] = strings.TrimSpace(it.FcstValue)
	}
	times := make([]string, 0, len(values))
	for at := range values {
		times = append(times, at)
	}
	sort.Strings(times)
	for _, at := range times {
		v := values[at]
		temp, err := strconv.ParseFloat(v["T1H"], 64)
		if err != nil || v["SKY"] == "" || v["PTY"] == "" {
			continue
		}
		return &weather{Kind: weatherKindOf(v["SKY"], v["PTY"]), TempC: int(math.Round(temp))}, nil
	}
	return nil, fmt.Errorf("예보 항목이 없음")
}

// weatherKindOf는 하늘 상태(SKY: 1 맑음, 3 구름많음, 4 흐림)와 강수 형태(PTY)를 아이콘 하나로 묶는다.
// 비가 섞인 눈(진눈깨비)도 눈으로 그린다.
func weatherKindOf(sky, pty string) weatherKind {
	switch pty {
	case "1", "4", "5":
		return weatherRain
	case "2", "3", "6", "7":
		return weatherSnow
	}
	switch sky {
	case "1":
		return weatherClear
	case "3":
		return weatherPartly
	}
	return weatherCloudy
}

// dataPortalKey는 포털이 주는 Encoding 키와 Decoding 키 중 어느 쪽을 넣어도 한 번만 인코딩되게 푼다.
func dataPortalKey(key string) string {
	if decoded, err := url.QueryUnescape(key); err == nil && strings.Contains(key, "%") {
		return decoded
	}
	return key
}

// toWeatherGrid는 위경도를 기상청 동네예보 5km 격자(람베르트 정각원추도법)로 바꾼다. 상수와 식은 기상청 API 활용가이드를 따른다.
func toWeatherGrid(lat, lng float64) (weatherGrid, bool) {
	const (
		earthRadius = 6371.00877
		gridKm      = 5.0
		slat1       = 30.0
		slat2       = 60.0
		olon        = 126.0
		olat        = 38.0
		xo          = 43
		yo          = 136
		maxNX       = 149
		maxNY       = 253
	)
	rad := math.Pi / 180
	re := earthRadius / gridKm
	s1, s2 := slat1*rad, slat2*rad
	sn := math.Log(math.Cos(s1)/math.Cos(s2)) / math.Log(math.Tan(math.Pi*0.25+s2*0.5)/math.Tan(math.Pi*0.25+s1*0.5))
	sf := math.Pow(math.Tan(math.Pi*0.25+s1*0.5), sn) * math.Cos(s1) / sn
	ro := re * sf / math.Pow(math.Tan(math.Pi*0.25+olat*rad*0.5), sn)
	ra := re * sf / math.Pow(math.Tan(math.Pi*0.25+lat*rad*0.5), sn)
	theta := lng*rad - olon*rad
	if theta > math.Pi {
		theta -= 2 * math.Pi
	}
	if theta < -math.Pi {
		theta += 2 * math.Pi
	}
	theta *= sn
	nx := int(math.Floor(ra*math.Sin(theta) + xo + 0.5))
	ny := int(math.Floor(ro - ra*math.Cos(theta) + yo + 0.5))
	if nx < 1 || nx > maxNX || ny < 1 || ny > maxNY {
		return weatherGrid{}, false
	}
	return weatherGrid{nx, ny}, true
}

// sunAltitude는 그 시각 그 자리에서 본 해의 높이(도)다. 해 뜨고 지는 때를 1분 안팎으로 맞히는 근사식이라 밤낮 구분에는 충분하다.
func sunAltitude(t time.Time, lat, lng float64) float64 {
	rad := math.Pi / 180
	d := float64(t.Unix())/86400 + 2440587.5 - 2451545.0
	g := math.Mod(357.529+0.98560028*d, 360) * rad
	q := math.Mod(280.459+0.98564736*d, 360)
	l := (q + 1.915*math.Sin(g) + 0.020*math.Sin(2*g)) * rad
	e := (23.439 - 0.00000036*d) * rad
	ra := math.Atan2(math.Cos(e)*math.Sin(l), math.Cos(l))
	dec := math.Asin(math.Sin(e) * math.Sin(l))
	gmst := math.Mod(18.697374558+24.06570982441908*d, 24)
	hourAngle := (gmst*15+lng)*rad - ra
	alt := math.Asin(math.Sin(lat*rad)*math.Sin(dec) + math.Cos(lat*rad)*math.Cos(dec)*math.Cos(hourAngle))
	return alt / rad
}
