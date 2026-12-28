package media

import (
	"bytes"
	"encoding/base64"
	"testing"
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
