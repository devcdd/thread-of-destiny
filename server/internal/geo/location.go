package geo

import (
	"cmp"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"log"
	"math"
	"net/http"
	"net/url"
	"strconv"
	"strings"
	"time"
	"unicode/utf8"

	"thread-of-destiny/server/internal/core"
	"thread-of-destiny/server/internal/httpx"
)

const locationQueryMaxRunes = 60

const placeResultsMax = 10

const earthRadiusKm = 6371.0

// 주소 검색 결과 한 곳. label은 화면에 보이고 저장되는 이름이다.
type place struct {
	Label   string  `json:"label"`
	Address string  `json:"address"`
	Lat     float64 `json:"lat"`
	Lng     float64 `json:"lng"`
	// 찾는 사람의 기기 위치에서 떨어진 거리(m). 위치를 같이 보내 가게 이름으로 찾은 곳에만 있다.
	DistanceM *int `json:"distanceM,omitempty"`
}

// 등록한 위치. 지도에 찍을 수 있게 좌표도 내려 준다. 좌표는 저장할 때 core.RoundCoordinate로 줄인 값이다.
type UserLocation struct {
	Label string  `json:"label"`
	Lat   float64 `json:"lat"`
	Lng   float64 `json:"lng"`
}

var errLocalSearchOff = errors.New("주소 검색을 쓸 수 없어요. 잠시 뒤에 다시 해 주세요")

// distanceKm는 두 좌표 사이의 지표면 직선 거리(하버사인)다.
func distanceKm(lat1, lng1, lat2, lng2 float64) float64 {
	rad := func(deg float64) float64 { return deg * math.Pi / 180 }
	dLat := rad(lat2 - lat1)
	dLng := rad(lng2 - lng1)
	h := math.Sin(dLat/2)*math.Sin(dLat/2) + math.Cos(rad(lat1))*math.Cos(rad(lat2))*math.Sin(dLng/2)*math.Sin(dLng/2)
	return 2 * earthRadiusKm * math.Asin(math.Min(1, math.Sqrt(h)))
}

// roundDistance는 화면이 보여 주는 소수 첫째 자리까지만 남긴다.
func roundDistance(km float64) float64 { return math.Round(km*10) / 10 }

// 카카오 로컬 API는 좌표를 문자열로 준다(x가 경도, y가 위도).
type kakaoDocument struct {
	PlaceName       string `json:"place_name"`
	AddressName     string `json:"address_name"`
	RoadAddressName string `json:"road_address_name"`
	RoadAddress     *struct {
		AddressName string `json:"address_name"`
	} `json:"road_address"`
	X string `json:"x"`
	Y string `json:"y"`
	// 요청에 x, y를 보냈을 때만 온다. 미터 단위 숫자 문자열이다.
	Distance string `json:"distance"`
}

// kakaoNearRadius는 가까운 순으로 찾을 때의 반경(m)이다. 카카오가 받는 가장 큰 값이라, 그 밖의 가게는 가까운 순 결과에 들지 않는다.
const kakaoNearRadius = 20000

// near가 있으면 결과마다 그 자리에서의 거리가 붙는다. byDistance면 near에서 kakaoNearRadius 안을 가까운 순으로 찾는다. 주소 검색은 near를 쓰지 않는다.
func (a *Service) kakaoLocal(ctx context.Context, kind, query string, size int, near *latLng, byDistance bool) ([]kakaoDocument, error) {
	params := url.Values{"query": {query}, "size": {strconv.Itoa(size)}}
	if near != nil {
		params.Set("x", strconv.FormatFloat(near.Lng, 'f', 6, 64))
		params.Set("y", strconv.FormatFloat(near.Lat, 'f', 6, 64))
		if byDistance {
			params.Set("sort", "distance")
			params.Set("radius", strconv.Itoa(kakaoNearRadius))
		}
	}
	var body struct {
		Documents []kakaoDocument `json:"documents"`
	}
	if err := a.kakaoGet(ctx, fmt.Sprintf("/v2/local/search/%s.json", kind), params, &body); err != nil {
		return nil, err
	}
	return body.Documents, nil
}

// kakaoGet은 카카오 로컬 API path를 params로 불러 out에 담는다. 200이 아니면 로그를 남기고 errLocalSearchOff를 돌려준다.
func (a *Service) kakaoGet(ctx context.Context, path string, params url.Values, out any) error {
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, a.KakaoLocalBase+path+"?"+params.Encode(), nil)
	if err != nil {
		return err
	}
	req.Header.Set("Authorization", "KakaoAK "+a.Cfg.KakaoRESTAPIKey)
	res, err := a.HTTPClient.Do(req)
	if err != nil {
		return err
	}
	defer res.Body.Close()
	if res.StatusCode != http.StatusOK {
		var body struct {
			Message string `json:"message"`
		}
		_ = json.NewDecoder(res.Body).Decode(&body)
		// 카카오 앱 설정에서 카카오맵을 켜지 않으면 403과 함께 "disabled OPEN_MAP_AND_LOCAL service"가 온다.
		log.Printf("kakao local %s: %d %s", path, res.StatusCode, body.Message)
		return errLocalSearchOff
	}
	return json.NewDecoder(res.Body).Decode(out)
}

// addressAt은 좌표에 있는 건물 이름이나 주소를 찾는다. 바다 위처럼 주소가 없는 곳이면 nil이다.
// 이름은 건물 이름, 도로명 주소, 지번 주소 순으로 고르고, 좌표는 건물로 옮기지 않고 받은 그대로 둔다.
func (a *Service) addressAt(ctx context.Context, at latLng) (*place, error) {
	params := url.Values{"x": {strconv.FormatFloat(at.Lng, 'f', 6, 64)}, "y": {strconv.FormatFloat(at.Lat, 'f', 6, 64)}}
	var body struct {
		Documents []struct {
			Address *struct {
				AddressName string `json:"address_name"`
			} `json:"address"`
			RoadAddress *struct {
				AddressName  string `json:"address_name"`
				BuildingName string `json:"building_name"`
			} `json:"road_address"`
		} `json:"documents"`
	}
	if err := a.kakaoGet(ctx, "/v2/local/geo/coord2address.json", params, &body); err != nil {
		return nil, err
	}
	if len(body.Documents) == 0 {
		return nil, nil
	}
	d := body.Documents[0]
	var building, road, jibun string
	if d.RoadAddress != nil {
		building, road = strings.TrimSpace(d.RoadAddress.BuildingName), d.RoadAddress.AddressName
	}
	if d.Address != nil {
		jibun = d.Address.AddressName
	}
	label := cmp.Or(building, road, jibun)
	if label == "" {
		return nil, nil
	}
	address := cmp.Or(road, jibun)
	if address == label {
		address = jibun
	}
	if address == label {
		address = ""
	}
	return &place{Label: label, Address: address, Lat: at.Lat, Lng: at.Lng}, nil
}

// searchKey는 이름을 견줄 때 쓰는 꼴이다. 띄어쓰기와 대소문자는 보지 않는다.
func searchKey(s string) string { return strings.ToLower(strings.Join(strings.Fields(s), "")) }

// searchPlaces는 주소로 먼저 찾고, 가게나 건물 이름으로도 찾아 이어 붙인다.
// near가 있으면 이름이 검색어와 똑같은 곳, 이름에 검색어가 든 가까운 가게, 주소, 나머지 이름 검색 결과 순으로 둔다.
// 카카오의 가까운 순 검색은 검색어와 조금만 겹쳐도 가까우면 앞에 둬서("서울역"에 강남역 가게), 이름에 검색어가 든 곳만 가까운 순으로 쓴다.
func (a *Service) searchPlaces(ctx context.Context, query string, near *latLng) ([]place, error) {
	addresses, err := a.kakaoLocal(ctx, "address", query, 5, nil, false)
	if err != nil {
		return nil, err
	}
	keywords, err := a.kakaoLocal(ctx, "keyword", query, placeResultsMax, near, false)
	if err != nil {
		return nil, err
	}
	var nearby []kakaoDocument
	if near != nil {
		if nearby, err = a.kakaoLocal(ctx, "keyword", query, placeResultsMax, near, true); err != nil {
			return nil, err
		}
	}
	seen := map[string]bool{}
	out := []place{}
	add := func(label, address, x, y, distance string) {
		lng, errX := strconv.ParseFloat(x, 64)
		lat, errY := strconv.ParseFloat(y, 64)
		if label == "" || errX != nil || errY != nil || !core.ValidCoordinate(lat, lng) || seen[label] || len(out) >= placeResultsMax {
			return
		}
		seen[label] = true
		p := place{Label: label, Address: address, Lat: lat, Lng: lng}
		if m, err := strconv.Atoi(distance); err == nil {
			p.DistanceM = &m
		}
		out = append(out, p)
	}
	addKeyword := func(d kakaoDocument) {
		address := d.RoadAddressName
		if address == "" {
			address = d.AddressName
		}
		add(d.PlaceName, address, d.X, d.Y, d.Distance)
	}
	key := searchKey(query)
	for _, d := range keywords {
		if near != nil && searchKey(d.PlaceName) == key {
			addKeyword(d)
		}
	}
	for _, d := range nearby {
		if strings.Contains(searchKey(d.PlaceName), key) {
			addKeyword(d)
		}
	}
	for _, d := range addresses {
		road := ""
		if d.RoadAddress != nil {
			road = d.RoadAddress.AddressName
		}
		add(d.AddressName, road, d.X, d.Y, "")
	}
	for _, d := range keywords {
		addKeyword(d)
	}
	return out, nil
}

// parseNear는 요청의 lat, lng를 읽는다. 둘 중 하나라도 없거나 틀리면 nil이라 검색은 위치 없이 찾는다.
func parseNear(q url.Values) *latLng {
	lat, errLat := strconv.ParseFloat(q.Get("lat"), 64)
	lng, errLng := strconv.ParseFloat(q.Get("lng"), 64)
	if errLat != nil || errLng != nil || !core.ValidCoordinate(lat, lng) {
		return nil
	}
	return &latLng{Lat: lat, Lng: lng}
}

// GET /api/location/search?q=&lat=&lng= — 카카오 로컬 API로 주소와 장소를 찾는다. 키는 서버에만 둔다.
// lat, lng는 찾는 사람의 기기 위치이고 가까운 순으로 고르는 데만 쓰고 남기지 않는다.
func (a *Service) HandleSearchLocation(w http.ResponseWriter, r *http.Request) error {
	query := strings.TrimSpace(r.URL.Query().Get("q"))
	if query == "" || utf8.RuneCountInString(query) > locationQueryMaxRunes {
		return httpx.Error(http.StatusBadRequest, "찾을 주소나 장소를 적어 주세요")
	}
	if a.Cfg.KakaoRESTAPIKey == "" {
		return httpx.Error(http.StatusServiceUnavailable, errLocalSearchOff.Error())
	}
	if wait, ok := a.SearchLimiter.Allow(core.CurrentUser(r).ID, time.Now()); !ok {
		return httpx.TooManyRequests(wait, "주소를 너무 자주 찾았어요. 잠시 뒤에 다시 찾아 주세요")
	}
	places, err := a.searchPlaces(r.Context(), query, parseNear(r.URL.Query()))
	if errors.Is(err, errLocalSearchOff) {
		return httpx.Error(http.StatusServiceUnavailable, err.Error())
	}
	if err != nil {
		log.Printf("location search: %v", err)
		return httpx.Error(http.StatusBadGateway, errLocalSearchOff.Error())
	}
	return httpx.WriteJSON(w, http.StatusOK, map[string][]place{"places": places})
}

// GET /api/location/address?lat=&lng= — 지도를 길게 누른 자리의 건물 이름이나 주소를 찾는다. 찾지 못하면 place가 null이다.
// 장소 검색과 같은 카카오 할당량을 써서 같은 횟수 제한을 건다.
func (a *Service) HandleAddressAt(w http.ResponseWriter, r *http.Request) error {
	at := parseNear(r.URL.Query())
	if at == nil {
		return httpx.Error(http.StatusBadRequest, "위치가 올바르지 않아요")
	}
	if a.Cfg.KakaoRESTAPIKey == "" {
		return httpx.Error(http.StatusServiceUnavailable, errLocalSearchOff.Error())
	}
	if wait, ok := a.SearchLimiter.Allow(core.CurrentUser(r).ID, time.Now()); !ok {
		return httpx.TooManyRequests(wait, "주소를 너무 자주 찾았어요. 잠시 뒤에 다시 찾아 주세요")
	}
	found, err := a.addressAt(r.Context(), *at)
	if errors.Is(err, errLocalSearchOff) {
		return httpx.Error(http.StatusServiceUnavailable, err.Error())
	}
	if err != nil {
		log.Printf("address at: %v", err)
		return httpx.Error(http.StatusBadGateway, errLocalSearchOff.Error())
	}
	return httpx.WriteJSON(w, http.StatusOK, map[string]*place{"place": found})
}

// PUT /api/me/location — 검색에서 고른 곳을 내 위치로 둔다. 가는 중인 찾아가기가 끝나게 되면 409로 묻고, ?endsTrips=true로 다시 부르면 끝내고 바꾼다.
func (a *Service) HandlePutLocation(w http.ResponseWriter, r *http.Request) error {
	var body place
	if err := httpx.ReadJSON(r, &body, 1<<10); err != nil {
		return err
	}
	body.Label = strings.TrimSpace(body.Label)
	if body.Label == "" || utf8.RuneCountInString(body.Label) > core.LocationLabelMaxRunes || !core.ValidCoordinate(body.Lat, body.Lng) {
		return httpx.Error(http.StatusBadRequest, "위치가 올바르지 않아요")
	}
	saved := UserLocation{Label: body.Label, Lat: core.RoundCoordinate(body.Lat), Lng: core.RoundCoordinate(body.Lng)}
	if err := a.saveLocation(r.Context(), core.CurrentUser(r), &saved, endsTrips(r)); err != nil {
		return err
	}
	return httpx.WriteJSON(w, http.StatusOK, saved)
}

// DELETE /api/me/location — 가는 중인 찾아가기가 있으면 바꿀 때처럼 409로 먼저 묻는다.
func (a *Service) HandleDeleteLocation(w http.ResponseWriter, r *http.Request) error {
	if err := a.saveLocation(r.Context(), core.CurrentUser(r), nil, endsTrips(r)); err != nil {
		return err
	}
	return httpx.NoContent(w)
}

// 위치를 등록해 달라는 알림을 누르면 지도에서 내 위치를 등록하는 창을 바로 연다(apps/web/src/app/router.ts의 register).
const registerPath = "/settings/map?register=1"

// POST /api/map/ask-location — 위치를 아직 등록하지 않은 상대에게 등록해 달라고 알린다.
func (a *Service) HandleAskLocation(w http.ResponseWriter, r *http.Request) error {
	u := core.CurrentUser(r)
	var isQuiet, isRegistered bool
	err := a.DB.QueryRow(r.Context(), `select me.quiet_mode, p.location_lat is not null
		from users me join users p on p.couple_id = me.couple_id and p.id <> me.id where me.id = $1`, u.ID).Scan(&isQuiet, &isRegistered)
	if err != nil {
		return httpx.NotFound(err, "알릴 상대가 없어요")
	}
	if isRegistered {
		return httpx.Error(http.StatusConflict, "상대가 이미 위치를 등록했어요")
	}
	if isQuiet {
		return httpx.Error(http.StatusConflict, "살금살금 모드를 켜 두어서 알릴 수 없어요. 설정에서 끄고 다시 눌러 주세요")
	}
	if wait, ok := a.AskLimiter.Allow(u.ID, a.Now()); !ok {
		return httpx.TooManyRequests(wait, "이미 알렸어요. 하루에 한 번만 알릴 수 있어요")
	}
	a.NotifyPartner(u, core.PushNote{
		Kind:   core.PushMap,
		Body:   u.Nickname + "님이 위치를 등록해 달라고 했어요. 등록하면 운명의 실이 이어지고 찾아가기를 쓸 수 있어요",
		Path:   registerPath,
		Thread: "map",
	})
	return httpx.NoContent(w)
}

func endsTrips(r *http.Request) bool { return r.URL.Query().Get("endsTrips") == "true" }

func sameCoordinate(a, b *float64) bool {
	if a == nil || b == nil {
		return a == b
	}
	return *a == *b
}

// saveLocation은 내 위치를 loc으로 바꾸고(nil이면 지운다), 좌표가 달라져 실이 바뀌면 가는 중인 찾아가기를 끝낸다.
// 끝낼 것이 있는데 canEndTrips가 아니면 아무것도 바꾸지 않고, 무엇이 끝나는지 적은 409를 돌려준다.
// 먼저 등록하고 기다리던 상대가 있어 실이 새로 이어지면 상대의 종 목록에 남긴다.
func (a *Service) saveLocation(ctx context.Context, u core.User, loc *UserLocation, canEndTrips bool) error {
	tx, err := a.DB.Begin(ctx)
	if err != nil {
		return err
	}
	defer tx.Rollback(ctx)
	var label *string
	var lat, lng *float64
	if loc != nil {
		label, lat, lng = &loc.Label, &loc.Lat, &loc.Lng
	}
	var oldLat, oldLng *float64
	if err := tx.QueryRow(ctx, `select location_lat, location_lng from users where id = $1 for update`, u.ID).Scan(&oldLat, &oldLng); err != nil {
		return err
	}
	if _, err := tx.Exec(ctx, `update users set location_label = $2, location_lat = $3, location_lng = $4 where id = $1`, u.ID, label, lat, lng); err != nil {
		return err
	}
	moved := !sameCoordinate(oldLat, lat) || !sameCoordinate(oldLng, lng)
	var ended []endedTrip
	if moved && u.CoupleID != nil {
		if ended, err = endMovingTrips(ctx, tx, *u.CoupleID, a.Now()); err != nil {
			return err
		}
	}
	if len(ended) > 0 && !canEndTrips {
		var partnerName string
		if err := tx.QueryRow(ctx, `select nickname from users where couple_id = $1 and id <> $2`, *u.CoupleID, u.ID).Scan(&partnerName); err != nil {
			return err
		}
		return httpx.Error(http.StatusConflict, endingTripsText(ended, u.ID, partnerName, loc == nil))
	}
	connects := false
	if loc != nil && oldLat == nil && u.CoupleID != nil {
		if err := tx.QueryRow(ctx, `select exists (select 1 from users where couple_id = $1 and id <> $2 and location_lat is not null)`, *u.CoupleID, u.ID).Scan(&connects); err != nil {
			return err
		}
	}
	if err := tx.Commit(ctx); err != nil {
		return err
	}
	if connects {
		a.LeaveForPartner(u, core.PushNote{Kind: core.PushMap, Body: u.Nickname + "님도 위치를 등록해서 운명의 실이 이어졌어요", Path: travelPath})
	}
	if len(ended) > 0 {
		how := "바꿔서"
		if loc == nil {
			how = "지워서"
		}
		a.LeaveForPartner(u, core.PushNote{Kind: core.PushMap, Body: fmt.Sprintf("%s님이 위치를 %s 가던 찾아가기가 끝났어요", u.Nickname, how), Path: travelPath})
	}
	return nil
}

// coupleLocations는 내 위치와 상대 위치, 그리고 두 사람 모두 위치가 있을 때 둘 사이 거리다.
type coupleLocations struct {
	Mine       *UserLocation
	Partner    *UserLocation
	DistanceKm *float64
}

func locationFrom(label *string, lat, lng *float64) *UserLocation {
	if label == nil || lat == nil || lng == nil {
		return nil
	}
	return &UserLocation{Label: *label, Lat: *lat, Lng: *lng}
}

func (a *Service) LocationsOf(ctx context.Context, u core.User) (coupleLocations, error) {
	var (
		label, pLabel *string
		lat, lng      *float64
		pLat, pLng    *float64
	)
	err := a.DB.QueryRow(ctx, `select me.location_label, me.location_lat, me.location_lng, p.location_label, p.location_lat, p.location_lng
		from users me left join users p on p.couple_id = me.couple_id and p.id <> me.id
		where me.id = $1 limit 1`, u.ID).Scan(&label, &lat, &lng, &pLabel, &pLat, &pLng)
	if err != nil {
		return coupleLocations{}, err
	}
	res := coupleLocations{Mine: locationFrom(label, lat, lng), Partner: locationFrom(pLabel, pLat, pLng)}
	if res.Mine != nil && res.Partner != nil {
		km := roundDistance(distanceKm(res.Mine.Lat, res.Mine.Lng, res.Partner.Lat, res.Partner.Lng))
		res.DistanceKm = &km
	}
	return res, nil
}
