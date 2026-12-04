package main

import (
	"context"
	"errors"
	"fmt"
	"net/http"

	"github.com/jackc/pgx/v5"
)

// 화면이 연타를 모아 한 번에 보낸다. 한 번에 이보다 많이 오면 잘못 보낸 것으로 본다.
const likesPerRequestMax = 200

func likeMessage(name string, count int) string {
	return fmt.Sprintf("%s님이 하트를 %d개 보냈어요", name, count)
}

type likeTotals struct {
	Likes   int `json:"likes"`
	MyLikes int `json:"myLikes"`
}

func (a *app) loadLikes(ctx context.Context, e *entry, viewerID string) error {
	return a.db.QueryRow(ctx, `select coalesce(sum(count), 0)::int, coalesce(sum(count) filter (where user_id = $2), 0)::int
		from entry_likes where entry_id = $1`, e.ID, viewerID).Scan(&e.Likes, &e.MyLikes)
}

// POST /api/entries/{id}/likes — 상대 글에 좋아요를 count개 더한다.
func (a *app) handleAddLikes(w http.ResponseWriter, r *http.Request) {
	var body struct {
		Count int `json:"count"`
	}
	if err := readJSON(r, &body, 1<<10); err != nil || body.Count < 1 || body.Count > likesPerRequestMax {
		writeError(w, http.StatusBadRequest, "좋아요 수가 올바르지 않습니다")
		return
	}
	ctx := r.Context()
	u := currentUser(r)
	var (
		authorID string
		entryDay day
	)
	err := a.db.QueryRow(ctx, `select e.user_id::text, e.day from entries e join users w on w.id = e.user_id
		where e.id::text = $1 and w.couple_id = $2`, r.PathValue("id"), u.CoupleID).Scan(&authorID, &entryDay)
	if errors.Is(err, pgx.ErrNoRows) {
		writeError(w, http.StatusNotFound, "글을 찾지 못했습니다")
		return
	}
	if err != nil {
		a.internalError(w, r, err)
		return
	}
	if authorID == u.ID {
		writeError(w, http.StatusBadRequest, "내 글에는 좋아요를 누를 수 없어요")
		return
	}
	e := entry{ID: r.PathValue("id")}
	if _, err := a.db.Exec(ctx, `insert into entry_likes (entry_id, user_id, count) values ($1, $2, $3)
		on conflict (entry_id, user_id) do update set count = entry_likes.count + excluded.count, updated_at = now()`,
		e.ID, u.ID, body.Count); err != nil {
		a.internalError(w, r, err)
		return
	}
	if err := a.loadLikes(ctx, &e, u.ID); err != nil {
		a.internalError(w, r, err)
		return
	}
	// 화면이 연타를 모아 한 번에 보내서 요청 하나에 알림 하나다. 좋아요는 상대 글에만 누르니 받는 사람은 글 주인이다.
	a.notifyPartner(u, pushNote{Kind: pushLike, Body: likeMessage(u.Nickname, body.Count), Path: diaryPath(entryDay, "mine"), Thread: "diary"})
	writeJSON(w, http.StatusOK, likeTotals{Likes: e.Likes, MyLikes: e.MyLikes})
}

type commentLike struct {
	Liked bool `json:"liked"`
}

// PUT /api/comments/{id}/like — 상대 댓글에 하트를 켠다. 이미 켜져 있어도 그대로 둔다.
func (a *app) handleLikeComment(w http.ResponseWriter, r *http.Request) {
	ctx := r.Context()
	u := currentUser(r)
	var authorID string
	err := a.db.QueryRow(ctx, `select c.user_id::text from comments c join users w on w.id = c.user_id
		where c.id::text = $1 and w.couple_id = $2`, r.PathValue("id"), u.CoupleID).Scan(&authorID)
	if errors.Is(err, pgx.ErrNoRows) {
		writeError(w, http.StatusNotFound, "댓글을 찾지 못했습니다")
		return
	}
	if err != nil {
		a.internalError(w, r, err)
		return
	}
	if authorID == u.ID {
		writeError(w, http.StatusBadRequest, "내 댓글에는 좋아요를 누를 수 없어요")
		return
	}
	if _, err := a.db.Exec(ctx, `insert into comment_likes (comment_id, user_id) values ($1, $2) on conflict do nothing`,
		r.PathValue("id"), u.ID); err != nil {
		a.internalError(w, r, err)
		return
	}
	writeJSON(w, http.StatusOK, commentLike{Liked: true})
}

// DELETE /api/comments/{id}/like — 내가 켠 하트를 끈다. 켜져 있지 않아도 성공으로 본다.
func (a *app) handleUnlikeComment(w http.ResponseWriter, r *http.Request) {
	if _, err := a.db.Exec(r.Context(), `delete from comment_likes where comment_id::text = $1 and user_id = $2`,
		r.PathValue("id"), currentUser(r).ID); err != nil {
		a.internalError(w, r, err)
		return
	}
	writeJSON(w, http.StatusOK, commentLike{Liked: false})
}
