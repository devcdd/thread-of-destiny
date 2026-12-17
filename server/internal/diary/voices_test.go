package diary

import (
	"bytes"
	"encoding/base64"
	"os"
	"path/filepath"
	"testing"
	"time"

	"thread-of-destiny/server/internal/media"
)

func TestSniffVoice(t *testing.T) {
	cases := []struct {
		name string
		data []byte
		ext  string
	}{
		{"Safari MP4", append([]byte{0, 0, 0, 0x1c}, []byte("ftypM4A isom")...), "m4a"},
		{"크롬 WebM", []byte{0x1a, 0x45, 0xdf, 0xa3, 0x9f, 0x42}, "webm"},
		{"JPEG", []byte{0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0, 0, 0, 0, 0}, ""},
		{"너무 짧음", []byte("ftyp"), ""},
	}
	for _, c := range cases {
		ext, ok := SniffVoice(c.data)
		if ext != c.ext || ok != (c.ext != "") {
			t.Errorf("%s: got %q %v", c.name, ext, ok)
		}
	}
}

func TestParseVoiceWave(t *testing.T) {
	full := base64.StdEncoding.EncodeToString(bytes.Repeat([]byte{200}, VoiceWaveMaxBars))
	cases := []struct {
		name    string
		encoded string
		bars    int
		ok      bool
	}{
		{"파형 없이 올린 녹음", "", 0, true},
		{"막대 넷", "AAGA/w==", 4, true},
		{"가장 긴 파형", full, VoiceWaveMaxBars, true},
		{"너무 긴 파형", base64.StdEncoding.EncodeToString(bytes.Repeat([]byte{200}, VoiceWaveMaxBars+1)), 0, false},
		{"base64가 아님", "%%%", 0, false},
	}
	for _, c := range cases {
		wave, err := parseVoiceWave(c.encoded)
		if (err == nil) != c.ok || len(wave) != c.bars {
			t.Errorf("%s: got %d bars, err %v", c.name, len(wave), err)
		}
	}
	if wave, _ := parseVoiceWave("AAGA/w=="); !bytes.Equal(wave, []byte{0, 1, 128, 255}) {
		t.Errorf("푼 값이 다르다: %v", wave)
	}
}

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
