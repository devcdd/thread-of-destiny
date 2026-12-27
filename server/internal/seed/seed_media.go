package seed

import (
	"bytes"
	"context"
	_ "embed"
	"image"
	"image/color"
	"image/jpeg"
	"os"
	"time"

	"github.com/jackc/pgx/v5"

	"thread-of-destiny/server/internal/core"
	"thread-of-destiny/server/internal/imaging"
)

// 1.9초짜리 도미솔 소리. 개발용 음성 댓글이 모두 이 파일을 쓴다.
//
//go:embed seed_voice.m4a
var seedVoice []byte

const seedVoiceMs = 1900

// 사진 모아보기에 보일 사진. 글은 seedEntries에서 며칠 전에 누가 쓴 것인지로 찾는다.
var seedPhotos = []struct {
	daysAgo  int
	author   string
	from, to color.RGBA
}{
	{1, "female", color.RGBA{247, 178, 196, 255}, color.RGBA{232, 105, 90, 255}},
	{1, "female", color.RGBA{255, 226, 170, 255}, color.RGBA{245, 165, 90, 255}},
	{3, "male", color.RGBA{143, 180, 227, 255}, color.RGBA{63, 96, 160, 255}},
	{5, "female", color.RGBA{190, 226, 180, 255}, color.RGBA{90, 160, 110, 255}},
	{8, "female", color.RGBA{235, 210, 180, 255}, color.RGBA{160, 110, 80, 255}},
	{9, "male", color.RGBA{200, 190, 240, 255}, color.RGBA{110, 90, 180, 255}},
}

// 음성 댓글 모아보기에 보일 녹음. 글 주인의 상대가 남긴 것으로 두되 author로 바꿀 수 있다.
var seedVoices = []struct {
	daysAgo     int
	entryAuthor string
	author      string
}{
	{1, "female", "male"},
	{1, "female", "female"},
	{3, "male", "female"},
	{5, "female", "male"},
	{9, "male", "female"},
}

// seedMedia는 개발용 더미 커플에만 사진과 음성 댓글을 넣는다. 시연 계정은 운영에서도 만들어져서 파일을 쓰지 않는다.
func (a *Service) seedMedia(ctx context.Context, tx pgx.Tx, ids map[string]string) error {
	today := core.DayOf(a.Now())
	entryOf := func(author string, daysAgo int) (string, error) {
		var id string
		err := tx.QueryRow(ctx, `select id::text from entries where user_id = $1 and day = $2`, ids[author], today.AddDate(0, 0, -daysAgo)).Scan(&id)
		return id, err
	}
	for i, p := range seedPhotos {
		entryID, err := entryOf(p.author, p.daysAgo)
		if err != nil {
			return err
		}
		data, err := seedPhotoJPEG(p.from, p.to, i%2 == 0)
		if err != nil {
			return err
		}
		processed, err := imaging.ProcessPhoto(data, imaging.GradeFull)
		if err != nil {
			return err
		}
		var id string
		if err := tx.QueryRow(ctx, `insert into entry_photos (entry_id, width, height, bytes, created_at) values ($1, $2, $3, $4, now() - $5 * interval '1 minute') returning id::text`,
			entryID, processed.Width, processed.Height, processed.Size(), i).Scan(&id); err != nil {
			return err
		}
		if err := a.Media.WritePhotoFiles(id, processed); err != nil {
			return err
		}
	}
	for i, v := range seedVoices {
		entryID, err := entryOf(v.entryAuthor, v.daysAgo)
		if err != nil {
			return err
		}
		at := time.Date(today.Year(), today.Month(), today.Day(), 23, 0, 0, 0, core.KST).AddDate(0, 0, -v.daysAgo).Add(time.Duration(i) * time.Minute)
		if at.After(a.Now()) {
			at = a.Now().Add(-time.Duration(len(seedVoices)-i) * time.Minute)
		}
		var voiceID string
		if err := tx.QueryRow(ctx, `insert into comments (entry_id, user_id, body, created_at, voice_id, voice_ms, voice_ext, voice_wave)
			values ($1, $2, '', $3, gen_random_uuid(), $4, 'm4a', $5) returning voice_id::text`,
			entryID, ids[v.author], at, seedVoiceMs, seedVoiceWave(i)).Scan(&voiceID); err != nil {
			return err
		}
		if err := os.WriteFile(a.Media.VoicePath(voiceID, "m4a"), seedVoice, 0o644); err != nil {
			return err
		}
	}
	return nil
}

// 더미 사진의 가로세로. 테스트는 사진 크기를 보지 않아서 줄여 쓴다.
var seedPhotoSize = image.Pt(1200, 900)

// seedPhotoJPEG는 두 색을 잇는 그러데이션 사진을 만든다. 가로와 세로 사진이 섞이게 tall로 고른다.
func seedPhotoJPEG(from, to color.RGBA, tall bool) ([]byte, error) {
	w, h := seedPhotoSize.X, seedPhotoSize.Y
	if tall {
		w, h = h, w
	}
	img := image.NewRGBA(image.Rect(0, 0, w, h))
	mix := func(a, b uint8, t float64) uint8 { return uint8(float64(a) + (float64(b)-float64(a))*t) }
	for y := range h {
		for x := range w {
			t := (float64(x)/float64(w) + float64(y)/float64(h)) / 2
			img.SetRGBA(x, y, color.RGBA{mix(from.R, to.R, t), mix(from.G, to.G, t), mix(from.B, to.B, t), 255})
		}
	}
	var buf bytes.Buffer
	err := jpeg.Encode(&buf, img, &jpeg.Options{Quality: 85})
	return buf.Bytes(), err
}

// seedVoiceWave는 도미솔 세 음이 보이는 파형을 녹음마다 조금씩 다르게 만든다.
func seedVoiceWave(seed int) []byte {
	wave := make([]byte, 32)
	for i := range wave {
		level := 90 + (i%11)*12 + (seed*37+i*53)%40
		if i%11 == 0 {
			level = 40
		}
		wave[i] = byte(min(level, 255))
	}
	return wave
}
