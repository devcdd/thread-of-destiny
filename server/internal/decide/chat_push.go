package decide

import (
	"context"
	"errors"
	"fmt"
	"time"

	"github.com/jackc/pgx/v5"

	"thread-of-destiny/server/internal/core"
)

// 이만큼 쉬지 않고 이어 보낸 말은 소리를 내지 않는다.
const chatRingGap = time.Minute

// saveMessage는 질문에 말을 남기고 상대에게 보낼 알림을 준다.
// 상대가 대화를 읽기 전에 보낸 말은 알림 하나로 모아서, 몇 개가 쌓였는지와 마지막 말을 보여 주고 누르면 안 읽은 첫 말로 간다.
func saveMessage(ctx context.Context, db core.Queryer, u core.User, d questionDetail, text string) (core.PushNote, error) {
	var (
		firstUnread string
		unread      int
		isFollowUp  bool
		readAt      time.Time
	)
	// 잠금을 기다린 사이에 상대가 본 것으로 적었으면 now()는 그보다 앞서서, 새 대화가 이미 읽은 것이 된다.
	err := db.QueryRow(ctx, `with partner as (
			select coalesce((select read_at from question_reads where question_id = $1 and user_id <> $2), 'epoch') as read_at
		), unread as (
			select m.id, m.created_at from question_messages m, partner
			where m.question_id = $1 and m.user_id = $2 and m.deleted_at is null and m.created_at > partner.read_at
		), sent as (
			insert into question_messages (question_id, user_id, body, created_at) values ($1, $2, $3, clock_timestamp()) returning id
		)
		select coalesce((select id from unread order by created_at limit 1), sent.id)::text, (select count(*) from unread)::int + 1,
			coalesce((select max(created_at) from unread) > now() - $4::interval, false), partner.read_at
		from sent, partner`, d.ID, u.ID, text, chatRingGap).Scan(&firstUnread, &unread, &isFollowUp, &readAt)
	if err != nil {
		return core.PushNote{}, err
	}
	key := "chat-" + d.ID
	return core.PushNote{
		Kind:     core.PushChat,
		Title:    u.Nickname + " · " + core.Clip(d.Title),
		Body:     chatNoteBody(text, unread),
		Path:     chatPath(d.ID, firstUnread),
		Thread:   "decide-" + d.ID,
		Merge:    &core.InboxMerge{Key: key, Count: 1, Since: readAt},
		Replaces: key,
		Silent:   isFollowUp,
	}, nil
}

func chatNoteBody(text string, unread int) string {
	if unread > 1 {
		text = fmt.Sprintf("새 대화 %d개 · %s", unread, text)
	}
	return core.Clip(text)
}

// fixChatNotes는 u가 지운 말을 알린 줄을 상대의 종 목록에서 찾아 그 줄에 모인 나머지 말로 고치고, 남은 말이 없으면 줄을 뺀다.
// 받은 때는 그대로라서 새 소식으로 다시 뜨지 않는다. 맞춘 줄이 있으면 true다.
func fixChatNotes(ctx context.Context, tx pgx.Tx, u core.User, questionID, messageID string) (bool, error) {
	var (
		noteID      string
		from, until time.Time
	)
	// 한 줄에는 누르면 가는 첫 말부터 그 줄을 받은 때까지 보낸 말이 모여 있다. 그 뒤에 살금살금 모드로 보낸 말은 알린 적이 없어서 넣지 않는다.
	err := tx.QueryRow(ctx, `select i.id::text, head.created_at, i.created_at from question_messages gone
		join question_messages head on head.question_id = gone.question_id
		join inbox_items i on i.from_user_id = gone.user_id and i.kind = $2 and i.path = $3 || head.id::text
		where gone.id::text = $1 and gone.created_at between head.created_at and i.created_at
		order by head.created_at desc limit 1`, messageID, core.PushChat, chatPath(questionID, "")).Scan(&noteID, &from, &until)
	if errors.Is(err, pgx.ErrNoRows) {
		return false, nil
	}
	if err != nil {
		return false, err
	}
	rows, err := tx.Query(ctx, `select id::text, body from question_messages
		where question_id::text = $1 and user_id::text = $2 and deleted_at is null and created_at between $3 and $4 order by created_at`, questionID, u.ID, from, until)
	if err != nil {
		return false, err
	}
	left, err := pgx.CollectRows(rows, func(row pgx.CollectableRow) (questionMessage, error) {
		var m questionMessage
		return m, row.Scan(&m.ID, &m.Body)
	})
	if err != nil {
		return false, err
	}
	if len(left) == 0 {
		_, err := tx.Exec(ctx, `delete from inbox_items where id::text = $1`, noteID)
		return true, err
	}
	_, err = tx.Exec(ctx, `update inbox_items set body = $2, path = $3, count = $4 where id::text = $1`,
		noteID, chatNoteBody(left[len(left)-1].Body, len(left)), chatPath(questionID, left[0].ID), len(left))
	return true, err
}
