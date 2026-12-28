package diary

import (
	"os"
	"path/filepath"
	"testing"
	"time"

	"thread-of-destiny/server/internal/media"
)

func TestSweepVoiceFiles(t *testing.T) {
	dir := t.TempDir()
	now := time.Date(2026, 12, 2, 12, 0, 0, 0, time.UTC)
	old := now.Add(-2 * time.Hour)
	const (
		kept   = "11111111-1111-4111-8111-111111111111"
		orphan = "22222222-2222-4222-8222-222222222222"
		fresh  = "33333333-3333-4333-8333-333333333333"
	)
	files := map[string]time.Time{
		kept + ".m4a":       old,
		orphan + ".webm":    old,
		orphan + ".m4a.tmp": old,
		fresh + ".m4a":      now,
		orphan + ".jpg":     old,
		"not-a-uuid.m4a":    old,
	}
	for name, mod := range files {
		path := filepath.Join(dir, name)
		if err := os.WriteFile(path, []byte("x"), 0o644); err != nil {
			t.Fatal(err)
		}
		if err := os.Chtimes(path, mod, mod); err != nil {
			t.Fatal(err)
		}
	}
	removed, err := media.SweepDir(dir, media.VoiceFileOnDisk, now, func([]string) (map[string]bool, error) {
		return map[string]bool{kept: true}, nil
	})
	if err != nil || removed != 2 {
		t.Fatalf("removed=%d err=%v", removed, err)
	}
	for _, name := range []string{orphan + ".webm", orphan + ".m4a.tmp"} {
		if _, err := os.Stat(filepath.Join(dir, name)); !os.IsNotExist(err) {
			t.Errorf("%s는 지워져야 한다", name)
		}
	}
	for _, name := range []string{kept + ".m4a", fresh + ".m4a", orphan + ".jpg", "not-a-uuid.m4a"} {
		if _, err := os.Stat(filepath.Join(dir, name)); err != nil {
			t.Errorf("%s는 남아야 한다: %v", name, err)
		}
	}
}
