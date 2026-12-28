package seed

import (
	"bytes"
	"testing"

	"thread-of-destiny/server/internal/diary"
	"thread-of-destiny/server/internal/media"
)

func TestSeedMediaPointsAtSeedEntries(t *testing.T) {
	has := func(author string, daysAgo int) bool {
		for _, e := range seedEntries {
			if e.author == author && e.daysAgo == daysAgo {
				return true
			}
		}
		return false
	}
	perEntry := map[[2]any]int{}
	for _, p := range seedPhotos {
		if !has(p.author, p.daysAgo) {
			t.Errorf("사진이 붙을 글이 없습니다: %s %d일 전", p.author, p.daysAgo)
		}
		perEntry[[2]any{p.author, p.daysAgo}]++
	}
	for key, n := range perEntry {
		if n > diary.PhotosPerEntry {
			t.Errorf("%v 글에 사진이 %d장입니다", key, n)
		}
	}
	for _, v := range seedVoices {
		if !has(v.entryAuthor, v.daysAgo) {
			t.Errorf("음성 댓글이 붙을 글이 없습니다: %s %d일 전", v.entryAuthor, v.daysAgo)
		}
	}
	if ext, ok := media.SniffVoice(seedVoice); !ok || ext != "m4a" {
		t.Errorf("seed_voice.m4a 형식 = %q", ext)
	}
	for i := range seedVoices {
		if wave := seedVoiceWave(i); len(wave) == 0 || len(wave) > media.VoiceWaveMaxBars || bytes.Contains(wave, []byte{0}) {
			t.Errorf("파형 %d이 잘못됐습니다: %v", i, wave)
		}
	}
}
