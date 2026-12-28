package media

import (
	"bytes"
	"encoding/base64"
	"errors"
	"fmt"
	"net/http"
	"strconv"

	"thread-of-destiny/server/internal/httpx"
)

const (
	// 화면이 60초에 녹음을 멈춘다. 브라우저가 멈추는 데 걸리는 시간만큼 조금 넉넉히 받는다.
	voiceMaxMs = 61_000
	// 60초 AAC나 Opus는 1MB를 넘지 않는다. 비트레이트를 높게 잡는 브라우저를 생각해 2MB까지 받는다.
	voiceMaxBytes = 2 << 20
	// 화면의 VOICE_WAVE_BARS와 맞춘다.
	VoiceWaveMaxBars = 64
)

// Voice는 화면에 주는 녹음 하나다.
type Voice struct {
	URL        string `json:"url"`
	DurationMs int    `json:"durationMs"`
	// 화면이 녹음하면서 잰 음량 막대. 한 바이트가 막대 하나이고 base64로 나간다. 파형 없이 올린 녹음에는 없다.
	Wave []byte `json:"wave,omitempty"`
}

func VoiceURL(id, ext string) string { return "/api/voices/" + id + "." + ext }

// parseVoiceWave는 ?wave=의 base64를 푼다. 비어 있으면 음량을 못 잰 기기라서 파형 없이 받는다.
func parseVoiceWave(encoded string) ([]byte, error) {
	if encoded == "" {
		return nil, nil
	}
	wave, err := base64.StdEncoding.DecodeString(encoded)
	if err != nil {
		return nil, err
	}
	if len(wave) == 0 || len(wave) > VoiceWaveMaxBars {
		return nil, fmt.Errorf("wave has %d bars", len(wave))
	}
	return wave, nil
}

// SniffVoice는 브라우저가 붙인 Content-Type을 믿지 않고 파일 앞부분으로 형식을 고른다.
// Safari와 iOS 앱은 MP4(AAC), 크롬과 파이어폭스는 WebM(Opus)으로 녹음한다.
func SniffVoice(data []byte) (ext string, ok bool) {
	switch {
	case len(data) >= 12 && bytes.Equal(data[4:8], []byte("ftyp")):
		return "m4a", true
	case len(data) >= 4 && bytes.Equal(data[:4], []byte{0x1a, 0x45, 0xdf, 0xa3}):
		return "webm", true
	}
	return "", false
}

// ReadVoiceQuery는 주소의 ?ms=와 ?wave=를 읽는다. ms는 화면이 잰 녹음 길이고 wave는 음량 막대다.
func ReadVoiceQuery(r *http.Request) (ms int, wave []byte, err error) {
	ms, err = strconv.Atoi(r.URL.Query().Get("ms"))
	if err != nil || ms <= 0 || ms > voiceMaxMs {
		return 0, nil, httpx.Error(http.StatusBadRequest, "녹음 길이가 맞지 않아요")
	}
	if wave, err = parseVoiceWave(r.URL.Query().Get("wave")); err != nil {
		return 0, nil, httpx.Error(http.StatusBadRequest, "녹음 파형이 맞지 않아요")
	}
	return ms, wave, nil
}

// ReceiveVoice는 본문으로 온 녹음 파일을 읽고 형식을 고른다.
func ReceiveVoice(w http.ResponseWriter, r *http.Request) (data []byte, ext string, err error) {
	var buf bytes.Buffer
	_, err = buf.ReadFrom(http.MaxBytesReader(w, r.Body, voiceMaxBytes))
	if _, ok := errors.AsType[*http.MaxBytesError](err); ok {
		return nil, "", httpx.Error(http.StatusRequestEntityTooLarge, fmt.Sprintf("녹음은 %dMB까지 올릴 수 있어요", voiceMaxBytes>>20))
	}
	if err != nil {
		return nil, "", httpx.Error(http.StatusBadRequest, "녹음을 받지 못했어요. 다시 보내 주세요")
	}
	ext, ok := SniffVoice(buf.Bytes())
	if !ok {
		return nil, "", httpx.Error(http.StatusUnsupportedMediaType, "이 형식의 녹음은 올릴 수 없어요")
	}
	return buf.Bytes(), ext, nil
}
