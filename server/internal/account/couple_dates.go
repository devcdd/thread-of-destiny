package account

import (
	"context"
	"errors"
	"fmt"
	"log"
	"time"

	"github.com/jackc/pgx/v5"

	"thread-of-destiny/server/internal/core"
)

// dateEdit은 사귄 날이나 생일을 한 번 바꾼 것이다. 바꾼 사람마다 모았다가 조용해지면 처음과 지금을 견줘 상대의 받은 소식에 한 줄만 남긴다.
// 날짜를 잘못 골라 바로 다시 고르거나 지웠다가 되돌려도 상대에게는 바뀐 결과만 보인다.
type dateEdit struct {
	from core.User
	// 생일의 주인. 비어 있으면 사귄 날이다.
	birthdayOf    string
	before, after *core.Day
	// 살금살금 모드로 바꿨는지
	quiet bool
}

func (e dateEdit) key() string { return e.from.ID + ":" + e.birthdayOf }

func isSameDay(a, b *core.Day) bool {
	if a == nil || b == nil {
		return a == b
	}
	return a.Equal(*b)
}

func (a *Service) sendDateEdits(edits []dateEdit) {
	edit := edits[len(edits)-1]
	edit.before = edits[0].before
	if edit.quiet || isSameDay(edit.before, edit.after) {
		return
	}
	ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()
	query, args := `select started_on, '' from couples where id = $1`, []any{*edit.from.CoupleID}
	if edit.birthdayOf != "" {
		query, args = `select birthday, nickname from users where couple_id = $1 and id::text = $2`, append(args, edit.birthdayOf)
	}
	var (
		now   *core.Day
		owner string
	)
	err := a.DB.QueryRow(ctx, query, args...).Scan(&now, &owner)
	if errors.Is(err, pgx.ErrNoRows) {
		return
	}
	if err != nil {
		log.Printf("date note: %v", err)
		return
	}
	// 그새 상대가 다시 바꿨으면 상대는 이미 보고 바꾼 것이다.
	if isSameDay(now, edit.after) {
		a.LeaveInboxNote(ctx, edit.from, edit.note(owner))
	}
}

func (e dateEdit) note(owner string) core.PushNote {
	what, path := "사귄 날", "/settings?focus=started-on"
	if e.birthdayOf != "" {
		what, path = "생일", "/settings?focus=birthday"
		if e.birthdayOf != e.from.ID {
			what = owner + "님 생일"
		}
	}
	did := "을 지웠어요"
	if e.after != nil {
		did = fmt.Sprintf("을 %d년 %s로 바꿨어요", e.after.Year(), monthDay(*e.after))
		if e.before == nil {
			did = fmt.Sprintf("을 %d년 %s로 등록했어요", e.after.Year(), monthDay(*e.after))
		}
	}
	note := coupleNote("", e.from.Nickname+"님이 "+what+did)
	note.Path = path
	return note
}
