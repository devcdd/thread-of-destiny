package seed

import (
	"context"
	"image"
	"os"
	"path/filepath"
	"testing"

	"thread-of-destiny/server/internal/media"
	"thread-of-destiny/server/internal/testutil"
)

// newSeededApp은 시드를 넣은 DB에 붙은 Service를 만든다.
func newSeededApp(t *testing.T) *Service {
	t.Helper()
	c := testutil.NewDBApp(t)
	c.Cfg.PhotoDir = t.TempDir()
	// 서버가 켜질 때 만드는 녹음 폴더다. 시드가 녹음 댓글 파일을 여기에 쓴다.
	if err := os.MkdirAll(filepath.Join(c.Cfg.PhotoDir, "voices"), 0o755); err != nil {
		t.Fatal(err)
	}
	a := &Service{App: c, Media: &media.Service{App: c}}
	seedPhotoSize = image.Pt(120, 90)
	if err := a.Seed(context.Background(), false); err != nil {
		t.Fatal(err)
	}
	return a
}
