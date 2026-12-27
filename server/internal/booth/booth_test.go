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
)

func TestUploadImageKeepsFileWithoutRow(t *testing.T) {
	a := newDBApp(t)
	a.Cfg.PhotoDir = t.TempDir()
	a.UploadLimiter = ratelimit.New(1, time.Minute)
	me, _ := newTestCouple(t, a)

	var original bytes.Buffer
	if err := jpeg.Encode(&original, image.NewRGBA(image.Rect(0, 0, 1600, 2400)), nil); err != nil {
		t.Fatal(err)
	}
	upload := func() *httptest.ResponseRecorder {
		req := httptest.NewRequest(http.MethodPost, "/api/booth/photos", bytes.NewReader(original.Bytes()))
		rec := httptest.NewRecorder()
		httpx.Handler(a.HandleUploadImage).ServeHTTP(rec, req.WithContext(context.WithValue(req.Context(), core.CtxKey{}, me)))
		return rec
	}

	rec := upload()
	if rec.Code != http.StatusOK {
		t.Fatalf("올려야 한다: %d %s", rec.Code, rec.Body)
	}
	var got struct{ URL string }
	if err := json.Unmarshal(rec.Body.Bytes(), &got); err != nil {
		t.Fatal(err)
	}
	name := strings.TrimPrefix(got.URL, "/api/photos/")
	data, err := os.ReadFile(filepath.Join(a.Cfg.PhotoDir, name))
	if err != nil {
		t.Fatalf("파일이 있어야 한다: %v", err)
	}
	cfg, err := jpeg.DecodeConfig(bytes.NewReader(data))
	if err != nil {
		t.Fatal(err)
	}
	if cfg.Height != imaging.GradeBooth.Side {
		t.Fatalf("긴 변을 줄이지 않아야 한다: %dx%d", cfg.Width, cfg.Height)
	}

	// 정리 작업이 한 시간 지난 파일을 지우는지 본다. DB에 행이 없어서 고아 파일로 본다.
	old := time.Now().Add(-2 * time.Hour)
	for _, file := range []string{name, strings.Replace(name, ".jpg", "_thumb.jpg", 1)} {
		if err := os.Chtimes(filepath.Join(a.Cfg.PhotoDir, file), old, old); err != nil {
			t.Fatal(err)
		}
	}
	if err := a.Media.SweepPhotos(context.Background()); err != nil {
		t.Fatal(err)
	}
	if _, err := os.Stat(filepath.Join(a.Cfg.PhotoDir, name)); !os.IsNotExist(err) {
		t.Fatalf("한 시간 지난 네컷은 지워야 한다: %v", err)
	}

	if rec := upload(); rec.Code != http.StatusTooManyRequests {
		t.Fatalf("너무 자주 올리면 막아야 한다: %d", rec.Code)
	}
}
