package diary

import (
	"context"
	"fmt"
	"net/http"

	"thread-of-destiny/server/internal/core"
	"thread-of-destiny/server/internal/httpx"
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

func (a *Service) loadLikes(ctx context.Context, e *entry, viewerID string) error {
	return a.DB.QueryRow(ctx, `select coalesce(sum(count), 0)::int, coalesce(sum(count) filter (where user_id = $2), 0)::int
		from entry_likes where entry_id = $1`, e.ID, viewerID).Scan(&e.Likes, &e.MyLikes)
}

// POST /api/entries/{id}/likes — 상대 글에 좋아요를 count개 더한다.
func (a *Service) HandleAddLikes(w http.ResponseWriter, r *http.Request) error {
	var body struct {
		Count int `json:"count"`
	}
	if err := httpx.ReadJSON(r, &body, 1<<10); err != nil || body.Count < 1 || body.Count > likesPerRequestMax {
		return httpx.Error(http.StatusBadRequest, "하트 수가 올바르지 않아요")
	}
	ctx := r.Context()
	u := core.CurrentUser(r)
	var (
		authorID string
		entryDay core.Day
	)
	err := a.DB.QueryRow(ctx, `select e.user_id::text, e.day from entries e join users w on w.id = e.user_id
		where e.id::text = $1 and w.couple_id = $2`, r.PathValue("id"), u.CoupleID).Scan(&authorID, &entryDay)
	if err != nil {
		return httpx.NotFound(err, "글을 찾지 못했어요")
	}
	if authorID == u.ID {
		return httpx.Error(http.StatusBadRequest, "내 글에는 하트를 누를 수 없어요")
	}
	e := entry{ID: r.PathValue("id")}
	if _, err := a.DB.Exec(ctx, `insert into entry_likes (entry_id, user_id, count) values ($1, $2, $3)
		on conflict (entry_id, user_id) do update set count = entry_likes.count + excluded.count, updated_at = now()`,
		e.ID, u.ID, body.Count); err != nil {
		return err
	}
	if err := a.loadLikes(ctx, &e, u.ID); err != nil {
		return err
	}
	// 화면이 연타를 모아 한 번에 보내서 요청 하나에 알림 하나다. 좋아요는 상대 글에만 누르니 받는 사람은 글 주인이다.
	a.NotifyPartner(u, core.PushNote{Kind: core.PushLike, Body: likeMessage(u.Nickname, body.Count), Path: diaryPath(entryDay, "mine"), Thread: "diary"})
	return httpx.WriteJSON(w, http.StatusOK, likeTotals{Likes: e.Likes, MyLikes: e.MyLikes})
}

// 댓글과 답의 하트는 한 번 누르면 켜지고 다시 누르면 꺼진다.
type likeState struct {
	Liked bool `json:"liked"`
}

// PUT /api/comments/{id}/like — 상대 댓글에 하트를 켠다. 이미 켜져 있어도 그대로 둔다.
func (a *Service) HandleLikeComment(w http.ResponseWriter, r *http.Request) error {
	ctx := r.Context()
	u := core.CurrentUser(r)
	var authorID string
	err := a.DB.QueryRow(ctx, `select c.user_id::text from comments c join users w on w.id = c.user_id
		where c.id::text = $1 and w.couple_id = $2`, r.PathValue("id"), u.CoupleID).Scan(&authorID)
	if err != nil {
		return httpx.NotFound(err, "댓글을 찾지 못했어요")
	}
	if authorID == u.ID {
		return httpx.Error(http.StatusBadRequest, "내 댓글에는 하트를 누를 수 없어요")
	}
	if _, err := a.DB.Exec(ctx, `insert into comment_likes (comment_id, user_id) values ($1, $2) on conflict do nothing`,
		r.PathValue("id"), u.ID); err != nil {
		return err
	}
	return httpx.WriteJSON(w, http.StatusOK, likeState{Liked: true})
}

// DELETE /api/comments/{id}/like — 내가 켠 하트를 끈다. 켜져 있지 않아도 성공으로 본다.
func (a *Service) HandleUnlikeComment(w http.ResponseWriter, r *http.Request) error {
	if _, err := a.DB.Exec(r.Context(), `delete from comment_likes where comment_id::text = $1 and user_id = $2`,
		r.PathValue("id"), core.CurrentUser(r).ID); err != nil {
		return err
	}
	return httpx.WriteJSON(w, http.StatusOK, likeState{Liked: false})
}

// PUT /api/answers/{id}/like — 상대가 오늘의 질문에 남긴 답에 하트를 켠다. 댓글 하트처럼 이미 켜져 있으면 그대로 두고 알림은 보내지 않는다.
func (a *Service) HandleLikeAnswer(w http.ResponseWriter, r *http.Request) error {
	ctx := r.Context()
	u := core.CurrentUser(r)
	var authorID string
	err := a.DB.QueryRow(ctx, `select x.user_id::text from daily_answers x join users w on w.id = x.user_id
		where x.id::text = $1 and w.couple_id = $2`, r.PathValue("id"), u.CoupleID).Scan(&authorID)
	if err != nil {
		return httpx.NotFound(err, "답을 찾지 못했어요")
	}
	if authorID == u.ID {
		return httpx.Error(http.StatusBadRequest, "내 답에는 하트를 누를 수 없어요")
	}
	if _, err := a.DB.Exec(ctx, `insert into answer_likes (answer_id, user_id) values ($1, $2) on conflict do nothing`,
		r.PathValue("id"), u.ID); err != nil {
		return err
	}
	return httpx.WriteJSON(w, http.StatusOK, likeState{Liked: true})
}

// DELETE /api/answers/{id}/like — 내가 켠 하트를 끈다. 켜져 있지 않아도 성공으로 본다.
func (a *Service) HandleUnlikeAnswer(w http.ResponseWriter, r *http.Request) error {
	if _, err := a.DB.Exec(r.Context(), `delete from answer_likes where answer_id::text = $1 and user_id = $2`,
		r.PathValue("id"), core.CurrentUser(r).ID); err != nil {
		return err
	}
	return httpx.WriteJSON(w, http.StatusOK, likeState{Liked: false})
}
