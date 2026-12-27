package booth

import (
	"bytes"
	"context"
	"encoding/json"
	"image"
	"image/jpeg"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strings"
	"testing"
	"time"

	"thread-of-destiny/server/internal/core"
	"thread-of-destiny/server/internal/httpx"
	"thread-of-destiny/server/internal/imaging"
	"thread-of-destiny/server/internal/ratelimit"
	"thread-of-destiny/server/internal/testutil"
)

func call(t *testing.T, h httpx.Handler, u core.User, method, target string, body []byte, id string) *httptest.ResponseRecorder {
	t.Helper()
	req := httptest.NewRequest(method, target, bytes.NewReader(body))
	if id != "" {
		req.SetPathValue("id", id)
	}
	rec := httptest.NewRecorder()
	h.ServeHTTP(rec, req.WithContext(context.WithValue(req.Context(), core.CtxKey{}, u)))
	return rec
}

func decode[T any](t *testing.T, rec *httptest.ResponseRecorder) T {
	t.Helper()
	var v T
	if err := json.Unmarshal(rec.Body.Bytes(), &v); err != nil {
		t.Fatalf("%v: %s", err, rec.Body)
	}
	return v
}

// 긴 변만 저장본 크기로 둔 길쭉한 그림이다. 1600x2400을 쓰면 -race에서 올릴 때마다 1초 넘게 걸린다.
func sheetJPEG(t *testing.T) []byte {
	t.Helper()
	var buf bytes.Buffer
	if err := jpeg.Encode(&buf, image.NewRGBA(image.Rect(0, 0, 100, imaging.GradeBooth.Side)), nil); err != nil {
		t.Fatal(err)
	}
	return buf.Bytes()
}

func fileOf(a *Service, url string) string {
	return filepath.Join(a.Cfg.PhotoDir, strings.TrimPrefix(url, "/api/photos/"))
}

func TestSheetsAreSharedReplacedAndDeleted(t *testing.T) {
	a := newDBApp(t)
	a.Cfg.PhotoDir = t.TempDir()
	a.UploadLimiter = ratelimit.New(10, time.Minute)
	me, partner := newTestCouple(t, a)
	body := sheetJPEG(t)
	create := httpx.Handler(a.HandleCreateSheet)
	list := httpx.Handler(a.HandleListSheets)
	remove := httpx.Handler(a.HandleDeleteSheet)

	rec := call(t, create, me, http.MethodPost, "/api/booth/sheets", body, "")
	if rec.Code != http.StatusCreated {
		t.Fatalf("넣어야 한다: %d %s", rec.Code, rec.Body)
	}
	first := decode[Sheet](t, rec)
	data, err := os.ReadFile(fileOf(a, first.URL))
	if err != nil {
		t.Fatalf("파일이 있어야 한다: %v", err)
	}
	if cfg, err := jpeg.DecodeConfig(bytes.NewReader(data)); err != nil || cfg.Height != imaging.GradeBooth.Side || first.Height != cfg.Height {
		t.Fatalf("긴 변을 줄이지 않아야 한다: %+v %v", cfg, err)
	}
	if !bytes.Equal(data, body) {
		t.Fatal("웹이 만든 JPEG를 다시 압축하지 않고 그대로 둬야 한다")
	}
	if _, err := os.Stat(fileOf(a, first.ThumbURL)); err != nil {
		t.Fatalf("썸네일이 있어야 한다: %v", err)
	}

	// 상대가 넣은 것도 같이 보인다.
	got := decode[[]Sheet](t, call(t, list, partner, http.MethodGet, "/api/booth/sheets", nil, ""))
	if len(got) != 1 || got[0].ID != first.ID || got[0].AuthorID != me.ID {
		t.Fatalf("상대에게도 보여야 한다: %+v", got)
	}

	// 상대는 내 것을 바꾸지 못하고 새로 넣기만 한다.
	theirs := decode[Sheet](t, call(t, create, partner, http.MethodPost, "/api/booth/sheets?replaces="+first.ID, body, ""))
	if got := decode[[]Sheet](t, call(t, list, me, http.MethodGet, "/api/booth/sheets", nil, "")); len(got) != 2 || got[0].ID != theirs.ID {
		t.Fatalf("상대가 넘긴 replaces로 내 것을 지우면 안 된다: %+v", got)
	}

	// 내가 넣은 것은 바꾼다. 앞의 파일은 지운다.
	second := decode[Sheet](t, call(t, create, me, http.MethodPost, "/api/booth/sheets?replaces="+first.ID, body, ""))
	got = decode[[]Sheet](t, call(t, list, me, http.MethodGet, "/api/booth/sheets", nil, ""))
	if len(got) != 2 || got[0].ID != second.ID || got[1].ID != theirs.ID {
		t.Fatalf("바꾼 것만 남고 최근 것부터 와야 한다: %+v", got)
	}
	if _, err := os.Stat(fileOf(a, first.URL)); !os.IsNotExist(err) {
		t.Fatalf("바꾼 네컷의 파일은 지워야 한다: %v", err)
	}

	// 보관함에 든 파일은 오래돼도 정리 작업이 지우지 않는다.
	old := time.Now().Add(-2 * time.Hour)
	for _, url := range []string{second.URL, second.ThumbURL} {
		if err := os.Chtimes(fileOf(a, url), old, old); err != nil {
			t.Fatal(err)
		}
	}
	if err := a.Media.SweepPhotos(context.Background()); err != nil {
		t.Fatal(err)
	}
	if _, err := os.Stat(fileOf(a, second.URL)); err != nil {
		t.Fatalf("보관함의 네컷은 남아야 한다: %v", err)
	}

	// 같이 보는 보관함이라 상대도 지운다.
	if rec := call(t, remove, partner, http.MethodDelete, "/api/booth/sheets/"+second.ID, nil, second.ID); rec.Code != http.StatusNoContent {
		t.Fatalf("상대도 지울 수 있어야 한다: %d %s", rec.Code, rec.Body)
	}
	if _, err := os.Stat(fileOf(a, second.URL)); !os.IsNotExist(err) {
		t.Fatalf("지운 네컷의 파일은 지워야 한다: %v", err)
	}
	if rec := call(t, remove, me, http.MethodDelete, "/api/booth/sheets/"+second.ID, nil, second.ID); rec.Code != http.StatusNotFound {
		t.Fatalf("이미 지운 것은 404여야 한다: %d", rec.Code)
	}
}

func TestCreateSheetIsRateLimited(t *testing.T) {
	a := newDBApp(t)
	a.Cfg.PhotoDir = t.TempDir()
	a.UploadLimiter = ratelimit.New(1, time.Minute)
	me, _ := newTestCouple(t, a)
	body := sheetJPEG(t)
	create := httpx.Handler(a.HandleCreateSheet)
	if rec := call(t, create, me, http.MethodPost, "/api/booth/sheets", body, ""); rec.Code != http.StatusCreated {
		t.Fatalf("넣어야 한다: %d %s", rec.Code, rec.Body)
	}
	if rec := call(t, create, me, http.MethodPost, "/api/booth/sheets", body, ""); rec.Code != http.StatusTooManyRequests {
		t.Fatalf("너무 자주 넣으면 막아야 한다: %d", rec.Code)
	}
}

func TestCreateSheetSpendsPointsOnlyForNewSheets(t *testing.T) {
	a := newDBApp(t)
	a.Cfg.PhotoDir = t.TempDir()
	a.UploadLimiter = ratelimit.New(10, time.Minute)
	me, partner := testutil.NewTestCouple(t, a.App)
	body := sheetJPEG(t)
	create := httpx.Handler(a.HandleCreateSheet)
	ctx := context.Background()
	pointsOf := func(u core.User) int {
		t.Helper()
		points, err := core.PointsOf(ctx, a.DB, u.ID)
		if err != nil {
			t.Fatal(err)
		}
		return points
	}

	if rec := call(t, create, me, http.MethodPost, "/api/booth/sheets", body, ""); rec.Code != http.StatusConflict {
		t.Fatalf("실타래가 모자라면 넣지 않아야 한다: %d %s", rec.Code, rec.Body)
	}
	if got := decode[[]Sheet](t, call(t, a.HandleListSheets, me, http.MethodGet, "/api/booth/sheets", nil, "")); len(got) != 0 {
		t.Fatalf("모자라서 막은 네컷은 보관함에 없어야 한다: %+v", got)
	}

	grantPoints(t, a, me, SheetPrice+300)
	first := decode[Sheet](t, call(t, create, me, http.MethodPost, "/api/booth/sheets", body, ""))
	if got := pointsOf(me); got != 300 {
		t.Fatalf("새로 넣으면 한 장 값만큼 써야 한다: %d", got)
	}

	// 내 네컷을 고쳐 바꾸는 것은 장수가 늘지 않아서 쓰지 않는다. 실타래가 모자라도 바꾼다.
	second := decode[Sheet](t, call(t, create, me, http.MethodPost, "/api/booth/sheets?replaces="+first.ID, body, ""))
	if got := pointsOf(me); got != 300 {
		t.Fatalf("바꾸기는 실타래를 쓰지 않아야 한다: %d", got)
	}

	// 상대 것을 replaces로 넘겨도 바꾸지 못하고 새로 넣는 것이라 값을 낸다.
	grantPoints(t, a, partner, SheetPrice)
	if rec := call(t, create, partner, http.MethodPost, "/api/booth/sheets?replaces="+second.ID, body, ""); rec.Code != http.StatusCreated {
		t.Fatalf("상대는 새로 넣어야 한다: %d %s", rec.Code, rec.Body)
	}
	if got := pointsOf(partner); got != 0 {
		t.Fatalf("상대가 새로 넣으면 상대 실타래를 써야 한다: %d", got)
	}

	// 지워도 쓴 실타래는 돌려주지 않는다.
	if rec := call(t, a.HandleDeleteSheet, partner, http.MethodDelete, "/api/booth/sheets/"+second.ID, nil, second.ID); rec.Code != http.StatusNoContent {
		t.Fatalf("지워야 한다: %d %s", rec.Code, rec.Body)
	}
	if got := pointsOf(me); got != 300 {
		t.Fatalf("지워도 돌려주지 않아야 한다: %d", got)
	}
}
