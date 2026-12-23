package server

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
	"thread-of-destiny/server/internal/testutil"
)

func TestDexPhotosAreSweptAndRemoved(t *testing.T) {
	c := testutil.NewDBApp(t)
	c.Cfg.PhotoDir = t.TempDir()
	a := newServices(c)
	me, partner := newTestCouple(t, a)
	ctx := context.Background()
	var jpg bytes.Buffer
	if err := jpeg.Encode(&jpg, image.NewRGBA(image.Rect(0, 0, 20, 30)), nil); err != nil {
		t.Fatal(err)
	}
	send := func(h httpx.Handler, id, body string) string {
		t.Helper()
		r := httptest.NewRequest(http.MethodPost, "/", strings.NewReader(body))
		r.SetPathValue("id", id)
		rec := httptest.NewRecorder()
		h.ServeHTTP(rec, r.WithContext(context.WithValue(r.Context(), core.CtxKey{}, me)))
		var item struct{ ID string }
		if err := json.Unmarshal(rec.Body.Bytes(), &item); err != nil || rec.Code >= 300 {
			t.Fatalf("%d %s", rec.Code, rec.Body)
		}
		return item.ID
	}
	send(a.Food.HandlePutFoodPhoto, send(a.Food.HandleCreateFood, "", `{"name":"마라탕","memo":"","eatenOn":"2026-01-02"}`), jpg.String())
	send(a.Play.HandlePutPlayPoster, send(a.Play.HandleCreatePlay, "", `{"title":"위키드","category":"show","memo":""}`), jpg.String())
	send(a.Bucket.HandlePutBucketPhoto, send(a.Bucket.HandleCreateBucket, "", `{"title":"한라산 오르기","categories":["do"]}`), jpg.String())

	orphan := filepath.Join(c.Cfg.PhotoDir, "22222222-2222-2222-2222-222222222222.jpg")
	if err := os.WriteFile(orphan, []byte("x"), 0o644); err != nil {
		t.Fatal(err)
	}
	photos := func() []string {
		t.Helper()
		names, err := filepath.Glob(filepath.Join(c.Cfg.PhotoDir, "*.jpg"))
		if err != nil {
			t.Fatal(err)
		}
		return names
	}
	hoursAgo := time.Now().Add(-2 * time.Hour)
	for _, name := range photos() {
		if err := os.Chtimes(name, hoursAgo, hoursAgo); err != nil {
			t.Fatal(err)
		}
	}
	if err := a.Media.SweepPhotos(ctx); err != nil {
		t.Fatal(err)
	}
	if _, err := os.Stat(orphan); !os.IsNotExist(err) || len(photos()) != 6 {
		t.Fatalf("먹도감, 놀도감, 버킷리스트의 사진은 두고 DB에 없는 파일만 지워야 합니다: %v", photos())
	}

	if _, err := a.DB.Exec(ctx, `update users set deletion_requested_at = now() where id = $1`, partner.ID); err != nil {
		t.Fatal(err)
	}
	if purged, err := a.Account.PurgeUser(ctx, partner.ID, true); err != nil || !purged {
		t.Fatalf("PurgeUser = %v %v", purged, err)
	}
	if left := photos(); len(left) != 0 {
		t.Fatalf("커플이 지워지면 사진 파일도 남지 않아야 합니다: %v", left)
	}
}
