package booth

import (
	"encoding/base64"
	"encoding/json"
	"errors"
	"net/http"
	"regexp"

	"thread-of-destiny/server/internal/httpx"
	"thread-of-destiny/server/internal/media"
)

// 본문이 사진 바이트라서 만든 방법은 헤더로 받는다. 한글 멘트가 들어가서 JSON을 base64url로 싸서 보낸다.
const recipeHeaderName = "X-Booth-Recipe"

const (
	// 9칸에 멘트까지 넣어도 2KB를 넘지 않아서 넉넉히 둔다.
	recipeMaxBytes = 8 << 10
	recipeMaxCells = 9
	// 서버가 만드는 사진의 긴 변보다 훨씬 커서, 이보다 크면 잘못 보낸 값으로 본다.
	recipeMaxSide = 20000
)

var photoIDPattern = regexp.MustCompile(`^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$`)

const recipeInvalid = "다시 꾸밀 정보를 읽지 못했어요. 앱을 새로 고친 뒤 다시 완성해 주세요"

type recipeCell struct {
	PhotoID string `json:"photoId"`
	W       int    `json:"w"`
	H       int    `json:"h"`
}

func (c recipeCell) isValid() bool {
	return photoIDPattern.MatchString(c.PhotoID) && c.W > 0 && c.H > 0 && c.W <= recipeMaxSide && c.H <= recipeMaxSide
}

// recipe는 서버가 읽는 만든 방법의 일부다. 나머지(자리, 필터, 프레임, 멘트)는 웹만 읽는다.
// 기기에서 가져온 사진이 든 네컷은 서버에 그 사진이 없어서 칸을 비우고 꾸민 값만 보낸다. 그 값으로 세팅을 저장한다.
type recipe struct {
	Cells []recipeCell `json:"cells"`
}

func (r recipe) photos() []media.Photo {
	photos := make([]media.Photo, 0, len(r.Cells))
	for _, c := range r.Cells {
		full, thumb := media.PhotoURLs(c.PhotoID)
		photos = append(photos, media.Photo{ID: c.PhotoID, URL: full, ThumbURL: thumb, Width: c.W, Height: c.H})
	}
	return photos
}

func readRecipe(data []byte) (recipe, error) {
	var r recipe
	if len(data) > recipeMaxBytes || json.Unmarshal(data, &r) != nil || len(r.Cells) > recipeMaxCells {
		return r, errors.New(recipeInvalid)
	}
	for _, c := range r.Cells {
		if !c.isValid() {
			return r, errors.New(recipeInvalid)
		}
	}
	return r, nil
}

// recipeHeader는 헤더에 실린 만든 방법을 풀어 DB에 넣을 JSON으로 돌려준다. 헤더가 없으면 nil이다.
func recipeHeader(value string) ([]byte, error) {
	if value == "" {
		return nil, nil
	}
	data, err := base64.RawURLEncoding.DecodeString(value)
	if err != nil {
		return nil, httpx.Error(http.StatusBadRequest, recipeInvalid)
	}
	if _, err := readRecipe(data); err != nil {
		return nil, httpx.Error(http.StatusBadRequest, recipeInvalid)
	}
	return data, nil
}
