package main

import (
	"context"
	"errors"
	"net/http"
	"time"

	"github.com/jackc/pgx/v5"
)

type user struct {
	ID       string `json:"id"`
	Nickname string `json:"nickname"`
	// API 기준 경로다(예: /api/users/<id>/avatar?v=...). 이미지가 없으면 null.
	AvatarURL *string `json:"avatarUrl"`
	CoupleID  *string `json:"-"`
}

// avatarURLExpr는 이미지가 있을 때만 경로를 만든다. v에 밀리초를 넣어 이미지를 바꿀 때마다 주소가 달라지므로
// handleGetAvatar가 immutable 캐시를 걸 수 있다.
const avatarURLExpr = `case when avatar_updated_at is null then null
	else '/api/users/' || id || '/avatar?v=' || (extract(epoch from avatar_updated_at) * 1000)::bigint end`

const userCols = `id::text, nickname, couple_id::text, ` + avatarURLExpr

func scanUser(row pgx.Row) (user, error) {
	var u user
	err := row.Scan(&u.ID, &u.Nickname, &u.CoupleID, &u.AvatarURL)
	return u, err
}

func (a *app) getUser(ctx context.Context, id string) (user, error) {
	return scanUser(a.db.QueryRow(ctx, `select `+userCols+` from users where id = $1`, id))
}

func (a *app) partnerOf(ctx context.Context, u user) (user, error) {
	return scanUser(a.db.QueryRow(ctx, `select `+userCols+` from users where couple_id = $1 and id <> $2 limit 1`, u.CoupleID, u.ID))
}

type coupleInfo struct {
	StartedOn string `json:"startedOn"`
}

type passInfo struct {
	Granted int `json:"granted"`
	Used    int `json:"used"`
	Left    int `json:"left"`
}

type meResponse struct {
	User    user        `json:"user"`
	Partner *user       `json:"partner"`
	Couple  *coupleInfo `json:"couple"`
	Passes  *passInfo   `json:"passes"`
	// 화면이 오늘을 따로 계산하지 않게 서버가 한국 시간 기준 오늘을 알려 준다.
	Today string `json:"today"`
}

func (a *app) passesOf(ctx context.Context, q interface {
	QueryRow(context.Context, string, ...any) pgx.Row
}, userID string, startedOn day) (passInfo, error) {
	var used int
	if err := q.QueryRow(ctx, `select count(*) from entries where user_id = $1 and late`, userID).Scan(&used); err != nil {
		return passInfo{}, err
	}
	granted := passesGranted(startedOn, dayOf(a.now()))
	return passInfo{Granted: granted, Used: used, Left: max(granted-used, 0)}, nil
}

func (a *app) startedOn(ctx context.Context, coupleID string) (day, error) {
	var t time.Time
	err := a.db.QueryRow(ctx, `select started_on from couples where id = $1`, coupleID).Scan(&t)
	return t, err
}

// GET /api/me
func (a *app) handleMe(w http.ResponseWriter, r *http.Request) {
	ctx := r.Context()
	u := currentUser(r)
	res := meResponse{User: u, Today: formatDay(dayOf(a.now()))}
	if u.CoupleID != nil {
		partner, err := a.partnerOf(ctx, u)
		if err != nil && !errors.Is(err, pgx.ErrNoRows) {
			writeError(w, http.StatusInternalServerError, err.Error())
			return
		}
		if err == nil {
			res.Partner = &partner
		}
		started, err := a.startedOn(ctx, *u.CoupleID)
		if err != nil {
			writeError(w, http.StatusInternalServerError, err.Error())
			return
		}
		passes, err := a.passesOf(ctx, a.db, u.ID, started)
		if err != nil {
			writeError(w, http.StatusInternalServerError, err.Error())
			return
		}
		res.Couple = &coupleInfo{StartedOn: formatDay(started)}
		res.Passes = &passes
	}
	writeJSON(w, http.StatusOK, res)
}

// PATCH /api/me — 지금은 닉네임만 바꾼다.
func (a *app) handleUpdateMe(w http.ResponseWriter, r *http.Request) {
	var body struct {
		Nickname string `json:"nickname"`
	}
	if err := readJSON(r, &body, 1<<10); err != nil {
		writeError(w, http.StatusBadRequest, "요청을 읽지 못했습니다")
		return
	}
	nickname, err := cleanBody(body.Nickname, 20)
	if err != nil {
		writeError(w, http.StatusBadRequest, "닉네임은 "+err.Error())
		return
	}
	u, err := scanUser(a.db.QueryRow(r.Context(), `update users set nickname = $2 where id = $1 returning `+userCols, currentUser(r).ID, nickname))
	if err != nil {
		writeError(w, http.StatusInternalServerError, err.Error())
		return
	}
	writeJSON(w, http.StatusOK, u)
}
