package core

import (
	"bytes"
	"encoding/json"
	"errors"
	"math"
	"strings"
	"unicode/utf8"
)

// 먹도감 음식이나 깃발과 이은 버킷리스트.
type LinkedBucket struct {
	ID    string `json:"id"`
	Title string `json:"title"`
	// 다 했다고 체크했는지. 지도 화면이 체크한 버킷리스트와 이은 자리를 갔던 곳으로 그린다.
	Done bool `json:"done"`
	// 이룬 사진의 썸네일. 지도 팝업이 보여 준다. 사진이 없으면 빼고 보낸다.
	ThumbURL string `json:"thumbUrl,omitempty"`
}

// 장소 검색(/api/location/search)에서 고른 곳이다.
type PickedPlace struct {
	Label   string  `json:"label"`
	Address string  `json:"address"`
	Lat     float64 `json:"lat"`
	Lng     float64 `json:"lng"`
}

// Args는 장소 네 열(place_label, place_address, place_lat, place_lng)에 넣을 값이다. 장소가 없으면 모두 NULL이다.
func (p *PickedPlace) Args() []any {
	if p == nil {
		return []any{nil, nil, nil, nil}
	}
	return []any{p.Label, p.Address, p.Lat, p.Lng}
}

// PickedPlaceOf는 읽어 온 장소 네 열로 장소를 만든다. 이름이나 좌표가 비었으면 장소가 없는 것이다.
func PickedPlaceOf(label, address *string, lat, lng *float64) *PickedPlace {
	if label == nil || lat == nil || lng == nil {
		return nil
	}
	p := &PickedPlace{Label: *label, Lat: *lat, Lng: *lng}
	if address != nil {
		p.Address = *address
	}
	return p
}

// CleanPickedPlace는 보낸 장소 JSON을 읽는다. 없거나 null이면 nil이다.
func CleanPickedPlace(raw json.RawMessage) (*PickedPlace, error) {
	if len(raw) == 0 || bytes.Equal(bytes.TrimSpace(raw), []byte("null")) {
		return nil, nil
	}
	var p PickedPlace
	if err := json.Unmarshal(raw, &p); err != nil {
		return nil, errors.New("장소를 읽지 못했어요")
	}
	p.Label, p.Address = strings.TrimSpace(p.Label), strings.TrimSpace(p.Address)
	if p.Label == "" || utf8.RuneCountInString(p.Label) > LocationLabelMaxRunes || utf8.RuneCountInString(p.Address) > LocationLabelMaxRunes || !ValidCoordinate(p.Lat, p.Lng) {
		return nil, errors.New("장소가 올바르지 않아요")
	}
	p.Lat, p.Lng = RoundCoordinate(p.Lat), RoundCoordinate(p.Lng)
	return &p, nil
}

const LocationLabelMaxRunes = 100

// RoundCoordinate는 좌표를 소수 넷째 자리(약 11m)로 줄인다. 지도에서 건물을 가리키기에 충분하고 그보다 정밀한 값은 쓸 데가 없다.
func RoundCoordinate(v float64) float64 { return math.Round(v*10000) / 10000 }

func ValidCoordinate(lat, lng float64) bool {
	return lat >= -90 && lat <= 90 && lng >= -180 && lng <= 180 && !math.IsNaN(lat) && !math.IsNaN(lng)
}
