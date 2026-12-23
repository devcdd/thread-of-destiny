package core

import (
	"context"
	"fmt"
	"net/http"
	"time"

	"thread-of-destiny/server/internal/httpx"
)

const (
	// SuperPokesMax는 슈퍼 찌르기 한 번에 담을 수 있는 최대 횟수다. 화면의 SUPER_POKE_MAX와 맞춘다.
	SuperPokesMax = 1000
	// 오늘 슈퍼 찌르기를 다 쓴 뒤 한 번 더 보내려고 사는 초기화권 값. 몇 장이든 살 수 있다.
	SuperPokeResetPrice = 200
)

type ReceivedSuperPoke struct {
	ID        string    `json:"id"`
	Count     int       `json:"count"`
	CreatedAt time.Time `json:"createdAt"`
}

// superPokesLeft는 오늘 더 보낼 수 있는 슈퍼 찌르기 수다. 무료 1회에 오늘 산 초기화권 수를 더하고 오늘 보낸 수를 뺀다.
func superPokesLeft(ctx context.Context, q Queryer, userID string, today Day) (left, sent int, err error) {
	var resets int
	err = q.QueryRow(ctx, `select (select count(*) from super_pokes where from_user_id = $1 and day = $2),
		(select count(*) from super_poke_resets where user_id = $1 and day = $2)`, userID, today).Scan(&sent, &resets)
	return max(0, 1+resets-sent), sent, err
}

// GET /api/couple/super-poke — 오늘 더 보낼 수 있는 슈퍼 찌르기 수와, 받았지만 아직 화면에서 알리지 않은 슈퍼 찌르기.
func (a *App) HandleGetSuperPoke(w http.ResponseWriter, r *http.Request) error {
	u := CurrentUser(r)
	left, _, err := superPokesLeft(r.Context(), a.DB, u.ID, DayOf(a.Now()))
	if err != nil {
		return err
	}
	unseen, err := a.unseenSuperPokes(r.Context(), u)
	if err != nil {
		return err
	}
	return httpx.WriteJSON(w, http.StatusOK, map[string]any{"left": left, "resetPrice": SuperPokeResetPrice, "unseen": unseen})
}

// unseenSuperPokes는 지금 상대가 보낸 것만 돌려준다. 커플을 다시 맺었으면 예전 상대가 보낸 것은 알리지 않고, 살금살금 모드로 보낸 것도 뺀다.
func (a *App) unseenSuperPokes(ctx context.Context, u User) ([]ReceivedSuperPoke, error) {
	rows, err := a.DB.Query(ctx, `select s.id::text, s.count, s.created_at from super_pokes s join users f on f.id = s.from_user_id
		where s.to_user_id = $1 and s.seen_at is null and not s.quiet and f.couple_id = $2 order by s.created_at limit 50`, u.ID, *u.CoupleID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := []ReceivedSuperPoke{}
	for rows.Next() {
		var p ReceivedSuperPoke
		if err := rows.Scan(&p.ID, &p.Count, &p.CreatedAt); err != nil {
			return nil, err
		}
		out = append(out, p)
	}
	return out, rows.Err()
}

// POST /api/couple/super-poke — 오늘 남은 슈퍼 찌르기 하나를 써서 상대를 count번 한꺼번에 찌른다.
func (a *App) HandleSuperPoke(w http.ResponseWriter, r *http.Request) error {
	var body struct {
		Count int `json:"count"`
	}
	if err := httpx.ReadJSON(r, &body, 1<<10); err != nil || body.Count < 1 || body.Count > SuperPokesMax {
		return httpx.Error(http.StatusBadRequest, "찌른 횟수가 올바르지 않아요")
	}
	left, err := a.SuperPokePartner(r.Context(), CurrentUser(r), body.Count)
	if err != nil {
		return err
	}
	return httpx.WriteJSON(w, http.StatusOK, map[string]int{"left": left})
}

var errNoSuperPokeLeft = httpx.Error(http.StatusConflict, "오늘 슈퍼 찌르기를 다 썼어요. 초기화권을 사면 한 번 더 할 수 있어요")

// SuperPokePartner는 오늘 남은 슈퍼 찌르기가 있으면 하나를 써서 남기고 상대에게 알린다. left는 보낸 뒤 오늘 남은 수다.
func (a *App) SuperPokePartner(ctx context.Context, u User, count int) (left int, err error) {
	today := DayOf(a.Now())
	tx, err := a.DB.Begin(ctx)
	if err != nil {
		return 0, err
	}
	defer tx.Rollback(ctx)
	// 두 번 눌러 하나 남은 슈퍼 찌르기를 두 번 쓰지 않게 사용자 행을 잠근다.
	if err := LockUser(ctx, tx, u.ID); err != nil {
		return 0, err
	}
	left, sent, err := superPokesLeft(ctx, tx, u.ID, today)
	if err != nil {
		return 0, err
	}
	if left == 0 {
		return 0, errNoSuperPokeLeft
	}
	tag, err := tx.Exec(ctx, `with poked as (
			insert into super_pokes (from_user_id, to_user_id, day, round, count, quiet)
			select me.id, p.id, $3, $5, $2, me.quiet_mode from users me join users p on p.couple_id = $4 and p.id <> me.id where me.id = $1
			returning count
		)
		insert into poke_totals (user_id, couple_id, total) select $1, $4, count from poked
		on conflict (user_id, couple_id) do update set total = poke_totals.total + excluded.total`,
		u.ID, count, today, *u.CoupleID, sent+1)
	if err != nil {
		return 0, err
	}
	if tag.RowsAffected() == 0 {
		return 0, httpx.Error(http.StatusConflict, "찌를 상대가 없어요")
	}
	if err := tx.Commit(ctx); err != nil {
		return 0, err
	}
	a.NotifyPartner(u, PushNote{Kind: PushPoke, Body: superPokeMessage(u.Nickname, count), Path: "/", Thread: "poke",
		Merge: &InboxMerge{Key: "super-poke", Count: count, Body: func(total int) string { return superPokeMessage(u.Nickname, total) }}})
	return left - 1, nil
}

// superPokeMessage는 웹 SuperPokeWatcher 토스트와 같은 문장을 만든다.
func superPokeMessage(name string, count int) string {
	return fmt.Sprintf("%s님이 슈퍼 찌르기로 %s번 찔렀어요!", name, GroupDigits(count))
}

// POST /api/couple/super-poke/reset — 오늘 슈퍼 찌르기를 다 썼을 때 실타래로 초기화권을 사서 한 번 더 할 수 있게 한다.
func (a *App) HandleBuySuperPokeReset(w http.ResponseWriter, r *http.Request) error {
	ctx := r.Context()
	u := CurrentUser(r)
	today := DayOf(a.Now())
	tx, err := a.DB.Begin(ctx)
	if err != nil {
		return err
	}
	defer tx.Rollback(ctx)
	if err := LockUser(ctx, tx, u.ID); err != nil {
		return err
	}
	// 남은 것이 있는데 사면 실타래만 빠지고 쓸 일이 없어서 막는다.
	if left, _, err := superPokesLeft(ctx, tx, u.ID, today); err != nil {
		return err
	} else if left > 0 {
		return httpx.Error(http.StatusConflict, "아직 오늘 슈퍼 찌르기가 남아 있어요")
	}
	points, err := PointsFor(ctx, tx, u.ID, SuperPokeResetPrice)
	if err != nil {
		return err
	}
	if _, err := tx.Exec(ctx, `insert into super_poke_resets (user_id, day, price) values ($1, $2, $3)`, u.ID, today, SuperPokeResetPrice); err != nil {
		return err
	}
	if err := tx.Commit(ctx); err != nil {
		return err
	}
	return httpx.WriteJSON(w, http.StatusOK, map[string]int{"left": 1, "points": points - SuperPokeResetPrice})
}

// POST /api/couple/super-poke/seen — 앱을 열어 화면에서 알린 슈퍼 찌르기를 표시한다. 표시하지 않은 것은 다음에 열 때 다시 알린다.
func (a *App) HandleSeeSuperPokes(w http.ResponseWriter, r *http.Request) error {
	var body struct {
		IDs []string `json:"ids"`
	}
	if err := httpx.ReadJSON(r, &body, 4<<10); err != nil || len(body.IDs) == 0 || len(body.IDs) > 50 {
		return httpx.Error(http.StatusBadRequest, "표시할 슈퍼 찌르기가 올바르지 않아요")
	}
	if _, err := a.DB.Exec(r.Context(), `update super_pokes set seen_at = now() where to_user_id = $1 and seen_at is null and id::text = any($2)`,
		CurrentUser(r).ID, body.IDs); err != nil {
		return err
	}
	return httpx.NoContent(w)
}
