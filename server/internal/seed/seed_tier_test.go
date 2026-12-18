package seed

import (
	"context"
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
	ctx := context.Background()
	if err := a.Seed(ctx, false); err != nil {
		t.Fatal(err)
	}
	tierOf := func(key string) *string {
		var tier *string
		if err := a.DB.QueryRow(ctx, `select premium_tier from users where dev_key = $1`, key).Scan(&tier); err != nil {
			t.Fatal(err)
		}
		return tier
	}
	if tier := tierOf("male"); tier == nil || *tier != "super" {
		t.Fatalf("도윤은 슈퍼 프리미엄으로 시작해야 한다: %v", tier)
	}
	if tier := tierOf("female"); tier != nil {
		t.Fatalf("서연은 등급 없이 시작해야 한다: %v", *tier)
	}
}
