package main

import (
	"context"
	"crypto/rand"
	"errors"
	"fmt"
	"html/template"
	"net/http"
	"strings"
	"time"

	"github.com/jackc/pgx/v5"
)

const inviteTTL = time.Hour

// 헷갈리기 쉬운 0, O, 1, I, L을 뺀 글자. 소리 내어 불러 줘도 틀리지 않게 한다.
const inviteAlphabet = "23456789ABCDEFGHJKMNPQRSTUVWXYZ"

func newInviteCode() (string, error) {
	raw := make([]byte, 10)
	if _, err := rand.Read(raw); err != nil {
		return "", err
	}
	var b strings.Builder
	for _, v := range raw {
		b.WriteByte(inviteAlphabet[int(v)%len(inviteAlphabet)])
	}
	return b.String(), nil
}

func normalizeInviteCode(code string) string { return strings.ToUpper(strings.TrimSpace(code)) }

type inviteStatus string

const (
	inviteValid   inviteStatus = "valid"
	inviteExpired inviteStatus = "expired"
	inviteUsed    inviteStatus = "used"
)

func inviteStatusOf(expiresAt time.Time, usedAt *time.Time, now time.Time) inviteStatus {
	switch {
	case usedAt != nil:
		return inviteUsed
	case !now.Before(expiresAt):
		return inviteExpired
	}
	return inviteValid
}

type inviteResponse struct {
	Code      string       `json:"code"`
	Inviter   user         `json:"inviter"`
	ExpiresAt time.Time    `json:"expiresAt"`
	Status    inviteStatus `json:"status"`
	StartedOn string       `json:"startedOn,omitempty"`
}

// POST /api/invites — 상대가 없는 사람이 사귄 날을 골라 초대 코드를 만든다. 전에 만든 쓰지 않은 코드는 지운다.
func (a *app) handleCreateInvite(w http.ResponseWriter, r *http.Request) {
	ctx := r.Context()
	u := currentUser(r)
	var body struct {
		StartedOn string `json:"startedOn"`
	}
	if err := readJSON(r, &body, 1<<10); err != nil || body.StartedOn == "" {
		writeError(w, http.StatusBadRequest, "사귄 날을 골라 주세요")
		return
	}
	startedOn, err := parseDay(body.StartedOn)
	if err != nil {
		writeError(w, http.StatusBadRequest, err.Error())
		return
	}
	if err := checkStartedOn(startedOn, dayOf(a.now())); err != nil {
		writeError(w, http.StatusBadRequest, err.Error())
		return
	}
	if u.CoupleID != nil {
		writeError(w, http.StatusConflict, "이미 상대와 연결되어 있어요")
		return
	}
	if strings.TrimSpace(u.Nickname) == "" {
		writeError(w, http.StatusBadRequest, "닉네임을 먼저 정해 주세요")
		return
	}
	code, err := newInviteCode()
	if err != nil {
		a.internalError(w, r, err)
		return
	}
	expires := a.now().Add(inviteTTL)
	if _, err := a.db.Exec(ctx, `delete from invites where inviter_id = $1 and used_at is null`, u.ID); err != nil {
		a.internalError(w, r, err)
		return
	}
	if _, err := a.db.Exec(ctx, `insert into invites (code, inviter_id, expires_at, started_on) values ($1, $2, $3, $4)`,
		code, u.ID, expires, startedOn); err != nil {
		a.internalError(w, r, err)
		return
	}
	writeJSON(w, http.StatusCreated, inviteResponse{
		Code: code, Inviter: u, ExpiresAt: expires, Status: inviteValid, StartedOn: formatDay(startedOn),
	})
}

// GET /api/invites/mine — 내가 만든 초대 중 아직 쓸 수 있는 것. 없으면 invite가 null이다.
// 링크를 보낸 뒤 화면이 새로 불러와져도 같은 링크를 다시 보여 주려고 둔다. 새로 만들면 보낸 링크가 지워지기 때문이다.
func (a *app) handleGetMyInvite(w http.ResponseWriter, r *http.Request) {
	ctx := r.Context()
	var code string
	err := a.db.QueryRow(ctx, `select code from invites where inviter_id = $1 and used_at is null and expires_at > $2
		order by expires_at desc limit 1`, currentUser(r).ID, a.now()).Scan(&code)
	if errors.Is(err, pgx.ErrNoRows) {
		writeJSON(w, http.StatusOK, map[string]any{"invite": nil})
		return
	}
	if err != nil {
		a.internalError(w, r, err)
		return
	}
	res, err := a.loadInvite(ctx, code)
	if err != nil {
		a.internalError(w, r, err)
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"invite": res})
}

func (a *app) loadInvite(ctx context.Context, code string) (inviteResponse, error) {
	var (
		res       inviteResponse
		usedAt    *time.Time
		id        string
		startedOn *time.Time
	)
	err := a.db.QueryRow(ctx, `select code, inviter_id::text, expires_at, used_at, started_on from invites where code = $1`, normalizeInviteCode(code)).
		Scan(&res.Code, &id, &res.ExpiresAt, &usedAt, &startedOn)
	if err != nil {
		return res, err
	}
	if startedOn != nil {
		res.StartedOn = formatDay(*startedOn)
	}
	if res.Inviter, err = a.getUser(ctx, id); err != nil {
		return res, err
	}
	res.Status = inviteStatusOf(res.ExpiresAt, usedAt, a.now())
	return res, nil
}

// 로그인 없이 여는 초대 화면에 줄 초대한 사람 정보. 링크만 있으면 누구나 보므로 이름과 사진, 색만 준다.
type publicInviter struct {
	Nickname  string  `json:"nickname"`
	AvatarURL *string `json:"avatarUrl"`
	Color     *string `json:"color"`
}

// publicInvite는 GET /api/invites/{code}의 응답이다. 쓸 수 없는 초대(만료, 사용됨)는 status만 준다.
type publicInvite struct {
	Status    inviteStatus   `json:"status"`
	Code      string         `json:"code,omitempty"`
	Inviter   *publicInviter `json:"inviter,omitempty"`
	ExpiresAt *time.Time     `json:"expiresAt,omitempty"`
	StartedOn string         `json:"startedOn,omitempty"`
	// 로그인한 채로 열었을 때만 있다. 내가 만든 초대면 true다.
	Mine *bool `json:"mine,omitempty"`
}

func publicInviteOf(res inviteResponse, viewerID string) publicInvite {
	if res.Status != inviteValid {
		return publicInvite{Status: res.Status}
	}
	out := publicInvite{
		Status:    res.Status,
		Code:      res.Code,
		Inviter:   &publicInviter{Nickname: res.Inviter.Nickname, AvatarURL: res.Inviter.AvatarURL, Color: res.Inviter.Color},
		ExpiresAt: &res.ExpiresAt,
		StartedOn: res.StartedOn,
	}
	if viewerID != "" {
		mine := viewerID == res.Inviter.ID
		out.Mine = &mine
	}
	return out
}

// optionalUserID는 Authorization 헤더가 있고 유효한 access token이면 그 사용자 id를, 아니면 빈 문자열을 돌려준다.
func (a *app) optionalUserID(r *http.Request) string {
	token, err := bearerToken(r.Header.Get("Authorization"))
	if err != nil {
		return ""
	}
	claims, err := a.parseServerToken(token, "access")
	if err != nil {
		return ""
	}
	return claims.Subject
}

// GET /api/invites/{code} — 로그인 없이 연다. 받은 사람이 누가 보냈는지 보고 맞는지 고른다.
func (a *app) handleGetInvite(w http.ResponseWriter, r *http.Request) {
	res, err := a.loadInvite(r.Context(), r.PathValue("code"))
	if errors.Is(err, pgx.ErrNoRows) {
		writeError(w, http.StatusNotFound, "초대를 찾지 못했어요. 주소를 다시 확인해 주세요")
		return
	}
	if err != nil {
		a.internalError(w, r, err)
		return
	}
	writeJSON(w, http.StatusOK, publicInviteOf(res, a.optionalUserID(r)))
}

// POST /api/invites/{code}/accept — 받은 사람이 로그인하고 닉네임을 정한 뒤 두 사람을 커플로 잇는다.
func (a *app) handleAcceptInvite(w http.ResponseWriter, r *http.Request) {
	ctx := r.Context()
	u := currentUser(r)
	if strings.TrimSpace(u.Nickname) == "" {
		writeError(w, http.StatusBadRequest, "닉네임을 먼저 정해 주세요")
		return
	}
	tx, err := a.db.Begin(ctx)
	if err != nil {
		a.internalError(w, r, err)
		return
	}
	defer tx.Rollback(ctx)

	var (
		inviterID string
		expiresAt time.Time
		usedAt    *time.Time
		startedOn *time.Time
	)
	// 같은 초대를 두 사람이 동시에 받아도 한 번만 쓰이게 잠근다.
	err = tx.QueryRow(ctx, `select inviter_id::text, expires_at, used_at, started_on from invites where code = $1 for update`, normalizeInviteCode(r.PathValue("code"))).
		Scan(&inviterID, &expiresAt, &usedAt, &startedOn)
	if errors.Is(err, pgx.ErrNoRows) {
		writeError(w, http.StatusNotFound, "초대를 찾지 못했어요")
		return
	}
	if err != nil {
		a.internalError(w, r, err)
		return
	}
	switch inviteStatusOf(expiresAt, usedAt, a.now()) {
	case inviteUsed:
		writeError(w, http.StatusConflict, "이미 쓰인 초대예요. 새 초대를 받아 주세요")
		return
	case inviteExpired:
		writeError(w, http.StatusGone, "초대가 만료됐어요. 1시간 안에 열어야 해요. 새 초대를 받아 주세요")
		return
	}
	if inviterID == u.ID {
		writeError(w, http.StatusBadRequest, "내가 보낸 초대는 받을 수 없어요. 상대에게 보내 주세요")
		return
	}
	// 두 사람 모두 아직 상대가 없는지 행을 잠그고 확인한다.
	rows, err := tx.Query(ctx, `select id::text, couple_id is not null from users where id::text in ($1, $2) for update`, inviterID, u.ID)
	if err != nil {
		a.internalError(w, r, err)
		return
	}
	taken := map[string]bool{}
	for rows.Next() {
		var (
			id      string
			coupled bool
		)
		if err := rows.Scan(&id, &coupled); err != nil {
			rows.Close()
			a.internalError(w, r, err)
			return
		}
		taken[id] = coupled
	}
	rows.Close()
	if taken[u.ID] {
		writeError(w, http.StatusConflict, "이미 다른 사람과 연결되어 있어요")
		return
	}
	if taken[inviterID] {
		writeError(w, http.StatusConflict, "초대한 사람이 이미 다른 사람과 연결되었어요")
		return
	}

	var coupleID string
	// 지난 날짜 이용권이 사귄 날이 든 달부터 쌓인다. 사귄 날 없이 만든 예전 초대는 연결한 날로 둔다.
	started := dayOf(a.now())
	if startedOn != nil {
		started = *startedOn
	}
	if err := tx.QueryRow(ctx, `insert into couples (started_on) values ($1) returning id::text`, started).Scan(&coupleID); err != nil {
		a.internalError(w, r, err)
		return
	}
	// 예전 상대가 탈퇴했다는 안내는 새 상대와 이어지면 더 보이지 않게 지운다.
	if _, err := tx.Exec(ctx, `update users set couple_id = $1, partner_left_on = null where id::text in ($2, $3)`, coupleID, inviterID, u.ID); err != nil {
		a.internalError(w, r, err)
		return
	}
	if _, err := tx.Exec(ctx, `update invites set used_at = now(), used_by = $2 where code = $1`, normalizeInviteCode(r.PathValue("code")), u.ID); err != nil {
		a.internalError(w, r, err)
		return
	}
	if err := tx.Commit(ctx); err != nil {
		a.internalError(w, r, err)
		return
	}
	w.WriteHeader(http.StatusNoContent)
}

// 링크 미리보기를 가져가는 봇은 자바스크립트를 실행하지 않는다. 초대 주소만 서버가 메타 태그를 채운 HTML을 준다.
var inviteCardTemplate = template.Must(template.New("card").Parse(`<!doctype html>
<html lang="ko">
<head>
<meta charset="utf-8">
<title>{{.Title}}</title>
<meta name="description" content="{{.Description}}">
<meta property="og:type" content="website">
<meta property="og:site_name" content="운명의 실">
<meta property="og:title" content="{{.Title}}">
<meta property="og:description" content="{{.Description}}">
<meta property="og:image" content="{{.Image}}">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:url" content="{{.URL}}">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="{{.Title}}">
<meta name="twitter:description" content="{{.Description}}">
<meta name="twitter:image" content="{{.Image}}">
<meta name="twitter:image:alt" content="편지지 위 붉은 실 하트와 운명의 실 손글씨">
</head>
<body><a href="{{.URL}}">{{.Title}}</a></body>
</html>
`))

// publicOrigin은 링크 카드에 넣을 절대 주소다. PUBLIC_ORIGIN이 없으면 앞단 nginx가 넘겨준 헤더로 만든다.
func (a *app) publicOrigin(r *http.Request) string {
	if a.cfg.PublicOrigin != "" {
		return strings.TrimRight(a.cfg.PublicOrigin, "/")
	}
	scheme := r.Header.Get("X-Forwarded-Proto")
	if scheme == "" {
		scheme = "http"
	}
	host := r.Header.Get("X-Forwarded-Host")
	if host == "" {
		host = r.Host
	}
	return scheme + "://" + host
}

// GET /api/og/invite?code= — 웹 nginx가 링크 미리보기 봇이 /invite를 열 때만 이리로 넘긴다.
func (a *app) handleInviteCard(w http.ResponseWriter, r *http.Request) {
	origin := a.publicOrigin(r)
	code := normalizeInviteCode(r.URL.Query().Get("code"))
	card := struct{ Title, Description, Image, URL string }{
		Title:       "운명의 실에 초대받았어요",
		Description: "같이 있지 않아도 우리는 연결되어 있어. 초대는 1시간 동안 열려 있어요.",
		Image:       origin + "/og-image.png",
		URL:         origin + "/invite?code=" + code,
	}
	if res, err := a.loadInvite(r.Context(), code); err == nil {
		// 쓸 수 없는 초대는 링크가 퍼져도 초대한 사람을 알 수 없게 이름을 넣지 않는다.
		if res.Status == inviteValid {
			card.Title = fmt.Sprintf("%s님이 운명의 실로 초대했어요", res.Inviter.Nickname)
		} else {
			card.Description = "이 초대는 이미 쓰였거나 만료됐어요. 새 초대를 받아 주세요."
		}
	}
	w.Header().Set("Content-Type", "text/html; charset=utf-8")
	w.Header().Set("Cache-Control", "no-store")
	_ = inviteCardTemplate.Execute(w, card)
}
