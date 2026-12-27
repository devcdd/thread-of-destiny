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

func TestSeedStartsMaleAsSuperPremium(t *testing.T) {
	c := testutil.NewDBApp(t)
	c.Cfg.PhotoDir = t.TempDir()
	// 서버가 켜질 때 만드는 녹음 폴더다. 시드가 녹음 댓글 파일을 여기에 쓴다.
	if err := os.MkdirAll(filepath.Join(c.Cfg.PhotoDir, "voices"), 0o755); err != nil {
		t.Fatal(err)
	}
	a := &Service{App: c, Media: &media.Service{App: c}}
	seedPhotoSize = image.Pt(120, 90)
	ctx := context.Background()
	if err := a.Seed(ctx, false); err != nil {
		t.Fatal(err)
	}
	levelOf := func(key string) string {
		var level string
		if err := a.DB.QueryRow(ctx, `select premium_level from users where dev_key = $1`, key).Scan(&level); err != nil {
			t.Fatal(err)
		}
		return level
	}
	if level := levelOf("male"); level != "super" {
		t.Fatalf("도윤은 슈퍼 프리미엄으로 시작해야 한다: %v", level)
	}
	if level := levelOf("female"); level != "general" {
		t.Fatalf("서연은 일반 등급으로 시작해야 한다: %v", level)
	}
}
