package core

import (
	"context"
	"net/http"
	"strings"

	"thread-of-destiny/server/internal/httpx"
)

// ChatKeyPrefix가 붙은 토큰은 로그인 토큰이 아니라 채팅 API key다. 새어 나갔을 때 무엇인지 알아보기도 쉽다.
const ChatKeyPrefix = "todchat_"

// RequireChat은 RequireCouple처럼 로그인한 사용자를 들이고, 채팅 API key로 온 요청도 들인다. 앱 밖에서 써도 되는 채팅 주소에만 쓴다.
func (a *App) RequireChat(next httpx.Handler) httpx.Handler {
	login := a.RequireCouple(next)
	return func(w http.ResponseWriter, r *http.Request) error {
		key, err := BearerToken(r.Header.Get("Authorization"))
		if err != nil || !strings.HasPrefix(key, ChatKeyPrefix) {
			return login(w, r)
		}
		var userID string
		if err := a.DB.QueryRow(r.Context(), `select user_id::text from chat_api_keys where key_hash = $1`, HashToken(key)).Scan(&userID); err != nil {
			return httpx.NoRows(err, http.StatusUnauthorized, "API key가 올바르지 않아요")
		}
		u, err := a.GetUser(r.Context(), userID)
		if err != nil {
			return err
		}
		// 발급한 뒤에 어드민에서 빠지거나 탈퇴를 신청했으면 key가 남아 있어도 막는다.
		if !a.IsAdmin(u) || u.LeavingOn != nil {
			return httpx.Error(http.StatusForbidden, "지금은 쓸 수 없는 API key예요")
		}
		if u.CoupleID == nil {
			return ErrNoPartner
		}
		return next(w, r.WithContext(context.WithValue(r.Context(), CtxKey{}, u)))
	}
}
