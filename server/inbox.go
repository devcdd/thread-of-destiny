package main

import (
	"context"
	"errors"
	"log"
	"net/http"
	"time"

	"github.com/jackc/pgx/v5"
)

// 종 목록에 남기는 개수. 처리방침에 같은 개수를 적어 두었다.
const inboxKept = 40

// recordInbox는 상대에게 보내는 알림을 상대의 종 목록에도 남긴다. 살금살금 모드면 푸시처럼 남기지 않는다.
// 푸시를 껐거나 기기가 없어도 남겨서, 앱을 열었을 때 무엇이 왔는지 볼 수 있게 한다.
func (a *app) recordInbox(ctx context.Context, from user, note pushNote) {
	var toID string
	err := a.db.QueryRow(ctx, `insert into inbox_items (user_id, from_user_id, kind, title, body, path)
		select p.id, $2, $3, $4, $5, $6 from users p where p.couple_id = $1 and p.id <> $2 and not `+senderQuiet+`
		returning user_id::text`, *from.CoupleID, from.ID, note.Kind, note.Title, note.Body, note.Path).Scan(&toID)
	if errors.Is(err, pgx.ErrNoRows) {
		return
	}
	if err != nil {
		log.Printf("inbox: %v", err)
		return
	}
	a.pruneInbox(ctx, toID)
	// 요청이 끝난 뒤 뒤에서 남겨서 touches의 알림보다 늦을 수 있다. 남긴 다음에 따로 알린다.
	a.changes.bump(*from.CoupleID, "", a.now(), areaInbox)
}

// notifyFromOperator는 운영자가 한 일을 받는 사람의 종 목록에 보낸 사람 없이 남기고 푸시로도 알린다.
// 상대가 보낸 것이 아니라서 살금살금 모드와 상관없이 간다.
func (a *app) notifyFromOperator(userIDs []string, note pushNote) {
	a.notifying.Go(func() {
		ctx, cancel := context.WithTimeout(context.Background(), 20*time.Second)
		defer cancel()
		for _, id := range userIDs {
			if _, err := a.db.Exec(ctx, `insert into inbox_items (user_id, kind, title, body, path) values ($1, $2, $3, $4, $5)`,
				id, note.Kind, note.Title, note.Body, note.Path); err != nil {
				log.Printf("inbox: %v", err)
				continue
			}
			a.pruneInbox(ctx, id)
			a.touchUser(ctx, id, areaInbox)
		}
		a.notifyUsers(ctx, userIDs, note)
	})
}

func (a *app) pruneInbox(ctx context.Context, userID string) {
	if _, err := a.db.Exec(ctx, `delete from inbox_items where user_id = $1 and id not in (
			select id from inbox_items where user_id = $1 order by created_at desc limit $2)`, userID, inboxKept); err != nil {
		log.Printf("inbox prune: %v", err)
	}
}

type inboxItem struct {
	ID        string    `json:"id"`
	Kind      string    `json:"kind"`
	Title     string    `json:"title"`
	Body      string    `json:"body"`
	Path      string    `json:"path"`
	CreatedAt time.Time `json:"createdAt"`
	Unread    bool      `json:"unread"`
}

// GET /api/inbox — 지금 상대와 운영자가 나에게 한 일을 최근 것부터 보여 준다. 예전 상대가 남긴 것은 빼고 센다.
func (a *app) handleGetInbox(w http.ResponseWriter, r *http.Request) {
	u := currentUser(r)
	rows, err := a.db.Query(r.Context(), `select i.id::text, i.kind, i.title, i.body, i.path, i.created_at,
			i.created_at > coalesce(me.inbox_read_at, '-infinity')
		from inbox_items i
		join users me on me.id = i.user_id
		left join users f on f.id = i.from_user_id
		where i.user_id = $1 and (i.from_user_id is null or f.couple_id = me.couple_id)
		order by i.created_at desc limit $2`, u.ID, inboxKept)
	if err != nil {
		a.internalError(w, r, err)
		return
	}
	items, err := pgx.CollectRows(rows, func(row pgx.CollectableRow) (inboxItem, error) {
		var item inboxItem
		err := row.Scan(&item.ID, &item.Kind, &item.Title, &item.Body, &item.Path, &item.CreatedAt, &item.Unread)
		return item, err
	})
	if err != nil {
		a.internalError(w, r, err)
		return
	}
	unread := 0
	for _, item := range items {
		if item.Unread {
			unread++
		}
	}
	writeJSON(w, http.StatusOK, map[string]any{"items": items, "unread": unread})
}

// POST /api/inbox/read — 종 목록을 열어 본 것으로 둔다. 내 다른 기기의 빨간 점도 같이 꺼진다.
func (a *app) handleReadInbox(w http.ResponseWriter, r *http.Request) {
	u := currentUser(r)
	if _, err := a.db.Exec(r.Context(), `update users set inbox_read_at = now() where id = $1`, u.ID); err != nil {
		a.internalError(w, r, err)
		return
	}
	w.WriteHeader(http.StatusNoContent)
}

// DELETE /api/inbox/{id} — 종 목록에서 하나를 지운다. 이미 지워졌으면 그대로 둔다.
func (a *app) handleDeleteInbox(w http.ResponseWriter, r *http.Request) {
	if _, err := a.db.Exec(r.Context(), `delete from inbox_items where id::text = $1 and user_id = $2`, r.PathValue("id"), currentUser(r).ID); err != nil {
		a.internalError(w, r, err)
		return
	}
	w.WriteHeader(http.StatusNoContent)
}
