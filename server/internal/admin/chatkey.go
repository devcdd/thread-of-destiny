package admin

import (
	"errors"
	"net/http"
	"time"

	"github.com/jackc/pgx/v5"

	"thread-of-destiny/server/internal/core"
	"thread-of-destiny/server/internal/httpx"
)

type chatKeyInfo struct {
	// 발급하지 않았으면 null이다.
	CreatedAt *time.Time `json:"createdAt"`
}

// GET /api/admin/chat-key — 내 채팅 API key를 언제 발급했는지. key 자체는 발급할 때 한 번만 보여 준다.
func (a *Service) HandleAdminGetChatKey(w http.ResponseWriter, r *http.Request) error {
	var info chatKeyInfo
	err := a.DB.QueryRow(r.Context(), `select created_at from chat_api_keys where user_id = $1`, core.CurrentUser(r).ID).Scan(&info.CreatedAt)
	if err != nil && !errors.Is(err, pgx.ErrNoRows) {
		return err
	}
	return httpx.WriteJSON(w, http.StatusOK, info)
}

// POST /api/admin/chat-key — 내 채팅만 쓸 수 있는 API key를 발급한다. 앞서 발급한 key는 바로 못 쓰게 된다.
func (a *Service) HandleAdminIssueChatKey(w http.ResponseWriter, r *http.Request) error {
	key := core.ChatKeyPrefix + core.RandomToken(32)
	if _, err := a.DB.Exec(r.Context(), `insert into chat_api_keys (user_id, key_hash) values ($1, $2)
		on conflict (user_id) do update set key_hash = excluded.key_hash, created_at = now()`, core.CurrentUser(r).ID, core.HashToken(key)); err != nil {
		return err
	}
	return httpx.WriteJSON(w, http.StatusCreated, map[string]string{"key": key})
}

// DELETE /api/admin/chat-key — 내 채팅 API key를 없앤다. 발급하지 않았어도 성공으로 본다.
func (a *Service) HandleAdminRevokeChatKey(w http.ResponseWriter, r *http.Request) error {
	if _, err := a.DB.Exec(r.Context(), `delete from chat_api_keys where user_id = $1`, core.CurrentUser(r).ID); err != nil {
		return err
	}
	return httpx.NoContent(w)
}
