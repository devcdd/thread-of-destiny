package account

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

	"thread-of-destiny/server/internal/core"
	"thread-of-destiny/server/internal/httpx"
)

// 받은 사람이 앱을 깔고 로그인하는 시간까지 여기에 들어간다.
const inviteTTL = 24 * time.Hour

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
	inviteValid    inviteStatus = "valid"
	inviteExpired  inviteStatus = "expired"
	inviteUsed     inviteStatus = "used"
	inviteReplaced inviteStatus = "replaced"
)

func inviteStatusOf(expiresAt time.Time, usedAt, replacedAt *time.Time, now time.Time) inviteStatus {
	switch {
	case usedAt != nil:
		return inviteUsed
	case replacedAt != nil:
		return inviteReplaced
	case !now.Before(expiresAt):
		return inviteExpired
	}
	return inviteValid
}

type inviteResponse struct {
	Code      string       `json:"code"`
	Inviter   core.User    `json:"inviter"`
	ExpiresAt time.Time    `json:"expiresAt"`
	Status    inviteStatus `json:"status"`
	StartedOn string       `json:"startedOn,omitempty"`
}

// POST /api/invites — 상대가 없는 사람이 사귄 날을 골라 초대 코드를 만든다. 전에 만든 쓰지 않은 코드는 못 쓰게 된다.
func (a *Service) HandleCreateInvite(w http.ResponseWriter, r *http.Request) error {
	ctx := r.Context()
	u := core.CurrentUser(r)
	var body struct {
		StartedOn string `json:"startedOn"`
	}
	if err := httpx.ReadJSON(r, &body, 1<<10); err != nil || body.StartedOn == "" {
		return httpx.Error(http.StatusBadRequest, "사귄 날을 골라 주세요")
	}
	startedOn, err := core.ParseDay(body.StartedOn)
	if err != nil {
		return httpx.BadRequest(err)
	}
	if err := core.CheckStartedOn(startedOn, core.DayOf(a.Now())); err != nil {
		return httpx.BadRequest(err)
	}
	if u.CoupleID != nil {
		return httpx.Error(http.StatusConflict, "이미 상대와 연결되어 있어요")
	}
	if strings.TrimSpace(u.Nickname) == "" {
		return httpx.Error(http.StatusBadRequest, "닉네임을 먼저 정해 주세요")
	}
	code, err := newInviteCode()
	if err != nil {
		return err
	}
	now := a.Now()
	expires := now.Add(inviteTTL)
	// replaced_at을 모르는 예전 서버로 되돌려도 못 쓰게 유효 시간도 같이 끝낸다.
	if _, err := a.DB.Exec(ctx, `
		with replaced as (
			update invites set replaced_at = $5, expires_at = least(expires_at, $5) where inviter_id = $2 and used_at is null and replaced_at is null
		)
		insert into invites (code, inviter_id, expires_at, started_on) values ($1, $2, $3, $4)`,
		code, u.ID, expires, startedOn, now); err != nil {
		return err
	}
	return httpx.WriteJSON(w, http.StatusCreated, inviteResponse{
		Code: code, Inviter: u, ExpiresAt: expires, Status: inviteValid, StartedOn: core.FormatDay(startedOn),
	})
}

// GET /api/invites/mine — 내가 마지막으로 만든 쓰지 않은 초대. 없으면 invite가 null이다.
// 링크를 보낸 뒤 화면이 새로 불러와져도 같은 링크를 다시 보여 주려고 둔다. 새로 만들면 보낸 링크를 못 쓰게 되기 때문이다.
// 만료된 초대도 준다. 화면이 그때 고른 사귄 날을 채워 두고 새 링크를 만들게 한다.
func (a *Service) HandleGetMyInvite(w http.ResponseWriter, r *http.Request) error {
	ctx := r.Context()
	var code string
	err := a.DB.QueryRow(ctx, `select code from invites where inviter_id = $1 and used_at is null and replaced_at is null
		order by created_at desc limit 1`, core.CurrentUser(r).ID).Scan(&code)
	if errors.Is(err, pgx.ErrNoRows) {
		return httpx.WriteJSON(w, http.StatusOK, map[string]any{"invite": nil})
	}
	if err != nil {
		return err
	}
	res, err := a.loadInvite(ctx, code)
	if err != nil {
		return err
	}
	return httpx.WriteJSON(w, http.StatusOK, map[string]any{"invite": res})
}

func (a *Service) loadInvite(ctx context.Context, code string) (inviteResponse, error) {
	var (
		res                inviteResponse
		usedAt, replacedAt *time.Time
		id                 string
		startedOn          *time.Time
	)
	err := a.DB.QueryRow(ctx, `select code, inviter_id::text, expires_at, used_at, replaced_at, started_on from invites where code = $1`, normalizeInviteCode(code)).
		Scan(&res.Code, &id, &res.ExpiresAt, &usedAt, &replacedAt, &startedOn)
	if err != nil {
		return res, err
	}
	if startedOn != nil {
		res.StartedOn = core.FormatDay(*startedOn)
	}
	if res.Inviter, err = a.GetUser(ctx, id); err != nil {
		return res, err
	}
	res.Status = inviteStatusOf(res.ExpiresAt, usedAt, replacedAt, a.Now())
	return res, nil
}

// 로그인 없이 여는 초대 화면에 줄 초대한 사람 정보. 링크만 있으면 누구나 보므로 이름과 사진, 색만 준다.
type publicInviter struct {
	Nickname  string  `json:"nickname"`
	AvatarURL *string `json:"avatarUrl"`
	Color     *string `json:"color"`
}

// publicInvite는 GET /api/invites/{code}의 응답이다. 쓸 수 없는 초대(만료, 사용됨, 새 링크로 바뀜)는 status만 준다.
type publicInvite struct {
	Status    inviteStatus   `json:"status"`
	Code      string         `json:"code,omitempty"`
	Inviter   *publicInviter `json:"inviter,omitempty"`
	ExpiresAt *time.Time     `json:"expiresAt,omitempty"`
	StartedOn string         `json:"startedOn,omitempty"`
	// 로그인한 채로 열었을 때만 있다. 내가 만든 초대면 true다.
	Mine *bool `json:"mine,omitempty"`
	// 초대한 사람이 지금 내 상대거나, 내가 만든 초대인데 이미 이어져 있으면 true다. 쓸 수 없는 초대에도 붙는다.
	Linked bool `json:"linked,omitempty"`
}

// viewer는 로그인하지 않았으면 nil이다.
func publicInviteOf(res inviteResponse, viewer *core.User) publicInvite {
	out := publicInvite{Status: res.Status, Linked: viewer != nil && isSameCouple(*viewer, res.Inviter)}
	if res.Status != inviteValid {
		return out
	}
	out.Code = res.Code
	out.Inviter = &publicInviter{Nickname: res.Inviter.Nickname, AvatarURL: res.Inviter.AvatarURL, Color: res.Inviter.Color}
	out.ExpiresAt = &res.ExpiresAt
	out.StartedOn = res.StartedOn
	if viewer != nil {
		mine := viewer.ID == res.Inviter.ID
		out.Mine = &mine
	}
	return out
}

func isSameCouple(a, b core.User) bool {
	return a.CoupleID != nil && b.CoupleID != nil && *a.CoupleID == *b.CoupleID
}

// optionalUser는 Authorization 헤더가 있고 유효한 access token이면 그 사용자를, 아니면 nil을 돌려준다.
func (a *Service) optionalUser(r *http.Request) (*core.User, error) {
	token, err := core.BearerToken(r.Header.Get("Authorization"))
	if err != nil {
		return nil, nil
	}
	claims, err := a.ParseServerToken(token, "access")
	if err != nil {
		return nil, nil
	}
	u, err := a.GetUser(r.Context(), claims.Subject)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	return &u, nil
}

// GET /api/invites/{code} — 로그인 없이 연다. 받은 사람이 누가 보냈는지 보고 맞는지 고른다.
func (a *Service) HandleGetInvite(w http.ResponseWriter, r *http.Request) error {
	res, err := a.loadInvite(r.Context(), r.PathValue("code"))
	if err != nil {
		return httpx.NotFound(err, "초대를 찾지 못했어요. 주소를 다시 확인해 주세요")
	}
	viewer, err := a.optionalUser(r)
	if err != nil {
		return err
	}
	return httpx.WriteJSON(w, http.StatusOK, publicInviteOf(res, viewer))
}

// POST /api/invites/{code}/accept — 받은 사람이 로그인하고 닉네임을 정한 뒤 두 사람을 커플로 잇는다.
func (a *Service) HandleAcceptInvite(w http.ResponseWriter, r *http.Request) error {
	ctx := r.Context()
	u := core.CurrentUser(r)
	if strings.TrimSpace(u.Nickname) == "" {
		return httpx.Error(http.StatusBadRequest, "닉네임을 먼저 정해 주세요")
	}
	tx, err := a.DB.Begin(ctx)
	if err != nil {
		return err
	}
	defer tx.Rollback(ctx)

	var (
		inviterID          string
		expiresAt          time.Time
		usedAt, replacedAt *time.Time
		startedOn          *time.Time
	)
	// 같은 초대를 두 사람이 동시에 받아도 한 번만 쓰이게 잠근다.
	err = tx.QueryRow(ctx, `select inviter_id::text, expires_at, used_at, replaced_at, started_on from invites where code = $1 for update`, normalizeInviteCode(r.PathValue("code"))).
		Scan(&inviterID, &expiresAt, &usedAt, &replacedAt, &startedOn)
	if err != nil {
		return httpx.NotFound(err, "초대를 찾지 못했어요")
	}
	// 두 사람 모두 아직 상대가 없는지 행을 잠그고 확인한다.
	rows, err := tx.Query(ctx, `select id::text, coalesce(couple_id::text, '') from users where id::text in ($1, $2) for update`, inviterID, u.ID)
	if err != nil {
		return err
	}
	couples := map[string]string{}
	for rows.Next() {
		var id, coupleID string
		if err := rows.Scan(&id, &coupleID); err != nil {
			rows.Close()
			return err
		}
		couples[id] = coupleID
	}
	rows.Close()
	// 둘이 서로의 초대를 같이 받았거나, 답을 못 받은 화면이 다시 보낸 요청이다. 이미 이어졌으니 막지 않는다.
	if inviterID != u.ID && couples[u.ID] != "" && couples[u.ID] == couples[inviterID] {
		return httpx.NoContent(w)
	}
	switch inviteStatusOf(expiresAt, usedAt, replacedAt, a.Now()) {
	case inviteUsed:
		return httpx.Error(http.StatusConflict, "이미 쓰인 초대예요. 새 초대를 받아 주세요")
	case inviteReplaced:
		return httpx.Error(http.StatusGone, "새 링크로 바뀐 초대예요. 가장 나중에 받은 링크를 열어 주세요")
	case inviteExpired:
		return httpx.Error(http.StatusGone, "초대가 만료됐어요. 하루 안에 받아야 해요. 새 초대를 받아 주세요")
	}
	if inviterID == u.ID {
		return httpx.Error(http.StatusBadRequest, "내가 보낸 초대는 받을 수 없어요. 상대에게 보내 주세요")
	}
	if couples[u.ID] != "" {
		return httpx.Error(http.StatusConflict, "이미 다른 사람과 연결되어 있어요")
	}
	if couples[inviterID] != "" {
		return httpx.Error(http.StatusConflict, "초대한 사람이 이미 다른 사람과 연결되었어요")
	}

	// 연결이 풀릴 때 비우지 못한 예전 상대와의 캐릭터가 남은 사람도 있어서, 이어질 때 한 번 더 비운다.
	if err := resetPets(ctx, tx, []string{inviterID, u.ID}); err != nil {
		return err
	}
	var coupleID string
	// 지난 날짜 이용권이 사귄 날이 든 달부터 쌓인다. 사귄 날 없이 만든 예전 초대는 연결한 날로 둔다.
	started := core.DayOf(a.Now())
	if startedOn != nil {
		started = *startedOn
	}
	if err := tx.QueryRow(ctx, `insert into couples (started_on, linked_at) values ($1, $2) returning id::text`, started, a.Now()).Scan(&coupleID); err != nil {
		return err
	}
	// 예전 상대가 탈퇴했다는 안내는 새 상대와 이어지면 더 보이지 않게 지운다.
	if _, err := tx.Exec(ctx, `update users set couple_id = $1, partner_left_on = null where id::text in ($2, $3)`, coupleID, inviterID, u.ID); err != nil {
		return err
	}
	if _, err := tx.Exec(ctx, `update invites set used_at = now(), used_by = $2 where code = $1`, normalizeInviteCode(r.PathValue("code")), u.ID); err != nil {
		return err
	}
	if err := tx.Commit(ctx); err != nil {
		return err
	}
	a.AnnounceLinked(u.ID)
	return httpx.NoContent(w)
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

// GET /api/og/invite?code= — 웹 nginx가 링크 미리보기 봇이 /invite를 열 때만 이리로 넘긴다.
func (a *Service) HandleInviteCard(w http.ResponseWriter, r *http.Request) error {
	origin := a.PublicOrigin(r)
	code := normalizeInviteCode(r.URL.Query().Get("code"))
	card := struct{ Title, Description, Image, URL string }{
		Title:       "운명의 실에 초대받았어요",
		Description: "둘만 쓰는 커플 기록 앱이에요. 초대는 하루 동안 열려 있어요. 같이 있지 않아도 우리는 연결되어 있어.",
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
	return nil
}
