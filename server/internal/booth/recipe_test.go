package booth

import (
	"bytes"
	"context"
	"encoding/base64"
	"net/http"
	"net/http/httptest"
	"testing"
	"time"

	"thread-of-destiny/server/internal/core"
	"thread-of-destiny/server/internal/httpx"
	"thread-of-destiny/server/internal/ratelimit"
)

const photoA = "0b9c7e2a-4f1d-4c3a-9e8b-1a2b3c4d5e6f"

func createWithRecipe(t *testing.T, a *Service, u core.User, recipe string) *httptest.ResponseRecorder {
	t.Helper()
	req := httptest.NewRequest(http.MethodPost, "/api/booth/sheets", bytes.NewReader(sheetJPEG(t)))
	if recipe != "" {
		req.Header.Set(recipeHeaderName, base64.RawURLEncoding.EncodeToString([]byte(recipe)))
	}
	rec := httptest.NewRecorder()
	httpx.Handler(a.HandleCreateSheet).ServeHTTP(rec, req.WithContext(context.WithValue(req.Context(), core.CtxKey{}, u)))
	return rec
}

func TestSheetKeepsRecipe(t *testing.T) {
	a := newDBApp(t)
	a.Cfg.PhotoDir = t.TempDir()
	a.UploadLimiter = ratelimit.New(10, time.Minute)
	me, partner := newTestCouple(t, a)

	rec := createWithRecipe(t, a, me, `{"v":1,"layout":"s4","caption":{"custom":"우리 둘"},"cells":[{"photoId":"`+photoA+`","w":1600,"h":1200,"place":{"zoom":1.5}}]}`)
	if rec.Code != http.StatusCreated {
		t.Fatalf("넣어야 한다: %d %s", rec.Code, rec.Body)
	}
	got := decode[[]Sheet](t, call(t, httpx.Handler(a.HandleListSheets), partner, http.MethodGet, "/api/booth/sheets", nil, ""))
	if len(got) != 1 || len(got[0].RecipePhotos) != 1 {
		t.Fatalf("만든 방법과 사진 주소를 돌려줘야 한다: %+v", got)
	}
	photo := got[0].RecipePhotos[0]
	if photo.ID != photoA || photo.URL != "/api/photos/"+photoA+".jpg" || photo.Width != 1600 || photo.Height != 1200 {
		t.Fatalf("칸의 사진 = %+v", photo)
	}
	if !bytes.Contains(got[0].Recipe, []byte("우리 둘")) || !bytes.Contains(got[0].Recipe, []byte(`"zoom":1.5`)) {
		t.Fatalf("웹이 보낸 나머지 값도 그대로 돌려줘야 한다: %s", got[0].Recipe)
	}

	// 예전 앱은 기기에서 가져온 사진이 들어간 네컷을 만든 방법 없이 넣는다.
	if rec := createWithRecipe(t, a, me, ""); rec.Code != http.StatusCreated || bytes.Contains(rec.Body.Bytes(), []byte("recipe")) {
		t.Fatalf("만든 방법 없이도 넣어야 한다: %d %s", rec.Code, rec.Body)
	}
	// 지금 앱은 칸을 비우고 꾸민 값만 보낸다. 다시 꾸밀 사진은 없지만 세팅은 남는다.
	rec = createWithRecipe(t, a, me, `{"v":1,"layout":"g4","frameId":"film","cells":[]}`)
	styleOnly := decode[Sheet](t, rec)
	if rec.Code != http.StatusCreated || !bytes.Contains(styleOnly.Recipe, []byte(`"film"`)) || len(styleOnly.RecipePhotos) != 0 {
		t.Fatalf("꾸민 값만 든 만든 방법도 남겨야 한다: %d %s", rec.Code, rec.Body)
	}

	for _, bad := range []string{`not json`, `{"cells":[{"photoId":"../etc","w":1,"h":1}]}`, `{"cells":[{"photoId":"` + photoA + `","w":0,"h":1}]}`} {
		if rec := createWithRecipe(t, a, me, bad); rec.Code != http.StatusBadRequest {
			t.Fatalf("잘못된 만든 방법은 막아야 한다 %q: %d", bad, rec.Code)
		}
	}
}
