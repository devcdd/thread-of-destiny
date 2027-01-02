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

// InboxMerge는 잇달아 온 같은 소식을 종 목록 한 줄에 모으는 방법이다. 찌르기나 대화처럼 잇달아 오는 것이 최근 inboxKept개를 채워 댓글이나 일정 소식을 밀어내지 않게 한다.
type InboxMerge struct {
	// 같은 사람이 보낸 Key가 같은 줄에만 모은다.
	Key string
	// 이번에 더하는 횟수
	Count int
	// 모은 횟수로 줄에 적을 문구를 만든다. 푸시에는 PushNote.Body가 그대로 간다. nil이면 줄에도 PushNote.Body를 적는다.
	Body func(total int) string
	// 받는 사람이 마지막으로 읽은 때. 그 뒤에 남긴 줄이면 사이에 다른 소식이 왔거나 날이 바뀌었어도 모은다. 비면 맨 위 줄에만 모은다.
	Since time.Time
}

// recordInbox는 상대에게 보내는 알림을 상대의 종 목록에도 남긴다. 살금살금 모드면 푸시처럼 남기지 않는다.
// 푸시를 껐거나 기기가 없어도 남겨서, 앱을 열었을 때 무엇이 왔는지 볼 수 있게 한다.
func (a *App) recordInbox(ctx context.Context, from User, note PushNote) {
	toID, err := a.writeInbox(ctx, from, note)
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

// writeInbox는 소식을 모을 줄이 있으면 고치고 없으면 새로 남긴 뒤 받는 사람을 돌려준다. 남길 사람이 없으면 pgx.ErrNoRows다.
func (a *App) writeInbox(ctx context.Context, from User, note PushNote) (toID string, err error) {
	tx, err := a.DB.Begin(ctx)
	if err != nil {
		return "", err
	}
	defer tx.Rollback(ctx)
	// 겹쳐 온 소식 둘이 서로를 못 보고 따로 남지 않게 받는 사람 행을 잠근다.
	if err := tx.QueryRow(ctx, `select p.id::text from users p where p.couple_id = $1 and p.id <> $2 and not `+senderQuiet+` for no key update`,
		*from.CoupleID, from.ID).Scan(&toID); err != nil {
		return "", err
	}
	key, count := "", 1
	if note.Merge != nil {
		key, count = note.Merge.Key, note.Merge.Count
		merged, err := a.mergeInbox(ctx, tx, toID, from, note)
		if err != nil {
			return "", err
		}
		if merged {
			return toID, tx.Commit(ctx)
		}
	}
	if _, err := tx.Exec(ctx, `insert into inbox_items (user_id, from_user_id, kind, title, body, path, merge_key, count) values ($1, $2, $3, $4, $5, $6, $7, $8)`,
		toID, from.ID, note.Kind, note.Title, note.Body, note.Path, key, count); err != nil {
		return "", err
	}
	return toID, tx.Commit(ctx)
}

// mergeInbox는 맨 위 줄이 오늘 온 같은 소식이거나 Since 뒤에 남긴 같은 소식이 있으면 횟수와 문구, 받은 때를 고친다. 받은 때가 바뀌어서 이미 본 줄도 새 소식이 된다.
// 어제 온 줄에 더하면 어제 횟수까지 방금 온 것처럼 보여서, 아직 읽지 않은 것이 아니면 날이 바뀔 때 새 줄로 남긴다.
func (a *App) mergeInbox(ctx context.Context, tx pgx.Tx, toID string, from User, note PushNote) (bool, error) {
	var (
		id        string
		count     int
		createdAt time.Time
		isTop     bool
	)
	err := tx.QueryRow(ctx, `select i.id::text, i.count, i.created_at,
			not exists (select 1 from inbox_items n where n.user_id = i.user_id and n.deleted_at is null and n.created_at > i.created_at)
		from inbox_items i where i.user_id = $1 and i.from_user_id = $2 and i.merge_key = $3 and i.deleted_at is null
		order by i.created_at desc limit 1`, toID, from.ID, note.Merge.Key).Scan(&id, &count, &createdAt, &isTop)
	if errors.Is(err, pgx.ErrNoRows) {
		return false, nil
	}
	if err != nil {
		return false, err
	}
	isUnread := !note.Merge.Since.IsZero() && createdAt.After(note.Merge.Since)
	if !isUnread && !(isTop && DayOf(createdAt).Equal(DayOf(a.Now()))) {
		return false, nil
	}
	total, body := count+note.Merge.Count, note.Body
	if note.Merge.Body != nil {
		body = note.Merge.Body(total)
	}
	// 그 사이 받는 사람이 지운 줄이면 고치지 않고 새로 남기게 한다.
	tag, err := tx.Exec(ctx, `update inbox_items set count = $2, title = $3, body = $4, path = $5, created_at = now() where id = $1 and deleted_at is null`,
		id, total, note.Title, body, note.Path)
	return tag.RowsAffected() > 0, err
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
	a.leaveInbox(ctx, userIDs, note)
	a.pushUsers(ctx, userIDs, note)
}

// leaveInbox는 userIDs의 종 목록에 보낸 사람 없이 남긴다.
func (a *App) leaveInbox(ctx context.Context, userIDs []string, note PushNote) {
	for _, id := range userIDs {
		if _, err := a.DB.Exec(ctx, `insert into inbox_items (user_id, kind, title, body, path) values ($1, $2, $3, $4, $5)`,
			id, note.Kind, note.Title, note.Body, note.Path); err != nil {
			log.Printf("inbox: %v", err)
			continue
		}
		a.pruneInbox(ctx, id)
		a.TouchUser(ctx, id, AreaInbox)
	}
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
			i.created_at > coalesce(greatest(me.inbox_read_at, i.read_at), '-infinity')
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

// POST /api/inbox/{id}/read — 토스트를 눌러 연 소식 하나만 읽은 것으로 둔다. 아직 못 본 다른 소식의 빨간 점은 남는다.
func (a *App) HandleReadInboxItem(w http.ResponseWriter, r *http.Request) error {
	if _, err := a.DB.Exec(r.Context(), `update inbox_items set read_at = now() where id::text = $1 and user_id = $2`, r.PathValue("id"), CurrentUser(r).ID); err != nil {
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
	return a.restoreInbox(w, r, []string{r.PathValue("id")})
}

func (a *App) restoreInbox(w http.ResponseWriter, r *http.Request, ids []string) error {
	tag, err := a.DB.Exec(r.Context(), `update inbox_items set deleted_at = null where id::text = any($1) and user_id = $2 and deleted_at > now() - $3::interval`,
		ids, CurrentUser(r).ID, inboxRestoreWindow)
	if err := httpx.Affected(tag, err, "지운 지 오래되어 되돌릴 수 없어요"); err != nil {
		return err
	}
	return httpx.NoContent(w)
}

// readInboxIDs는 한꺼번에 지우거나 되돌릴 소식을 읽는다. 한 번에 고르는 것은 목록에 보이는 만큼이다.
func readInboxIDs(r *http.Request) ([]string, error) {
	var body struct {
		IDs []string `json:"ids"`
	}
	if err := httpx.ReadJSON(r, &body, 8<<10); err != nil {
		return nil, err
	}
	if len(body.IDs) == 0 || len(body.IDs) > inboxKept {
		return nil, httpx.Error(http.StatusBadRequest, "요청을 읽지 못했어요")
	}
	return body.IDs, nil
}

// POST /api/inbox/clear — 보고 있던 소식을 한꺼번에 지운다. 그 사이 새로 와서 보지 못한 소식은 남게 지울 것을 받는다.
func (a *App) HandleClearInbox(w http.ResponseWriter, r *http.Request) error {
	ids, err := readInboxIDs(r)
	if err != nil {
		return err
	}
	u := CurrentUser(r)
	if _, err := a.DB.Exec(r.Context(), `update inbox_items set deleted_at = now() where id::text = any($1) and user_id = $2 and deleted_at is null`, ids, u.ID); err != nil {
		return err
	}
	a.pruneInbox(r.Context(), u.ID)
	return httpx.NoContent(w)
}

// POST /api/inbox/restore — 잇달아 지우거나 한꺼번에 지운 소식을 같이 되돌린다. 일부만 되돌릴 수 있으면 그만큼만 되돌린다.
func (a *App) HandleRestoreInboxItems(w http.ResponseWriter, r *http.Request) error {
	ids, err := readInboxIDs(r)
	if err != nil {
		return err
	}
	return a.restoreInbox(w, r, ids)
}
