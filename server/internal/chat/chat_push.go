package chat

import (
	"context"
	"errors"
	"fmt"
	"log"
	"time"

	"github.com/jackc/pgx/v5"

	"thread-of-destiny/server/internal/core"
)

const (
	// 이만큼 쉬지 않고 이어 보낸 말은 소리를 내지 않는다.
	ringGap = time.Minute
	// 상대가 앱을 보고 있으면 이만큼 기다렸다가 아직 읽지 않았을 때만 알린다. 둘 다 채팅을 열어 두고 이야기하는데 한마디마다 알림이 쌓이지 않게 한다.
	readGrace = 2 * time.Second
)

// 업무모드 화면은 메시지를 받자마자 읽는다. 동기화를 꺼서 읽지 않는 화면은 살아 있다고 따로 알린다(core의 SeeWork). 이만큼 더 기다려도 둘 다 없으면 휴대폰의 망이 끊기는 바람에 연결만 남은 것으로 본다. 테스트에서 줄인다.
// 앱 밖에서 보는 화면(HandleWatch)도 이만큼 기다린다. 스트림 없이 주기마다 새 메시지를 물어서 읽기까지 10초쯤 걸린다.
var workReadGrace = 20 * time.Second

func noteKey(u core.User) string { return "talk-" + *u.CoupleID }

func messagePath(id string) string { return "/decide?message=" + id }

func noteText(m message) string {
	switch m.Kind {
	case "game":
		return "밸런스게임을 공유했어요"
	case "question":
		return "질문을 다시 공유했어요"
	case "photo":
		return "사진을 보냈어요"
	case "voice":
		return "음성 메시지를 보냈어요"
	case "notice":
		if m.Body == "" {
			return "공지사항을 내렸어요"
		}
		return "공지사항: " + m.Body
	}
	return m.Body
}

func noteBody(text string, unread int) string {
	if unread > 1 {
		text = fmt.Sprintf("새 대화 %d개 · %s", unread, text)
	}
	return core.Clip(text)
}

// unreadBy는 $2가 보냈고 상대가 아직 읽지 않은 메시지를 고른다. 상대가 읽기 전에 보낸 말은 알림 하나로 모은다.
const unreadBy = `couple_id = $1 and user_id = $2 and deleted_at is null and (kind not in ('question', 'gift') or is_shared)
	and seq > coalesce((select read_seq from chat_reads where couple_id = $1 and user_id <> $2), 0)`

// noteFor는 방금 남긴 m을 알릴 소식을 만든다. 몇 개가 쌓였는지와 마지막 말을 보여 주고, 누르면 안 읽은 첫 말로 간다.
func noteFor(ctx context.Context, db core.Queryer, u core.User, m message) (core.PushNote, error) {
	var (
		first    string
		unread   int
		followUp bool
	)
	err := db.QueryRow(ctx, `select (array_agg(id::text order by seq))[1], count(*)::int,
			coalesce(max(created_at) filter (where seq < $3) > now() - $4::interval, false)
		from chat_messages where `+unreadBy, u.CoupleID, u.ID, m.Seq, ringGap).Scan(&first, &unread, &followUp)
	return core.PushNote{
		Kind:   core.PushChat,
		Title:  u.Nickname,
		Body:   noteBody(noteText(m), unread),
		Path:   messagePath(first),
		Thread: "chat",
		// 읽으면 줄을 지워서(HandleRead) 남아 있는 줄은 늘 아직 읽지 않은 것이다.
		Merge:    &core.InboxMerge{Key: noteKey(u), Count: 1, Since: time.Unix(0, 0)},
		Replaces: noteKey(u),
		Silent:   followUp,
	}, err
}

func (a *Service) notify(u core.User, seq int64, note core.PushNote) {
	isOutside := a.watching.isPartnerWatching(*u.CoupleID, u.ID)
	if !isOutside && !a.Changes.IsWatching(*u.CoupleID, u.ID) {
		a.NotifyPartner(u, note)
		return
	}
	sentAt := time.Now()
	a.Notifying.Go(func() {
		time.Sleep(readGrace)
		if !a.isUnread(u, seq) {
			return
		}
		if isOutside || a.Changes.IsPartnerWorking(*u.CoupleID, u.ID) {
			select {
			case <-time.After(workReadGrace):
			case <-a.Stopping:
			}
			if !a.isUnread(u, seq) {
				return
			}
			a.Changes.EndPartnerWork(*u.CoupleID, u.ID, sentAt)
		}
		a.NotifyPartner(u, note)
	})
}

// isUnread는 u가 보낸 seq를 상대가 아직 읽지 않았는지다. 확인하지 못하면 알리지 않게 false를 돌려준다.
func (a *Service) isUnread(u core.User, seq int64) bool {
	ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()
	var unread bool
	if err := a.DB.QueryRow(ctx, `select exists (select 1 from chat_messages where `+unreadBy+` and seq = $3)`, u.CoupleID, u.ID, seq).Scan(&unread); err != nil {
		log.Printf("chat push: %v", err)
	}
	return unread
}

// fixNote는 u가 지운 gone을 알린 줄을 상대의 종 목록에서 찾아 남은 말로 고치고, 남은 말이 없으면 줄을 뺀다. 받은 때는 그대로라서 새 소식으로 다시 뜨지 않는다.
func fixNote(ctx context.Context, tx pgx.Tx, u core.User, gone message) (bool, error) {
	var (
		noteID string
		until  time.Time
	)
	err := tx.QueryRow(ctx, `select id::text, created_at from inbox_items where from_user_id = $1 and merge_key = $2 and deleted_at is null and created_at >= $3
		order by created_at desc limit 1`, u.ID, noteKey(u), gone.CreatedAt).Scan(&noteID, &until)
	if errors.Is(err, pgx.ErrNoRows) {
		return false, nil
	}
	if err != nil {
		return false, err
	}
	left, err := listMessages(ctx, tx, unreadBy+` and created_at <= $3 order by seq`, u.CoupleID, u.ID, until)
	if err != nil {
		return false, err
	}
	if len(left) == 0 {
		_, err := tx.Exec(ctx, `delete from inbox_items where id::text = $1`, noteID)
		return true, err
	}
	_, err = tx.Exec(ctx, `update inbox_items set body = $2, path = $3, count = $4 where id::text = $1`,
		noteID, noteBody(noteText(left[len(left)-1]), len(left)), messagePath(left[0].ID), len(left))
	return true, err
}
