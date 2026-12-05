package main

import (
	"bytes"
	"context"
	"encoding/base64"
	"errors"
	"fmt"
	"net/http"
	"os"
	"path/filepath"
	"regexp"
	"strconv"

	"github.com/jackc/pgx/v5"
)

const (
	// 화면이 60초에 녹음을 멈춘다. 브라우저가 멈추는 데 걸리는 시간만큼 조금 넉넉히 받는다.
	voiceMaxMs = 61_000
	// 60초 AAC나 Opus는 1MB를 넘지 않는다. 비트레이트를 높게 잡는 브라우저를 생각해 2MB까지 받는다.
	voiceMaxBytes = 2 << 20
	// 화면의 VOICE_WAVE_BARS와 맞춘다.
	voiceWaveMaxBars = 64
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
	if len(wave) == 0 || len(wave) > voiceWaveMaxBars {
		return nil, fmt.Errorf("wave has %d bars", len(wave))
	}
	return wave, nil
}

func voiceURL(id, ext string) string { return "/api/voices/" + id + "." + ext }

// sniffVoice는 브라우저가 붙인 Content-Type을 믿지 않고 파일 앞부분으로 형식을 고른다.
// Safari와 iOS 앱은 MP4(AAC), 크롬과 파이어폭스는 WebM(Opus)으로 녹음한다.
func sniffVoice(data []byte) (ext string, ok bool) {
	switch {
	case len(data) >= 12 && bytes.Equal(data[4:8], []byte("ftyp")):
		return "m4a", true
	case len(data) >= 4 && bytes.Equal(data[:4], []byte{0x1a, 0x45, 0xdf, 0xa3}):
		return "webm", true
	}
	return "", false
}

func (a *app) voiceDir() string { return filepath.Join(a.cfg.PhotoDir, "voices") }

func (a *app) voicePath(id, ext string) string { return filepath.Join(a.voiceDir(), id+"."+ext) }

func (a *app) removeVoiceFile(id, ext string) {
	path := a.voicePath(id, ext)
	_ = os.Remove(path)
	_ = os.Remove(path + ".tmp")
}

type voiceFile struct{ id, ext string }

func collectVoiceFiles(rows pgx.Rows, err error) ([]voiceFile, error) {
	if err != nil {
		return nil, err
	}
	return pgx.CollectRows(rows, func(row pgx.CollectableRow) (voiceFile, error) {
		var f voiceFile
		return f, row.Scan(&f.id, &f.ext)
	})
}

func (a *app) removeVoiceFiles(files []voiceFile) {
	for _, f := range files {
		a.removeVoiceFile(f.id, f.ext)
	}
}

// POST /api/entries/{id}/comments/voice?ms=12345&wave=... — 본문은 녹음 파일 그대로다. ms는 화면이 잰 녹음 길이고 wave는 음량 막대다.
func (a *app) handleAddVoiceComment(w http.ResponseWriter, r *http.Request) {
	ctx := r.Context()
	u := currentUser(r)
	ms, err := strconv.Atoi(r.URL.Query().Get("ms"))
	if err != nil || ms <= 0 || ms > voiceMaxMs {
		writeError(w, http.StatusBadRequest, "녹음 길이가 맞지 않습니다")
		return
	}
	wave, err := parseVoiceWave(r.URL.Query().Get("wave"))
	if err != nil {
		writeError(w, http.StatusBadRequest, "녹음 파형이 맞지 않습니다")
		return
	}
	// 2MB를 다 받은 뒤에 막으면 아까워서, 우리 둘의 글인지 먼저 본다.
	var exists bool
	if err := a.db.QueryRow(ctx, `select exists (select 1 from entries e join users w on w.id = e.user_id where e.id::text = $1 and w.couple_id = $2)`,
		r.PathValue("id"), u.CoupleID).Scan(&exists); err != nil {
		a.internalError(w, r, err)
		return
	}
	if !exists {
		writeError(w, http.StatusNotFound, "글을 찾지 못했습니다")
		return
	}

	var buf bytes.Buffer
	_, err = buf.ReadFrom(http.MaxBytesReader(w, r.Body, voiceMaxBytes))
	var tooBig *http.MaxBytesError
	if errors.As(err, &tooBig) {
		writeError(w, http.StatusRequestEntityTooLarge, fmt.Sprintf("음성 댓글은 %dMB까지 올릴 수 있습니다", voiceMaxBytes>>20))
		return
	}
	if err != nil {
		writeError(w, http.StatusBadRequest, "녹음을 받지 못했습니다. 다시 보내 주세요")
		return
	}
	ext, ok := sniffVoice(buf.Bytes())
	if !ok {
		writeError(w, http.StatusUnsupportedMediaType, "이 형식의 녹음은 올릴 수 없습니다")
		return
	}

	tx, err := a.db.Begin(ctx)
	if err != nil {
		a.internalError(w, r, err)
		return
	}
	defer tx.Rollback(ctx)
	var (
		c             comment
		entryDay      day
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
	if errors.Is(err, pgx.ErrNoRows) {
		writeError(w, http.StatusNotFound, "글을 찾지 못했습니다")
		return
	}
	if err != nil {
		a.internalError(w, r, err)
		return
	}
	// 파일을 다 쓴 뒤에 커밋한다. 커밋이 실패하면 파일은 지우고, 그 사이 서버가 꺼져 남은 파일은 정리 작업이 지운다.
	id := c.voiceID
	path := a.voicePath(id, ext)
	if err := os.WriteFile(path+".tmp", buf.Bytes(), 0o644); err != nil {
		a.removeVoiceFile(id, ext)
		a.internalError(w, r, err)
		return
	}
	if err := os.Rename(path+".tmp", path); err != nil {
		a.removeVoiceFile(id, ext)
		a.internalError(w, r, err)
		return
	}
	if err := tx.Commit(ctx); err != nil {
		a.removeVoiceFile(id, ext)
		a.internalError(w, r, err)
		return
	}
	a.notifyPartner(u, pushNote{Kind: pushComment, Title: u.Nickname + "님의 댓글", Body: "음성 댓글을 남겼어요", Path: commentPath(entryDay, commentSide(entryAuthorID, u.ID), c.ID), Thread: "diary"})
	writeJSON(w, http.StatusCreated, c)
}

var voiceFileName = regexp.MustCompile(`^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(m4a|webm)$`)

// 서버가 만드는 녹음 파일 이름. 쓰다 만 .tmp까지 포함한다. 첫 묶음이 녹음 id다.
var voiceFileOnDisk = regexp.MustCompile(`^([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\.(?:m4a|webm)(?:\.tmp)?$`)

// GET /api/voices/{file} — <audio>로 부르는 주소라 토큰 없이 연다. 사진처럼 주소의 uuid가 열쇠다.
// ServeFile이 Range 요청을 받아 줘야 Safari가 길이를 읽고 재생한다.
func (a *app) handleGetVoice(w http.ResponseWriter, r *http.Request) {
	name := r.PathValue("file")
	m := voiceFileName.FindStringSubmatch(name)
	if m == nil {
		http.NotFound(w, r)
		return
	}
	contentType := "audio/mp4"
	if m[1] == "webm" {
		contentType = "audio/webm"
	}
	w.Header().Set("Content-Type", contentType)
	w.Header().Set("Cache-Control", "private, max-age=31536000, immutable")
	w.Header().Set("X-Content-Type-Options", "nosniff")
	http.ServeFile(w, r, filepath.Join(a.voiceDir(), name))
}

func (a *app) sweepVoices(ctx context.Context) (int, error) {
	return sweepDir(a.voiceDir(), voiceFileOnDisk, a.now(), func(ids []string) (map[string]bool, error) {
		rows, err := a.db.Query(ctx, `select voice_id::text from comments where voice_id = any($1::uuid[])`, ids)
		if err != nil {
			return nil, err
		}
		found, err := pgx.CollectRows(rows, pgx.RowTo[string])
		known := make(map[string]bool, len(found))
		for _, id := range found {
			known[id] = true
		}
		return known, err
	})
}
