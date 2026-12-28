package chat

import (
	"context"
	"net/http"

	"github.com/jackc/pgx/v5"

	"thread-of-destiny/server/internal/core"
	"thread-of-destiny/server/internal/media"
)

type voiceDraft struct {
	data []byte
	ext  string
	ms   int
	wave []byte
}

// POST /api/chat/messages/{id}/photo?question=<질문 id>&replyTo=<메시지 id> — 본문은 사진 원본 바이트 그대로다. 한 장이 메시지 하나이고, id는 글처럼 화면이 만든다.
func (a *Service) HandleSendPhoto(w http.ResponseWriter, r *http.Request) error {
	photo, err := a.Media.ReceivePhoto(w, r, media.PhotoGrade(core.CurrentUser(r)))
	if err != nil {
		return err
	}
	return a.send(w, r, draft{id: r.PathValue("id"), kind: "photo", photo: &photo, questionID: questionOf(r), replyToID: r.URL.Query().Get("replyTo")})
}

// POST /api/chat/messages/{id}/voice?ms=12345&wave=...&question=<질문 id>&replyTo=<메시지 id> — 본문은 녹음 파일 그대로다.
func (a *Service) HandleSendVoice(w http.ResponseWriter, r *http.Request) error {
	ms, wave, err := media.ReadVoiceQuery(r)
	if err != nil {
		return err
	}
	data, ext, err := media.ReceiveVoice(w, r)
	if err != nil {
		return err
	}
	return a.send(w, r, draft{id: r.PathValue("id"), kind: "voice", voice: &voiceDraft{data, ext, ms, wave}, questionID: questionOf(r), replyToID: r.URL.Query().Get("replyTo")})
}

// questionOf는 사진이나 녹음에 붙인 질문이다. 없으면 nil이다.
func questionOf(r *http.Request) *string {
	if id := r.URL.Query().Get("question"); id != "" {
		return &id
	}
	return nil
}

// attach는 방금 남긴 메시지에 사진이나 녹음을 붙이고 파일을 쓴다. discard는 커밋이 실패했을 때 그 파일을 지운다.
func (a *Service) attach(ctx context.Context, tx pgx.Tx, id string, d draft) (m message, discard func(), err error) {
	var fileID string
	if d.photo != nil {
		m, err = scanMessage(tx.QueryRow(ctx, `update chat_messages set photo_id = gen_random_uuid(), photo_width = $2, photo_height = $3 where id = $1 returning `+messageCols+`, photo_id::text`,
			id, d.photo.Width, d.photo.Height), &fileID)
		if err != nil {
			return m, nil, err
		}
		return m, func() { a.Media.RemovePhotoFiles(fileID) }, a.Media.WritePhotoFiles(fileID, *d.photo)
	}
	m, err = scanMessage(tx.QueryRow(ctx, `update chat_messages set voice_id = gen_random_uuid(), voice_ms = $2, voice_ext = $3, voice_wave = $4 where id = $1 returning `+messageCols+`, voice_id::text`,
		id, d.voice.ms, d.voice.ext, d.voice.wave), &fileID)
	if err != nil {
		return m, nil, err
	}
	discard = func() { a.Media.RemoveVoiceFile(fileID, d.voice.ext) }
	if err := media.WriteFile(a.Media.VoicePath(fileID, d.voice.ext), d.voice.data); err != nil {
		discard()
		return m, nil, err
	}
	return m, discard, nil
}
