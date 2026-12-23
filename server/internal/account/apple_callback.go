package account

import (
	"net/http"
	"net/url"

	"thread-of-destiny/server/internal/httpx"
)

const (
	androidPackage = "kr.co.cdd.threadofdestiny"
	androidScheme  = "threadofdestiny"
)

// HandleAppleAndroidCallback은 Android 앱이 브라우저 창에서 연 애플 로그인의 결과를 받아 앱으로 넘긴다.
// 애플은 https 주소에 form_post로만 돌려줘서 앱이 바로 받을 수 없다. 여기서는 토큰을 믿거나 저장하지 않고,
// state는 앱이, id_token은 앱이 다시 부르는 HandleAppleSignIn이 확인한다.
func (a *Service) HandleAppleAndroidCallback(w http.ResponseWriter, r *http.Request) error {
	r.Body = http.MaxBytesReader(w, r.Body, 64<<10)
	if err := r.ParseForm(); err != nil {
		return httpx.Error(http.StatusBadRequest, "요청을 읽지 못했어요")
	}
	params := url.Values{}
	for _, key := range []string{"state", "code", "id_token", "error"} {
		if value := r.PostFormValue(key); value != "" {
			params.Set(key, value)
		}
	}
	// 같은 주소를 쓰는 다른 앱이 토큰을 가로채지 못하게 패키지명까지 적은 intent 주소로 보낸다.
	target := "intent://apple-signin?" + params.Encode() + "#Intent;scheme=" + androidScheme + ";package=" + androidPackage + ";end"
	w.Header().Set("Cache-Control", "no-store")
	w.Header().Set("Location", target)
	w.WriteHeader(http.StatusSeeOther)
	return nil
}
