package chat

import (
	"context"
	"errors"
	"net/http"
	"strings"

	"github.com/jackc/pgx/v5"

	"thread-of-destiny/server/internal/core"
	"thread-of-destiny/server/internal/httpx"
)

func latestNotice(ctx context.Context, db core.Queryer, coupleID string) (*message, error) {
	m, err := scanMessage(db.QueryRow(ctx, `select `+messageCols+` from chat_messages where couple_id = $1 and kind = 'notice' order by seq desc limit 1`, coupleID))
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, nil
	}
	return &m, err
}

// GET /api/chat/notices — 공지사항을 올리고 수정하고 내린 기록을 최근 것부터 모두 준다.
func (a *Service) HandleListNotices(w http.ResponseWriter, r *http.Request) error {
	notices, err := listMessages(r.Context(), a.DB, `couple_id = $1 and kind = 'notice' order by seq desc`, core.CurrentUser(r).CoupleID)
	if err != nil {
		return err
	}
	return httpx.WriteJSON(w, http.StatusOK, notices)
}

// POST /api/chat/notices — 공지사항을 올리거나 수정한다. body가 비어 있으면 내린다. 두 사람 모두 할 수 있고, 앞의 것을 고치지 않고 새 줄로 쌓는다.
// baseId는 화면이 보고 있던 마지막 공지다. 그 사이 상대가 바꿨으면 덮어쓰지 않고 409로 알린다.
func (a *Service) HandlePostNotice(w http.ResponseWriter, r *http.Request) error {
	var body struct {
		ID     string `json:"id"`
		Body   string `json:"body"`
		BaseID string `json:"baseId"`
	}
	if err := httpx.ReadJSON(r, &body, 16<<10); err != nil {
		return err
	}
	text := ""
	if strings.TrimSpace(body.Body) != "" {
		var err error
		if text, err = core.CleanBody(body.Body, messageMaxRunes); err != nil {
			return httpx.BadRequest(err)
		}
	}
	coupleID := *core.CurrentUser(r).CoupleID
	return a.send(w, r, draft{id: body.ID, kind: "notice", body: text, check: func(ctx context.Context, tx pgx.Tx) error {
		latest, err := latestNotice(ctx, tx, coupleID)
		if err != nil {
			return err
		}
		if latest == nil {
			latest = &message{}
		}
		if latest.ID != body.BaseID {
			return httpx.Error(http.StatusConflict, "그 사이 공지사항이 바뀌었어요. 바뀐 내용을 보고 다시 해 주세요")
		}
		if latest.Body == text {
			return httpx.Error(http.StatusBadRequest, "공지사항이 그대로예요")
		}
		return nil
	}})
}
