package media

import (
	"context"
	"log"
	"net/http"
	"os"
	"path/filepath"
	"regexp"

	"github.com/jackc/pgx/v5"
)

func (a *Service) VoiceDir() string { return filepath.Join(a.Cfg.PhotoDir, "voices") }

func (a *Service) VoicePath(id, ext string) string { return filepath.Join(a.VoiceDir(), id+"."+ext) }

func (a *Service) RemoveVoiceFile(id, ext string) {
	path := a.VoicePath(id, ext)
	_ = os.Remove(path)
	_ = os.Remove(path + ".tmp")
}

type VoiceFile struct{ id, ext string }

func CollectVoiceFiles(rows pgx.Rows, err error) ([]VoiceFile, error) {
	if err != nil {
		return nil, err
	}
	return pgx.CollectRows(rows, func(row pgx.CollectableRow) (VoiceFile, error) {
		var f VoiceFile
		return f, row.Scan(&f.id, &f.ext)
	})
}

func (a *Service) RemoveVoiceFiles(files []VoiceFile) {
	for _, f := range files {
		a.RemoveVoiceFile(f.id, f.ext)
	}
}

var voiceFileName = regexp.MustCompile(`^` + uuidPattern + `\.(m4a|webm)$`)

// 서버가 만드는 녹음 파일 이름. 쓰다 만 .tmp까지 포함한다. 첫 묶음이 녹음 id다.
var VoiceFileOnDisk = regexp.MustCompile(`^(` + uuidPattern + `)\.(?:m4a|webm)(?:\.tmp)?$`)

// GET /api/voices/{file} — <audio>로 부르는 주소라 토큰 없이 연다. 사진처럼 주소의 uuid가 열쇠다.
// ServeFile이 Range 요청을 받아 줘야 Safari가 길이를 읽고 재생한다.
func (a *Service) HandleGetVoice(w http.ResponseWriter, r *http.Request) error {
	name := r.PathValue("file")
	m := voiceFileName.FindStringSubmatch(name)
	if m == nil {
		http.NotFound(w, r)
		return nil
	}
	contentType := "audio/mp4"
	if m[1] == "webm" {
		contentType = "audio/webm"
	}
	w.Header().Set("Content-Type", contentType)
	w.Header().Set("Cache-Control", ImmutableCache)
	w.Header().Set("X-Content-Type-Options", "nosniff")
	http.ServeFile(w, r, filepath.Join(a.VoiceDir(), name))
	return nil
}

// SweepVoices는 DB에 없는 녹음 파일을 지운다.
func (a *Service) SweepVoices(ctx context.Context) error {
	removed, err := SweepDir(a.VoiceDir(), VoiceFileOnDisk, a.Now(), a.idsIn(ctx, `select voice_id::text from comments where voice_id = any($1::uuid[])
		union all select voice_id::text from food_comments where voice_id = any($1::uuid[])
		union all select voice_id::text from chat_messages where voice_id = any($1::uuid[])`))
	if removed > 0 {
		log.Printf("voice sweep: DB에 없는 녹음 파일 %d개를 지웠습니다", removed)
	}
	return err
}
