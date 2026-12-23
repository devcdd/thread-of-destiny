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

// 기록이 지워지기 이만큼 전에 남는 사람에게 한 번 더 알린다. 남기고 싶은 사진을 저장할 시간을 준다.
const leavingNoticeDays = 7

func coupleNote(title, body string) core.PushNote {
	return core.PushNote{Kind: core.PushCouple, Title: title, Body: body, Path: "/", Thread: "couple"}
}

func monthDay(d core.Day) string { return fmt.Sprintf("%d월 %d일", int(d.Month()), d.Day()) }

// tellPartner는 userID의 상대에게 둘의 연결이 바뀐 소식을 푸시와 받은 소식으로 알린다. 요청을 붙잡지 않게 뒤에서 보낸다.
// 드물고 꼭 알아야 하는 소식이라 userID가 살금살금 모드여도 간다. unlink는 그때 신청해 둔 연결 끊기고, 없으면 nil이다.
func (a *Service) tellPartner(userID string, noteOf func(u core.User, unlink *unlinkRequest) core.PushNote) {
	a.Notifying.Go(func() {
		ctx, cancel := context.WithTimeout(context.Background(), 20*time.Second)
		defer cancel()
		u, err := a.GetUser(ctx, userID)
		if err == nil && u.CoupleID != nil {
			var unlink *unlinkRequest
			if unlink, err = unlinkRequestOf(ctx, a.DB, *u.CoupleID); err == nil {
				err = a.notifyPartnerOf(ctx, u, noteOf(u, unlink))
			}
		}
		if err != nil {
			log.Printf("couple note: %v", err)
		}
	})
}

// notifyPartnerOf는 u의 상대에게 note를 보낸다. 상대가 없으면 아무것도 하지 않는다.
func (a *Service) notifyPartnerOf(ctx context.Context, u core.User, note core.PushNote) error {
	if u.CoupleID == nil {
		return nil
	}
	partner, err := a.PartnerOf(ctx, u)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil
	}
	if err != nil {
		return err
	}
	// 어드민이 바꾼 것은 Touches를 거치지 않아서, 소식과 함께 머리의 띠도 바뀌게 여기서 알린다.
	a.Changes.Bump(*u.CoupleID, "", a.Now(), core.AreaMe)
	a.NotifyUsersWithInbox(ctx, []string{partner.ID}, note)
	return nil
}

// AnnounceLinked는 초대를 받은 userID와 이어진 것을 초대한 사람에게 알린다. 링크를 보내고 앱을 닫아 둔 사람은 알림이 없으면 모른다.
func (a *Service) AnnounceLinked(userID string) {
	a.tellPartner(userID, func(u core.User, _ *unlinkRequest) core.PushNote {
		return coupleNote(u.Nickname+"님과 이어졌어요", u.Nickname+"님이 초대를 받았어요. 오늘 첫 글을 남겨 볼까요?")
	})
}

// AnnounceLeaving은 방금 탈퇴를 신청한 userID의 상대에게 기록이 지워지는 날을 알린다. 어드민이 대신 신청했을 때도 부른다.
func (a *Service) AnnounceLeaving(userID string) {
	leavingDay := core.DayOf(a.Now().AddDate(0, 0, core.AccountGraceDays))
	a.tellPartner(userID, func(u core.User, unlink *unlinkRequest) core.PushNote {
		title := u.Nickname + "님이 탈퇴를 신청했어요"
		// 연결 끊기를 먼저 신청해 두었으면 탈퇴한 사람이 돌아와도 그날 끊긴다.
		if unlink != nil {
			return coupleNote(title, "연결 끊기 신청은 그대로라서 "+monthDay(unlinkDayOf(unlink.at))+"에 우리 둘의 기록이 지워져요.")
		}
		return coupleNote(title, monthDay(leavingDay)+"에 우리 둘의 기록도 함께 지워져요. 그 전에 돌아오면 그대로 남아요.")
	})
}

// AnnounceReturn은 탈퇴 신청을 되돌린 것을 상대에게 알린다. 신청했다는 소식만 받고 끝나지 않게 한다.
func (a *Service) AnnounceReturn(userID string) {
	a.tellPartner(userID, func(u core.User, unlink *unlinkRequest) core.PushNote {
		title := u.Nickname + "님이 탈퇴를 취소했어요"
		if unlink != nil {
			return coupleNote(title, "연결 끊기 신청은 그대로라서 "+monthDay(unlinkDayOf(unlink.at))+"에 우리 둘의 기록이 지워져요.")
		}
		return coupleNote(title, "우리 둘의 기록은 그대로 남아요.")
	})
}

func (a *Service) announceUnlink(userID string) {
	a.tellPartner(userID, func(u core.User, unlink *unlinkRequest) core.PushNote {
		// 알림을 보내기 전에 취소했으면 취소했다는 소식이 바로 뒤에 간다.
		when := "30일 뒤"
		if unlink != nil {
			when = monthDay(unlinkDayOf(unlink.at))
		}
		return coupleNote(u.Nickname+"님이 연결 끊기를 신청했어요", when+"에 연결이 끊기고 우리 둘의 기록이 지워져요. 동의하면 그 전에 바로 끊을 수 있어요.")
	})
}

func (a *Service) announceUnlinkCancel(userID string) {
	a.tellPartner(userID, func(u core.User, _ *unlinkRequest) core.PushNote {
		return coupleNote(u.Nickname+"님이 연결 끊기를 취소했어요", "우리 둘의 기록은 그대로 남아요.")
	})
}

// WarnLeaving은 지워질 날이 leavingNoticeDays 안으로 다가온 탈퇴 신청을 상대에게 한 번 알린다.
// 보냈다는 표시를 먼저 남겨서, 보내다가 서버가 다시 떠도 두 번 가지 않는다. 연결 끊기를 신청해 둔 커플은 그쪽이 먼저 끊겨서 WarnUnlinking이 알린다.
func (a *Service) WarnLeaving(ctx context.Context) error {
	rows, err := a.DB.Query(ctx, `update users set deletion_warned_at = $1
		where couple_id is not null
			and deletion_requested_at <= $1::timestamptz - make_interval(days => $2)
			and deletion_requested_at > $1::timestamptz - make_interval(days => $3)
			and (deletion_warned_at is null or deletion_warned_at < deletion_requested_at)
			and not exists (select 1 from couples c where c.id = users.couple_id and c.unlink_requested_at is not null)
		returning `+core.UserCols, a.Now(), core.AccountGraceDays-leavingNoticeDays, core.AccountGraceDays)
	if err != nil {
		return err
	}
	leaving, err := pgx.CollectRows(rows, func(row pgx.CollectableRow) (core.User, error) { return core.ScanUser(row) })
	if err != nil {
		return err
	}
	var failed error
	for _, u := range leaving {
		leavingDay, err := core.ParseDay(*u.LeavingOn)
		if err != nil {
			return err
		}
		daysLeft := int(leavingDay.Sub(core.DayOf(a.Now())).Hours() / 24)
		failed = errors.Join(failed, a.notifyPartnerOf(ctx, u, coupleNote(
			fmt.Sprintf("%d일 뒤에 우리 둘의 기록이 지워져요", daysLeft),
			u.Nickname+"님이 그 전에 돌아오지 않으면 글과 사진, 일정이 모두 사라져요. 남기고 싶은 사진은 저장해 두세요.")))
	}
	return failed
}
