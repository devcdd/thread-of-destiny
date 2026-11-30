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
	// #rrggbb. 고르지 않았으면 null이다.
	Color    *string `json:"color"`
	CoupleID *string `json:"-"`
}

// avatarURLExpr는 이미지가 있을 때만 경로를 만든다. v에 밀리초를 넣어 이미지를 바꿀 때마다 주소가 달라지므로
// handleGetAvatar가 immutable 캐시를 걸 수 있다.
const avatarURLExpr = `case when avatar_updated_at is null then null
	else '/api/users/' || id || '/avatar?v=' || (extract(epoch from avatar_updated_at) * 1000)::bigint end`

const userCols = `id::text, nickname, color, couple_id::text, ` + avatarURLExpr

func scanUser(row pgx.Row) (user, error) {
	var u user
	err := row.Scan(&u.ID, &u.Nickname, &u.Color, &u.CoupleID, &u.AvatarURL)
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
	// 내가 아직 답하지 않은 우리 이거 정하자 질문 수
	WaitingQuestions int `json:"waitingQuestions"`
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
		waiting, err := a.waitingQuestions(ctx, u)
		if err != nil {
			writeError(w, http.StatusInternalServerError, err.Error())
			return
		}
		res.Couple = &coupleInfo{StartedOn: formatDay(started)}
		res.Passes = &passes
		res.WaitingQuestions = waiting
	}
	writeJSON(w, http.StatusOK, res)
}

// PATCH /api/me — 보낸 필드만 바꾼다. color를 빈 문자열로 보내면 기본 색으로 돌아간다.
func (a *app) handleUpdateMe(w http.ResponseWriter, r *http.Request) {
	var body struct {
		Nickname *string `json:"nickname"`
		Color    *string `json:"color"`
	}
	if err := readJSON(r, &body, 1<<10); err != nil {
		writeError(w, http.StatusBadRequest, "요청을 읽지 못했습니다")
		return
	}
	u := currentUser(r)
	nickname := u.Nickname
	if body.Nickname != nil {
		cleaned, err := cleanBody(*body.Nickname, 20)
		if err != nil {
			writeError(w, http.StatusBadRequest, "닉네임은 "+err.Error())
			return
		}
		nickname = cleaned
	}
	color := u.Color
	if body.Color != nil {
		cleaned, err := cleanColor(*body.Color)
		if err != nil {
			writeError(w, http.StatusBadRequest, err.Error())
			return
		}
		color = cleaned
	}
	u, err := scanUser(a.db.QueryRow(r.Context(), `update users set nickname = $2, color = $3 where id = $1 returning `+userCols, u.ID, nickname, color))
	if err != nil {
		writeError(w, http.StatusInternalServerError, err.Error())
		return
	}
	writeJSON(w, http.StatusOK, u)
}

// DELETE /api/me — 연결 끊기(회원 탈퇴). 나를 지우고, 커플이었으면 두 사람이 함께 쌓은 글, 댓글, 사진, 질문도 지운다.
// 상대 계정은 남기고 연결만 풀어서(couples를 지우면 users.couple_id가 비워진다) 새 사람을 초대할 수 있게 한다.
func (a *app) handleDeleteMe(w http.ResponseWriter, r *http.Request) {
	ctx := r.Context()
	u := currentUser(r)
	tx, err := a.db.Begin(ctx)
	if err != nil {
		writeError(w, http.StatusInternalServerError, err.Error())
		return
	}
	defer tx.Rollback(ctx)

	owners := []string{u.ID}
	if u.CoupleID != nil {
		rows, err := tx.Query(ctx, `select id::text from users where couple_id = $1 and id <> $2 for update`, *u.CoupleID, u.ID)
		if err != nil {
			writeError(w, http.StatusInternalServerError, err.Error())
			return
		}
		partners, err := pgx.CollectRows(rows, pgx.RowTo[string])
		if err != nil {
			writeError(w, http.StatusInternalServerError, err.Error())
			return
		}
		owners = append(owners, partners...)
	}
	// 사진 파일은 DB 밖에 있어서, 지울 사진 id를 먼저 모아 두고 커밋한 뒤에 파일을 지운다.
	rows, err := tx.Query(ctx, `select p.id::text from entry_photos p join entries e on e.id = p.entry_id where e.user_id = any($1::uuid[])`, owners)
	if err != nil {
		writeError(w, http.StatusInternalServerError, err.Error())
		return
	}
	photoIDs, err := pgx.CollectRows(rows, pgx.RowTo[string])
	if err != nil {
		writeError(w, http.StatusInternalServerError, err.Error())
		return
	}
	steps := []struct {
		sql  string
		args []any
	}{
		{`delete from entries where user_id = any($1::uuid[])`, []any{owners}},
		{`delete from couples where id = $1`, []any{u.CoupleID}},
		{`delete from users where id = $1`, []any{u.ID}},
	}
	for _, step := range steps {
		if _, err := tx.Exec(ctx, step.sql, step.args...); err != nil {
			writeError(w, http.StatusInternalServerError, err.Error())
			return
		}
	}
	if err := tx.Commit(ctx); err != nil {
		writeError(w, http.StatusInternalServerError, err.Error())
		return
	}
	for _, id := range photoIDs {
		a.removePhotoFiles(id)
	}
	w.WriteHeader(http.StatusNoContent)
}
