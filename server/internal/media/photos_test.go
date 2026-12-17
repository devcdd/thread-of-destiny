package media

import (
	"os"
	"path/filepath"
	"sort"
	"testing"
	"time"

	"thread-of-destiny/server/internal/core"
)

func TestSweepPhotoDir(t *testing.T) {
	dir := t.TempDir()
	now := time.Date(2026, 12, 1, 12, 0, 0, 0, core.KST)
	old, fresh := now.Add(-2*time.Hour), now.Add(-10*time.Minute)
	const kept, orphan, uploading = "11111111-1111-1111-1111-111111111111", "22222222-2222-2222-2222-222222222222", "33333333-3333-3333-3333-333333333333"
	files := map[string]time.Time{
		kept + ".jpg":             old,
		kept + "_thumb.jpg":       old,
		orphan + ".jpg":           old,
		orphan + "_thumb.jpg":     old,
		orphan + ".jpg.tmp":       old,
		uploading + ".jpg":        fresh,
		"notes.txt":               old,
		"not-a-uuid_thumb.jpg":    old,
		orphan + ".jpg.something": old,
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
	var asked []string
	removed, err := SweepDir(dir, photoFileOnDisk, now, func(ids []string) (map[string]bool, error) {
		asked = ids
		return map[string]bool{kept: true}, nil
	})
	if err != nil || removed != 3 {
		t.Fatalf("removed=%d err=%v", removed, err)
	}
	sort.Strings(asked)
	if len(asked) != 2 || asked[0] != kept || asked[1] != orphan {
		t.Fatalf("한 시간이 지난 사진 이름 파일의 id만 물어야 한다: %v", asked)
	}
	left, _ := os.ReadDir(dir)
	var names []string
	for _, e := range left {
		names = append(names, e.Name())
	}
	sort.Strings(names)
	want := []string{kept + ".jpg", kept + "_thumb.jpg", orphan + ".jpg.something", "not-a-uuid_thumb.jpg", "notes.txt", uploading + ".jpg"}
	sort.Strings(want)
	if len(names) != len(want) {
		t.Fatalf("남은 파일 %v, want %v", names, want)
	}
	for i := range want {
		if names[i] != want[i] {
			t.Fatalf("남은 파일 %v, want %v", names, want)
		}
	}
}
