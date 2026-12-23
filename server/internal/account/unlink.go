package account

import (
	"context"
	"errors"
	"fmt"
	"net/http"
	"time"

	"github.com/jackc/pgx/v5"

	"thread-of-destiny/server/internal/core"
	"thread-of-destiny/server/internal/httpx"
)

// unlinkInfo는 신청해 둔 연결 끊기다.
type unlinkInfo struct {
	// 상대가 동의하지 않아도 연결이 끊기는 날
	On string `json:"on"`
	// 내가 신청했는지. 신청한 사람은 취소할 수 있고 상대는 동의할 수 있다.
	Mine bool `json:"mine"`
}

type unlinkRequest struct {
	by string
	at time.Time
}

var errAlreadyCut = httpx.Error(http.StatusConflict, "이미 연결이 끊겼어요")

// unlinkRequestOf는 신청해 둔 연결 끊기를 읽는다. 신청하지 않았으면 nil이다.
func unlinkRequestOf(ctx context.Context, q core.Queryer, coupleID string) (*unlinkRequest, error) {
	var (
		req unlinkRequest
		at  *time.Time
	)
	err := q.QueryRow(ctx, `select coalesce(unlink_requested_by::text, ''), unlink_requested_at from couples where id = $1`, coupleID).Scan(&req.by, &at)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, errAlreadyCut
	}
	if err != nil || at == nil {
		return nil, err
	}
	req.at = *at
	return &req, nil
}

// lockUnlink는 두 사람의 행을 잠그고 신청해 둔 연결 끊기를 읽는다. 신청, 취소, 동의, 정리가 모두 이 잠금을 먼저 얻어서 서로 엇갈리지 않는다.
func lockUnlink(ctx context.Context, tx pgx.Tx, coupleID string) (members []string, req *unlinkRequest, err error) {
	rows, err := tx.Query(ctx, `select id::text from users where couple_id = $1 order by id for update`, coupleID)
	if err != nil {
		return nil, nil, err
	}
	if members, err = pgx.CollectRows(rows, pgx.RowTo[string]); err != nil {
		return nil, nil, err
	}
	req, err = unlinkRequestOf(ctx, tx, coupleID)
	return members, req, err
}

// changeUnlink는 신청해 둔 것을 check로 본 뒤 by가 지금 신청한 것으로 적는다. by가 nil이면 신청을 지운다.
// check가 false를 돌려주면 그대로 둔다. 바꿨는지를 돌려준다.
func (a *Service) changeUnlink(ctx context.Context, coupleID string, by *string, check func(*unlinkRequest) (bool, error)) (bool, error) {
	tx, err := a.DB.Begin(ctx)
	if err != nil {
		return false, err
	}
	defer tx.Rollback(ctx)
	_, req, err := lockUnlink(ctx, tx, coupleID)
	if err != nil {
		return false, err
	}
	if ok, err := check(req); !ok || err != nil {
		return false, err
	}
	var at *time.Time
	if by != nil {
		now := a.Now()
		at = &now
	}
	if _, err := tx.Exec(ctx, `update couples set unlink_requested_by = $2, unlink_requested_at = $3 where id = $1`, coupleID, by, at); err != nil {
		return false, err
	}
	return true, tx.Commit(ctx)
}

// POST /api/couple/unlink — 연결 끊기를 신청하고 상대에게 알린다. 상대가 동의하면 바로, 동의하지 않아도 core.AccountGraceDays 뒤에 끊긴다.
func (a *Service) HandleRequestUnlink(w http.ResponseWriter, r *http.Request) error {
	ctx := r.Context()
	u := core.CurrentUser(r)
	partner, err := a.PartnerOf(ctx, u)
	if err != nil {
		return err
	}
	isNew, err := a.changeUnlink(ctx, *u.CoupleID, &u.ID, func(req *unlinkRequest) (bool, error) {
		switch {
		case req != nil && req.by == u.ID:
			return false, nil
		case req != nil:
			// 서로 엇갈려 신청한 것을 동의로 보면 묻지도 않고 지우게 된다.
			return false, httpx.Error(http.StatusConflict, partner.Nickname+"님이 먼저 연결 끊기를 신청했어요. 지금 끊으려면 동의해 주세요")
		case partner.LeavingOn != nil:
			leavingDay, err := core.ParseDay(*partner.LeavingOn)
			if err != nil {
				return false, err
			}
			return false, httpx.Error(http.StatusConflict, fmt.Sprintf("%s님이 탈퇴를 신청해서 %s에 연결도 끊겨요. 따로 신청하지 않아도 돼요", partner.Nickname, monthDay(leavingDay)))
		}
		if wait, ok := a.UnlinkLimiter.Allow(u.ID, a.Now()); !ok {
			return false, httpx.TooManyRequests(wait, "연결 끊기를 여러 번 신청하고 취소했어요. 잠시 뒤에 다시 해 주세요")
		}
		return true, nil
	})
	if err != nil {
		return err
	}
	if isNew {
		a.announceUnlink(u.ID)
	}
	return httpx.NoContent(w)
}

// DELETE /api/couple/unlink — 신청한 사람이 연결 끊기를 취소한다. 신청한 것이 없으면 그대로 둔다.
func (a *Service) HandleCancelUnlink(w http.ResponseWriter, r *http.Request) error {
	u := core.CurrentUser(r)
	isCanceled, err := a.changeUnlink(r.Context(), *u.CoupleID, nil, func(req *unlinkRequest) (bool, error) {
		if req != nil && req.by != u.ID {
			return false, httpx.Error(http.StatusForbidden, "신청한 사람만 취소할 수 있어요")
		}
		return req != nil, nil
	})
	if err != nil {
		return err
	}
	if isCanceled {
		a.announceUnlinkCancel(u.ID)
	}
	return httpx.NoContent(w)
}

// POST /api/couple/unlink/agree — 상대가 신청한 연결 끊기에 동의한다. 기다리지 않고 바로 둘의 기록을 지우고 연결을 끊는다.
func (a *Service) HandleAgreeUnlink(w http.ResponseWriter, r *http.Request) error {
	u := core.CurrentUser(r)
	req, err := a.cutLink(r.Context(), *u.CoupleID, func(req *unlinkRequest) error {
		if req == nil {
			return httpx.Error(http.StatusConflict, "상대가 연결 끊기를 취소했어요")
		}
		if req.by == u.ID {
			return httpx.Error(http.StatusForbidden, "내가 신청한 연결 끊기에는 상대만 동의할 수 있어요")
		}
		return nil
	})
	if err != nil {
		return err
	}
	// 받은 소식은 새 상대와 이어진 뒤에도 남아서, 이미 끊긴 상대의 소식은 푸시로만 알린다.
	a.Notifying.Go(func() {
		ctx, cancel := context.WithTimeout(context.Background(), 20*time.Second)
		defer cancel()
		a.NotifyUsers(ctx, []string{req.by}, coupleNote(u.Nickname+"님이 연결 끊기에 동의했어요", "연결이 끊기고 우리 둘의 기록이 지워졌어요."))
	})
	return httpx.NoContent(w)
}

// cutLink는 연결 끊기를 신청한 커플을 끊고 둘의 기록을 지운다. 두 계정은 남아서 둘 다 새 상대를 초대할 수 있다.
// 행을 잠근 뒤 check로 지금 끊어도 되는지 본다. 그새 신청을 취소했거나 다시 신청했을 수 있다.
func (a *Service) cutLink(ctx context.Context, coupleID string, check func(*unlinkRequest) error) (*unlinkRequest, error) {
	tx, err := a.DB.Begin(ctx)
	if err != nil {
		return nil, err
	}
	defer tx.Rollback(ctx)
	members, req, err := lockUnlink(ctx, tx, coupleID)
	if err != nil {
		return nil, err
	}
	if err := check(req); err != nil {
		return nil, err
	}
	files, err := a.DeleteCoupleRecords(ctx, tx, &coupleID, members, members)
	if err != nil {
		return nil, err
	}
	if err := tx.Commit(ctx); err != nil {
		return nil, err
	}
	a.RemoveCoupleFiles(files)
	// 두 사람이 열어 둔 화면은 아직 예전 커플의 변경 알림을 듣고 있다.
	a.Changes.Bump(coupleID, "", a.Now(), core.AreaMe)
	return req, nil
}

var errUnlinkNotDue = errors.New("아직 연결을 끊을 때가 아니다")

// CutDueLinks는 신청한 지 core.AccountGraceDays가 지난 커플의 연결을 끊는다.
func (a *Service) CutDueLinks(ctx context.Context) error {
	due := a.Now().Add(-core.AccountGraceDays * 24 * time.Hour)
	rows, err := a.DB.Query(ctx, `select id::text from couples where unlink_requested_at <= $1`, due)
	if err != nil {
		return err
	}
	ids, err := pgx.CollectRows(rows, pgx.RowTo[string])
	if err != nil {
		return err
	}
	var failed error
	for _, id := range ids {
		_, err := a.cutLink(ctx, id, func(req *unlinkRequest) error {
			if req == nil || req.at.After(due) {
				return errUnlinkNotDue
			}
			return nil
		})
		if err != nil && !errors.Is(err, errUnlinkNotDue) && !errors.Is(err, errAlreadyCut) {
			failed = errors.Join(failed, fmt.Errorf("couple %s: %w", id, err))
		}
	}
	return failed
}

// WarnUnlinking은 끊길 날이 leavingNoticeDays 안으로 다가온 것을 두 사람에게 한 번 알린다.
// 보냈다는 표시를 먼저 남겨서, 보내다가 서버가 다시 떠도 두 번 가지 않는다.
func (a *Service) WarnUnlinking(ctx context.Context) error {
	rows, err := a.DB.Query(ctx, `with warned as (
			update couples set unlink_warned_at = $1
			where unlink_requested_at <= $1::timestamptz - make_interval(days => $2)
				and unlink_requested_at > $1::timestamptz - make_interval(days => $3)
				and (unlink_warned_at is null or unlink_warned_at < unlink_requested_at)
			returning id, unlink_requested_by, unlink_requested_at)
		select u.id::text, coalesce(u.id = w.unlink_requested_by, false), w.unlink_requested_at from warned w join users u on u.couple_id = w.id`,
		a.Now(), core.AccountGraceDays-leavingNoticeDays, core.AccountGraceDays)
	if err != nil {
		return err
	}
	type warning struct {
		userID string
		isMine bool
		at     time.Time
	}
	warnings, err := pgx.CollectRows(rows, func(row pgx.CollectableRow) (warning, error) {
		var one warning
		return one, row.Scan(&one.userID, &one.isMine, &one.at)
	})
	if err != nil {
		return err
	}
	for _, one := range warnings {
		body := "우리 둘의 글과 사진, 일정이 모두 사라져요. 남기고 싶은 사진은 저장해 두세요."
		if one.isMine {
			body += " 마음이 바뀌었다면 그 전에 취소할 수 있어요."
		}
		daysLeft := int(unlinkDayOf(one.at).Sub(core.DayOf(a.Now())).Hours() / 24)
		a.NotifyUsersWithInbox(ctx, []string{one.userID}, coupleNote(fmt.Sprintf("%d일 뒤에 연결이 끊겨요", daysLeft), body))
	}
	return nil
}

func unlinkDayOf(requestedAt time.Time) core.Day {
	return core.DayOf(requestedAt.Add(core.AccountGraceDays * 24 * time.Hour))
}
