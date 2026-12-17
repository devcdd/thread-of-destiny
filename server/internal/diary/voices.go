package diary

import (
	"bytes"
	"encoding/base64"
	"errors"
	"fmt"
	"net/http"
	"strconv"

	"thread-of-destiny/server/internal/core"
	"thread-of-destiny/server/internal/httpx"
	"thread-of-destiny/server/internal/media"
)

const (
	// 화면이 60초에 녹음을 멈춘다. 브라우저가 멈추는 데 걸리는 시간만큼 조금 넉넉히 받는다.
	voiceMaxMs = 61_000
	// 60초 AAC나 Opus는 1MB를 넘지 않는다. 비트레이트를 높게 잡는 브라우저를 생각해 2MB까지 받는다.
	voiceMaxBytes = 2 << 20
	// 화면의 VOICE_WAVE_BARS와 맞춘다.
	VoiceWaveMaxBars = 64
)

type voice struct {
	URL        string `json:"url"`
	DurationMs int    `json:"durationMs"`
	// 화면이 녹음하면서 잰 음량 막대. 한 바이트가 막대 하나이고 base64로 나간다. 파형 없이 올린 녹음에는 없다.
	Wave []byte `json:"wave,omitempty"`
}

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

func voiceURL(id, ext string) string { return "/api/voices/" + id + "." + ext }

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

// POST /api/entries/{id}/comments/voice?ms=12345&wave=... — 본문은 녹음 파일 그대로다. ms는 화면이 잰 녹음 길이고 wave는 음량 막대다.
func (a *Service) HandleAddVoiceComment(w http.ResponseWriter, r *http.Request) error {
	ctx := r.Context()
	u := core.CurrentUser(r)
	ms, err := strconv.Atoi(r.URL.Query().Get("ms"))
	if err != nil || ms <= 0 || ms > voiceMaxMs {
		return httpx.Error(http.StatusBadRequest, "녹음 길이가 맞지 않습니다")
	}
	wave, err := parseVoiceWave(r.URL.Query().Get("wave"))
	if err != nil {
		return httpx.Error(http.StatusBadRequest, "녹음 파형이 맞지 않습니다")
	}
	// 2MB를 다 받은 뒤에 막으면 아까워서, 우리 둘의 글인지 먼저 본다.
	var exists bool
	if err := a.DB.QueryRow(ctx, `select exists (select 1 from entries e join users w on w.id = e.user_id where e.id::text = $1 and w.couple_id = $2)`,
		r.PathValue("id"), u.CoupleID).Scan(&exists); err != nil {
		return err
	}
	if !exists {
		return httpx.Error(http.StatusNotFound, "글을 찾지 못했습니다")
	}

	var buf bytes.Buffer
	_, err = buf.ReadFrom(http.MaxBytesReader(w, r.Body, voiceMaxBytes))
	if _, ok := errors.AsType[*http.MaxBytesError](err); ok {
		return httpx.Error(http.StatusRequestEntityTooLarge, fmt.Sprintf("음성 댓글은 %dMB까지 올릴 수 있습니다", voiceMaxBytes>>20))
	}
	if err != nil {
		return httpx.Error(http.StatusBadRequest, "녹음을 받지 못했습니다. 다시 보내 주세요")
	}
	ext, ok := SniffVoice(buf.Bytes())
	if !ok {
		return httpx.Error(http.StatusUnsupportedMediaType, "이 형식의 녹음은 올릴 수 없습니다")
	}

	tx, err := a.DB.Begin(ctx)
	if err != nil {
		return err
	}
	defer tx.Rollback(ctx)
	var (
		c             comment
		entryDay      core.Day
		entryAuthorID string
	)
	row := tx.QueryRow(ctx, `
		insert into comments (entry_id, user_id, body, voice_id, voice_ms, voice_ext, voice_wave)
		select e.id, $3, '', gen_random_uuid(), $4, $5, $6 from entries e join users w on w.id = e.user_id
		where e.id::text = $1 and w.couple_id = $2
		returning `+commentCols+`,
			(select e.day from entries e where e.id = comments.entry_id), (select e.user_id::text from entries e where e.id = comments.entry_id)`,
		r.PathValue("id"), u.CoupleID, u.ID, ms, ext, wave)
	c, err = scanCommentWith(row, &entryDay, &entryAuthorID)
	if err != nil {
		return httpx.NotFound(err, "글을 찾지 못했습니다")
	}
	// 파일을 다 쓴 뒤에 커밋한다. 커밋이 실패하면 파일은 지우고, 그 사이 서버가 꺼져 남은 파일은 정리 작업이 지운다.
	id := c.voiceID
	if err := media.WriteFile(a.Media.VoicePath(id, ext), buf.Bytes()); err != nil {
		a.Media.RemoveVoiceFile(id, ext)
		return err
	}
	if err := tx.Commit(ctx); err != nil {
		a.Media.RemoveVoiceFile(id, ext)
		return err
	}
	a.NotifyPartner(u, core.PushNote{Kind: core.PushComment, Title: u.Nickname + "님의 댓글", Body: "음성 댓글을 남겼어요", Path: commentPath(entryDay, commentSide(entryAuthorID, u.ID), c.ID), Thread: "diary"})
	return httpx.WriteJSON(w, http.StatusCreated, c)
}
