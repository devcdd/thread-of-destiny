package main

import (
	"context"
	"encoding/json"
	"fmt"
	"log"
	"math"
	"net/http"
	"net/url"
	"slices"
	"strconv"
	"sync"
	"time"

	"github.com/jackc/pgx/v5"
)

const (
	// 시/군/구 하나가 보통 10~30km라서 이 간격이면 지나는 곳을 거의 놓치지 않는다.
	regionSampleKm = 4
	// 해외처럼 먼 길도 카카오 API를 이보다 많이 부르지 않는다.
	regionSamplesMax = 81
	// 찾아가기 출발 응답이 이보다 늦어지지 않게 한다. 넘기면 지역 없이 출발한다.
	regionLookupTimeout = 4 * time.Second
	regionLookupWorkers = 16
)

// tripRegion은 실을 따라 간 몫이 From부터 다음 구간의 From 전까지 지나는 시/군/구다. Name이 비면 바다 위나 해외처럼 카카오가 모르는 곳이다.
type tripRegion struct {
	From float64 `json:"from"`
	Name string  `json:"name"`
}

// 시/도 이름을 지도에서 흔히 쓰는 두 글자로 줄인다.
var provinceShort = map[string]string{
	"서울특별시": "서울", "부산광역시": "부산", "대구광역시": "대구", "인천광역시": "인천", "광주광역시": "광주",
	"대전광역시": "대전", "울산광역시": "울산", "세종특별자치시": "세종", "경기도": "경기", "강원특별자치도": "강원",
	"강원도": "강원", "충청북도": "충북", "충청남도": "충남", "전북특별자치도": "전북", "전라북도": "전북",
	"전라남도": "전남", "경상북도": "경북", "경상남도": "경남", "제주특별자치도": "제주",
}

func regionLabel(province, district string) string {
	if short, ok := provinceShort[province]; ok {
		province = short
	}
	if district == "" {
		return province
	}
	return province + " " + district
}

// regionName은 좌표가 놓인 시/군/구 이름이다. 카카오가 모르는 곳이면 빈 문자열이다.
func (a *app) regionName(ctx context.Context, p latLng) (string, error) {
	q := url.Values{"x": {strconv.FormatFloat(p.Lng, 'f', 6, 64)}, "y": {strconv.FormatFloat(p.Lat, 'f', 6, 64)}}
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, a.kakaoLocalBase+"/v2/local/geo/coord2regioncode.json?"+q.Encode(), nil)
	if err != nil {
		return "", err
	}
	req.Header.Set("Authorization", "KakaoAK "+a.cfg.KakaoRESTAPIKey)
	res, err := a.httpClient.Do(req)
	if err != nil {
		return "", err
	}
	defer res.Body.Close()
	// 바다 위처럼 행정구역이 없는 좌표는 400으로 온다.
	if res.StatusCode == http.StatusBadRequest {
		return "", nil
	}
	if res.StatusCode != http.StatusOK {
		return "", fmt.Errorf("kakao coord2regioncode: %d", res.StatusCode)
	}
	var body struct {
		Documents []struct {
			Province string `json:"region_1depth_name"`
			District string `json:"region_2depth_name"`
		} `json:"documents"`
	}
	if err := json.NewDecoder(res.Body).Decode(&body); err != nil {
		return "", err
	}
	if len(body.Documents) == 0 || body.Documents[0].Province == "" {
		return "", nil
	}
	return regionLabel(body.Documents[0].Province, body.Documents[0].District), nil
}

// regionsAlong은 from에서 to로 곧게 이은 실을 고르게 나눈 점마다 시/군/구를 묻고, 이름이 바뀌는 곳에서 구간을 끊는다.
// 화면이 실 위의 자리를 위도와 경도로 고르게 나눠 그려서 같은 방식으로 나눈다.
func regionsAlong(names []string) []tripRegion {
	if len(names) == 0 {
		return []tripRegion{}
	}
	step := 1.0
	if len(names) > 1 {
		step = 1 / float64(len(names)-1)
	}
	regions := []tripRegion{{From: 0, Name: names[0]}}
	for i := 1; i < len(names); i++ {
		if names[i] != names[i-1] {
			// 두 점 사이 어디서 바뀌는지 몰라서 가운데에서 바꾼다.
			regions = append(regions, tripRegion{From: (float64(i) - 0.5) * step, Name: names[i]})
		}
	}
	return regions
}

// reversedRegions는 마주 오는 길의 구간이다. 상대가 같은 두 곳 사이를 반대로 보냈을 때 카카오 API를 다시 부르지 않으려고 쓴다.
func reversedRegions(regions []tripRegion) []tripRegion {
	out := make([]tripRegion, 0, len(regions))
	for i, region := range slices.Backward(regions) {
		end := 1.0
		if i+1 < len(regions) {
			end = regions[i+1].From
		}
		out = append(out, tripRegion{From: 1 - end, Name: region.Name})
	}
	if len(out) > 0 {
		out[0].From = 0
	}
	return out
}

// lookupRegions는 카카오 API로 실을 따라 지나는 시/군/구를 구한다. 하나라도 실패하면 지역 없이 출발하게 nil을 준다.
func (a *app) lookupRegions(ctx context.Context, from, to latLng, km float64) []tripRegion {
	if a.cfg.KakaoRESTAPIKey == "" {
		return nil
	}
	n := min(regionSamplesMax, max(2, int(math.Ceil(km/regionSampleKm))+1))
	ctx, cancel := context.WithTimeout(ctx, regionLookupTimeout)
	defer cancel()
	names := make([]string, n)
	errs := make([]error, n)
	slots := make(chan struct{}, regionLookupWorkers)
	var wg sync.WaitGroup
	for i := range n {
		t := float64(i) / float64(n-1)
		p := latLng{Lat: from.Lat + (to.Lat-from.Lat)*t, Lng: from.Lng + (to.Lng-from.Lng)*t}
		wg.Add(1)
		slots <- struct{}{}
		go func() {
			defer wg.Done()
			defer func() { <-slots }()
			names[i], errs[i] = a.regionName(ctx, p)
		}()
	}
	wg.Wait()
	for _, err := range errs {
		if err != nil {
			log.Printf("찾아가기 지역을 구하지 못했습니다: %v", err)
			return nil
		}
	}
	return regionsAlong(names)
}

// tripRegionsFor는 이 커플이 같은 두 곳 사이를 오간 적이 있으면 그때 구한 구간을 다시 쓰고, 없으면 카카오 API로 구한다.
func (a *app) tripRegionsFor(ctx context.Context, q queryer, coupleID string, from, to latLng, km float64) []tripRegion {
	var (
		regions []tripRegion
		same    bool
	)
	err := q.QueryRow(ctx, `select regions, from_lat = $2 and from_lng = $3 from map_trips
		where couple_id = $1 and regions <> '[]'::jsonb
		and ((from_lat = $2 and from_lng = $3 and to_lat = $4 and to_lng = $5) or (from_lat = $4 and from_lng = $5 and to_lat = $2 and to_lng = $3))
		order by started_at desc limit 1`, coupleID, from.Lat, from.Lng, to.Lat, to.Lng).Scan(&regions, &same)
	if err == nil && len(regions) > 0 {
		if same {
			return regions
		}
		return reversedRegions(regions)
	}
	if regions = a.lookupRegions(ctx, from, to, km); regions == nil {
		return []tripRegion{}
	}
	return regions
}

// 출발할 때 구간을 못 구했거나 이 기능보다 먼저 출발한 것을 이 간격마다 다시 채운다.
const tripRegionFillTick = 10 * time.Minute

func (a *app) runTripRegionFill(ctx context.Context) {
	ticker := time.NewTicker(tripRegionFillTick)
	defer ticker.Stop()
	for {
		if err := a.fillTripRegions(ctx); err != nil {
			log.Printf("찾아가기 지역 채우기: %v", err)
		}
		select {
		case <-ctx.Done():
			return
		case <-ticker.C:
		}
	}
}

// fillTripRegions는 가는 중인데 구간이 빈 찾아가기에 구간을 채우고, 두 사람 화면이 지도를 다시 받게 알린다.
func (a *app) fillTripRegions(ctx context.Context) error {
	if a.cfg.KakaoRESTAPIKey == "" {
		return nil
	}
	rows, err := a.db.Query(ctx, `select id::text, couple_id::text, from_lat, from_lng, to_lat, to_lng, distance_km from map_trips
		where ended_at is null and claimed_at is null and arrives_at > $1 and regions = '[]'::jsonb order by started_at limit 20`, a.now())
	if err != nil {
		return err
	}
	type pending struct {
		id, coupleID string
		from, to     latLng
		km           float64
	}
	trips, err := pgx.CollectRows(rows, func(row pgx.CollectableRow) (pending, error) {
		var p pending
		err := row.Scan(&p.id, &p.coupleID, &p.from.Lat, &p.from.Lng, &p.to.Lat, &p.to.Lng, &p.km)
		return p, err
	})
	if err != nil {
		return err
	}
	for _, p := range trips {
		regions := a.tripRegionsFor(ctx, a.db, p.coupleID, p.from, p.to, p.km)
		if len(regions) == 0 {
			continue
		}
		tag, err := a.db.Exec(ctx, `update map_trips set regions = $2 where id::text = $1 and regions = '[]'::jsonb`, p.id, regions)
		if err != nil {
			return err
		}
		if tag.RowsAffected() > 0 {
			a.changes.bump(p.coupleID, "", a.now(), areaMap)
		}
	}
	return nil
}
