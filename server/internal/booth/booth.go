package booth

import (
	"net/http"
	"time"

	"thread-of-destiny/server/internal/core"
	"thread-of-destiny/server/internal/httpx"
	"thread-of-destiny/server/internal/imaging"
	"thread-of-destiny/server/internal/media"
)

// POST /api/booth/photos — 만든 네컷을 앱이 사진 보관함에 저장할 수 있게 잠깐 올려 둔다. 앱은 주소로 내려받아야 저장한다.
// DB에 남기지 않아서 사진 정리 작업(media.SweepPhotos)이 한 시간 지난 파일을 지운다.
func (a *Service) HandleUploadImage(w http.ResponseWriter, r *http.Request) error {
	if wait, ok := a.UploadLimiter.Allow(core.CurrentUser(r).ID, time.Now()); !ok {
		return httpx.TooManyRequests(wait, "네컷을 너무 자주 저장했어요. 잠시 뒤에 다시 저장해 주세요")
	}
	processed, err := a.Media.ReceivePhoto(w, r, imaging.GradeBooth)
	if err != nil {
		return err
	}
	// 사진 id는 다른 사진처럼 DB가 만든 uuid를 써서 정리 작업과 사진 주소가 같은 꼴로 알아본다.
	var id string
	if err := a.DB.QueryRow(r.Context(), `select gen_random_uuid()::text`).Scan(&id); err != nil {
		return err
	}
	if err := a.Media.WritePhotoFiles(id, processed); err != nil {
		return err
	}
	url, _ := media.PhotoURLs(id)
	return httpx.WriteJSON(w, http.StatusOK, map[string]string{"url": url})
}
