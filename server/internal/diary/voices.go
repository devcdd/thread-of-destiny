package diary

import (
	"net/http"

	"thread-of-destiny/server/internal/core"
	"thread-of-destiny/server/internal/httpx"
	"thread-of-destiny/server/internal/media"
)

// POST /api/entries/{id}/comments/voice?ms=12345&wave=... — 본문은 녹음 파일 그대로다. ms는 화면이 잰 녹음 길이고 wave는 음량 막대다.
func (a *Service) HandleAddVoiceComment(w http.ResponseWriter, r *http.Request) error {
	ctx := r.Context()
	u := core.CurrentUser(r)
	ms, wave, err := media.ReadVoiceQuery(r)
	if err != nil {
		return err
	}
	// 2MB를 다 받은 뒤에 막으면 아까워서, 우리 둘의 글인지 먼저 본다.
	var exists bool
	if err := a.DB.QueryRow(ctx, `select exists (select 1 from entries e join users w on w.id = e.user_id where e.id::text = $1 and w.couple_id = $2)`,
		r.PathValue("id"), u.CoupleID).Scan(&exists); err != nil {
		return err
	}
	if !exists {
		return httpx.Error(http.StatusNotFound, "글을 찾지 못했어요")
	}

	data, ext, err := media.ReceiveVoice(w, r)
	if err != nil {
		return err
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
		return httpx.NotFound(err, "글을 찾지 못했어요")
	}
	// 파일을 다 쓴 뒤에 커밋한다. 커밋이 실패하면 파일은 지우고, 그 사이 서버가 꺼져 남은 파일은 정리 작업이 지운다.
	id := c.voiceID
	if err := media.WriteFile(a.Media.VoicePath(id, ext), data); err != nil {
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
