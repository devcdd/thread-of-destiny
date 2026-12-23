package core

import (
	"context"
	"errors"
	"log"
	"net/http"
	"time"

	"github.com/jackc/pgx/v5"

	"thread-of-destiny/server/internal/httpx"
)

// 종 목록에 남기는 개수. 처리방침에 같은 개수를 적어 두었다.
const inboxKept = 40

// 지운 소식을 되돌릴 수 있는 동안. 화면의 되돌리기 토스트보다 넉넉히 잡고, 지나면 다음 정리 때 행을 지운다.
const inboxRestoreWindow = time.Minute

// recordInbox는 상대에게 보내는 알림을 상대의 종 목록에도 남긴다. 살금살금 모드면 푸시처럼 남기지 않는다.
// 푸시를 껐거나 기기가 없어도 남겨서, 앱을 열었을 때 무엇이 왔는지 볼 수 있게 한다.
func (a *App) recordInbox(ctx context.Context, from User, note PushNote) {
	var toID string
	err := a.DB.QueryRow(ctx, `insert into inbox_items (user_id, from_user_id, kind, title, body, path)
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
	// 요청이 끝난 뒤 뒤에서 남겨서 Touches의 알림보다 늦을 수 있다. 남긴 다음에 따로 알린다.
	a.Changes.Bump(*from.CoupleID, "", a.Now(), AreaInbox)
}

// LeaveInboxNote는 푸시 없이 상대의 종 목록에만 남긴다. 앱을 열었을 때 알면 되는 일에 쓴다. 살금살금 모드면 남기지 않는다.
func (a *App) LeaveInboxNote(ctx context.Context, from User, note PushNote) {
	a.recordInbox(ctx, from, note)
}

// LeaveForPartner는 푸시 없이 상대의 종 목록에만 남긴다. 푸시로 부르기에는 가벼운 소식에 쓴다. 살금살금 모드면 남기지 않는다.
func (a *App) LeaveForPartner(from User, note PushNote) {
	if from.CoupleID == nil {
		return
	}
	a.Notifying.Go(func() {
		ctx, cancel := context.WithTimeout(context.Background(), 20*time.Second)
		defer cancel()
		a.recordInbox(ctx, from, note)
	})
}

// NotifyFromOperator는 운영자가 한 일을 받는 사람의 종 목록에 보낸 사람 없이 남기고 푸시로도 알린다.
// 상대가 보낸 것이 아니라서 살금살금 모드와 상관없이 간다.
func (a *App) NotifyFromOperator(userIDs []string, note PushNote) {
	a.Notifying.Go(func() {
		ctx, cancel := context.WithTimeout(context.Background(), 20*time.Second)
		defer cancel()
		a.NotifyUsersWithInbox(ctx, userIDs, note)
	})
}

// NotifyUsersWithInbox는 userIDs의 종 목록에 보낸 사람 없이 남기고 기기에도 바로 보낸다. 일정 알림처럼 요청 밖에서 보낼 때 쓴다.
// 알림을 끈 종류나 기기가 없는 사람에게도 종 목록에는 남겨서, 푸시 배너가 뜨지 않는 화면이 토스트로 알릴 수 있게 한다.
func (a *App) NotifyUsersWithInbox(ctx context.Context, userIDs []string, note PushNote) {
	for _, id := range userIDs {
		if _, err := a.DB.Exec(ctx, `insert into inbox_items (user_id, kind, title, body, path) values ($1, $2, $3, $4, $5)`,
			id, note.Kind, note.Title, note.Body, note.Path); err != nil {
			log.Printf("inbox: %v", err)
			continue
		}
		a.pruneInbox(ctx, id)
		a.TouchUser(ctx, id, AreaInbox)
	}
	a.NotifyUsers(ctx, userIDs, note)
}

func (a *App) pruneInbox(ctx context.Context, userID string) {
	if _, err := a.DB.Exec(ctx, `delete from inbox_items where user_id = $1 and (deleted_at < now() - $3::interval or id not in (
			select id from inbox_items where user_id = $1 order by created_at desc limit $2))`, userID, inboxKept, inboxRestoreWindow); err != nil {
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

// GET /api/inbox — 지금 상대와 운영자가 나에게 한 일과 일정 알림, 기념일 알림을 최근 것부터 보여 준다. 예전 상대가 남긴 것은 빼고 센다.
func (a *App) HandleGetInbox(w http.ResponseWriter, r *http.Request) error {
	u := CurrentUser(r)
	rows, err := a.DB.Query(r.Context(), `select i.id::text, i.kind, i.title, i.body, i.path, i.created_at,
			i.created_at > coalesce(me.inbox_read_at, '-infinity')
		from inbox_items i
		join users me on me.id = i.user_id
		left join users f on f.id = i.from_user_id
		where i.user_id = $1 and i.deleted_at is null and (i.from_user_id is null or f.couple_id = me.couple_id)
		order by i.created_at desc limit $2`, u.ID, inboxKept)
	if err != nil {
		return err
	}
	items, err := pgx.CollectRows(rows, func(row pgx.CollectableRow) (inboxItem, error) {
		var item inboxItem
		err := row.Scan(&item.ID, &item.Kind, &item.Title, &item.Body, &item.Path, &item.CreatedAt, &item.Unread)
		return item, err
	})
	if err != nil {
		return err
	}
	unread := 0
	for _, item := range items {
		if item.Unread {
			unread++
		}
	}
	return httpx.WriteJSON(w, http.StatusOK, map[string]any{"items": items, "unread": unread})
}

// POST /api/inbox/read — 종 목록을 열어 본 것으로 둔다. 내 다른 기기의 빨간 점도 같이 꺼진다.
func (a *App) HandleReadInbox(w http.ResponseWriter, r *http.Request) error {
	u := CurrentUser(r)
	if _, err := a.DB.Exec(r.Context(), `update users set inbox_read_at = now() where id = $1`, u.ID); err != nil {
		return err
	}
	return httpx.NoContent(w)
}

// DELETE /api/inbox/{id} — 종 목록에서 하나를 지운다. 이미 지워졌으면 그대로 둔다.
// 바로 되돌릴 수 있게 inboxRestoreWindow 동안은 표시만 해 두고, 그보다 먼저 지운 것은 이때 행까지 지운다.
func (a *App) HandleDeleteInbox(w http.ResponseWriter, r *http.Request) error {
	u := CurrentUser(r)
	if _, err := a.DB.Exec(r.Context(), `update inbox_items set deleted_at = now() where id::text = $1 and user_id = $2 and deleted_at is null`,
		r.PathValue("id"), u.ID); err != nil {
		return err
	}
	a.pruneInbox(r.Context(), u.ID)
	return httpx.NoContent(w)
}

// POST /api/inbox/{id}/restore — 방금 지운 소식을 종 목록에 되돌린다.
func (a *App) HandleRestoreInbox(w http.ResponseWriter, r *http.Request) error {
	tag, err := a.DB.Exec(r.Context(), `update inbox_items set deleted_at = null where id::text = $1 and user_id = $2 and deleted_at > now() - $3::interval`,
		r.PathValue("id"), CurrentUser(r).ID, inboxRestoreWindow)
	if err := httpx.Affected(tag, err, "지운 지 오래되어 되돌릴 수 없어요"); err != nil {
		return err
	}
	return httpx.NoContent(w)
}
