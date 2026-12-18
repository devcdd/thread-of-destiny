package core

import (
	"log"
	"net/http"
	"slices"

	"thread-of-destiny/server/internal/httpx"
)

// 어드민은 계정 현황과 이용권만 다룬다. 글, 사진, 댓글, 일정 같은 기록 내용은 건수만 세고 읽지 않는다.

// DevAdminKey는 개발 서버에서 ADMIN_USER_IDS 없이도 어드민인 더미 사용자다. 여자 더미 사용자로는 권한 없는 화면을 본다.
const DevAdminKey = "male"

func (a *App) IsAdmin(u User) bool {
	if a.Cfg.DevLogin && u.DevKey != nil && *u.DevKey == DevAdminKey {
		return true
	}
	return slices.Contains(a.Cfg.AdminUserIDs, u.ID)
}

// RequireAdmin은 관리자가 아니면 주소가 없는 것처럼 404로 답한다.
func (a *App) RequireAdmin(next httpx.Handler) httpx.Handler {
	return a.RequireAuth(func(w http.ResponseWriter, r *http.Request) error {
		if !a.IsAdmin(CurrentUser(r)) {
			return httpx.Error(http.StatusNotFound, "찾지 못했습니다")
		}
		return next(w, r)
	})
}

// LogAdminAction은 어드민이 한 일을 남긴다. 남기지 못해도 이미 한 일은 되돌리지 않는다.
func (a *App) LogAdminAction(r *http.Request, action, targetID, detail string) {
	if _, err := a.DB.Exec(r.Context(), `insert into admin_actions (admin_id, action, target_id, detail) values ($1, $2, $3, $4)`,
		CurrentUser(r).ID, action, targetID, detail); err != nil {
		log.Printf("admin action %s: %v", action, err)
	}
}
