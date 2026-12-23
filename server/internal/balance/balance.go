package balance

import (
	"bytes"
	"context"
	"crypto/sha256"
	_ "embed"
	"encoding/json"
	"fmt"
	"net/http"
	"slices"
	"time"

	"github.com/jackc/pgx/v5"

	"thread-of-destiny/server/internal/core"
	"thread-of-destiny/server/internal/httpx"
)

// 밸런스게임 목록. 푸는 차례는 shuffledFor가 커플마다 섞는다.
// 답은 id로 이어져 있어서, 이미 낸 게임은 id를 바꾸거나 다른 게임에 다시 쓰지 않는다. 새 게임은 맨 뒤에 새 id로 더한다.
//
//go:embed games.json
var gamesJSON []byte

type game struct {
	ID       string `json:"id"`
	Category string `json:"category"`
	A        string `json:"a"`
	B        string `json:"b"`
}

var games = mustParseGames(gamesJSON)

func mustParseGames(raw []byte) []game {
	var list []game
	if err := json.Unmarshal(raw, &list); err != nil {
		panic("balance games: " + err.Error())
	}
	return list
}

// shuffledFor는 커플마다 다르게 섞은 목록을 준다. 같은 게임을 골라야 답이 열려서 두 사람에게는 같은 차례로 준다.
// 게임마다 따로 뽑은 값으로 세워서, 새 게임을 더해도 있던 게임끼리의 차례는 그대로다.
func shuffledFor(coupleID string) []game {
	keys := make(map[string][sha256.Size]byte, len(games))
	for _, g := range games {
		keys[g.ID] = sha256.Sum256([]byte(coupleID + g.ID))
	}
	list := slices.Clone(games)
	slices.SortFunc(list, func(x, y game) int {
		kx, ky := keys[x.ID], keys[y.ID]
		return bytes.Compare(kx[:], ky[:])
	})
	return list
}

func findGame(id string) (game, bool) {
	for _, g := range games {
		if g.ID == id {
			return g, true
		}
	}
	return game{}, false
}

// 여러 개를 이어서 고르는 놀이라 고를 때마다 알리지 않는다. 마지막으로 고른 지 이만큼 지나서 다시 고를 때만 알린다.
const notifyGap = time.Hour

// 같이 하자고 다시 알리려면 이만큼 지나야 한다.
const inviteGap = time.Hour

type gameState struct {
	game
	Mine            *string    `json:"mine"`
	MineAt          *time.Time `json:"mineAt"`
	PartnerAnswered bool       `json:"partnerAnswered"`
	// 나도 고르기 전에는 null이다. 상대가 골랐는지는 partnerAnswered로 본다.
	Partner *string `json:"partner"`
	// 둘 다 골라서 답이 열린 때. 열리기 전에는 null이다.
	OpenedAt *time.Time `json:"openedAt"`
}

type answer struct {
	gameID string
	userID string
	choice string
	at     time.Time
}

// querier는 풀과 트랜잭션을 같이 받는다. core.Queryer에는 여러 행을 읽는 Query가 없다.
type querier interface {
	Query(ctx context.Context, sql string, args ...any) (pgx.Rows, error)
}

func loadAnswers(ctx context.Context, db querier, u core.User) (map[string][]answer, error) {
	rows, err := db.Query(ctx, `select game_id, user_id::text, choice, updated_at from balance_answers where couple_id = $1`, u.CoupleID)
	if err != nil {
		return nil, err
	}
	list, err := pgx.CollectRows(rows, func(row pgx.CollectableRow) (answer, error) {
		var a answer
		return a, row.Scan(&a.gameID, &a.userID, &a.choice, &a.at)
	})
	if err != nil {
		return nil, err
	}
	byGame := map[string][]answer{}
	for _, a := range list {
		byGame[a.gameID] = append(byGame[a.gameID], a)
	}
	return byGame, nil
}

func stateOf(g game, answers []answer, userID string) gameState {
	s := gameState{game: g}
	var partner *answer
	for i := range answers {
		if answers[i].userID == userID {
			s.Mine, s.MineAt = &answers[i].choice, &answers[i].at
		} else {
			partner = &answers[i]
		}
	}
	s.PartnerAnswered = partner != nil
	if s.Mine != nil && partner != nil {
		s.Partner, s.OpenedAt = &partner.choice, s.MineAt
		if partner.at.After(*s.MineAt) {
			s.OpenedAt = &partner.at
		}
	}
	return s
}

// GET /api/balance — 모든 게임과 두 사람이 고른 것
func (a *Service) HandleListGames(w http.ResponseWriter, r *http.Request) error {
	u := core.CurrentUser(r)
	answers, err := loadAnswers(r.Context(), a.DB, u)
	if err != nil {
		return err
	}
	list := make([]gameState, 0, len(games))
	for _, g := range shuffledFor(*u.CoupleID) {
		list = append(list, stateOf(g, answers[g.ID], u.ID))
	}
	return httpx.WriteJSON(w, http.StatusOK, map[string]any{"games": list})
}

// PUT /api/balance/{id}/answer — 둘 다 고르면 서로의 답이 열리고, 그 뒤에는 바꿀 수 없다.
func (a *Service) HandleAnswerGame(w http.ResponseWriter, r *http.Request) error {
	var body struct {
		Choice string `json:"choice"`
	}
	if err := httpx.ReadJSON(r, &body, 1<<10); err != nil {
		return err
	}
	g, ok := findGame(r.PathValue("id"))
	if !ok {
		return httpx.Error(http.StatusNotFound, "밸런스게임을 찾지 못했어요")
	}
	if body.Choice != "a" && body.Choice != "b" {
		return httpx.Error(http.StatusBadRequest, "둘 중 하나를 골라 주세요")
	}
	ctx := r.Context()
	u := core.CurrentUser(r)
	tx, err := a.DB.Begin(ctx)
	if err != nil {
		return err
	}
	defer tx.Rollback(ctx)
	// 상대의 첫 답과 내 답 바꾸기가 겹치면 답이 열린 뒤에 바뀔 수 있어서 커플마다 하나씩 처리한다.
	if _, err := tx.Exec(ctx, `select 1 from couples where id = $1 for update`, u.CoupleID); err != nil {
		return err
	}
	before, err := loadAnswers(ctx, tx, u)
	if err != nil {
		return err
	}
	if s := stateOf(g, before[g.ID], u.ID); s.Mine != nil && s.PartnerAnswered {
		return httpx.Error(http.StatusConflict, "서로 답을 확인한 뒤에는 바꿀 수 없어요")
	}
	now := a.Now()
	if _, err := tx.Exec(ctx, `
		insert into balance_answers (couple_id, user_id, game_id, choice, updated_at) values ($1, $2, $3, $4, $5)
		on conflict (couple_id, user_id, game_id) do update set choice = excluded.choice, updated_at = excluded.updated_at`,
		u.CoupleID, u.ID, g.ID, body.Choice, now); err != nil {
		return err
	}
	after, err := loadAnswers(ctx, tx, u)
	if err != nil {
		return err
	}
	if err := tx.Commit(ctx); err != nil {
		return err
	}
	state := stateOf(g, after[g.ID], u.ID)
	if startsPlaying(before, u.ID, now) {
		note, path := "밸런스게임을 하고 있어요. 나도 고르면 서로의 답이 열려요", "/decide/balance"
		if state.PartnerAnswered {
			note, path = "밸런스게임을 골랐어요. 서로의 답이 열렸어요", "/decide/balance?view=results"
		}
		a.NotifyPartner(u, core.PushNote{
			Kind: core.PushAnswer, Title: u.Nickname + " · 밸런스게임",
			Body: note, Path: path, Thread: "balance",
		})
	}
	return httpx.WriteJSON(w, http.StatusOK, state)
}

// startsPlaying은 userID가 notifyGap 안에 고른 것이 없는지 본다.
func startsPlaying(answers map[string][]answer, userID string, now time.Time) bool {
	for _, list := range answers {
		for _, a := range list {
			if a.userID == userID && now.Sub(a.at) < notifyGap {
				return false
			}
		}
	}
	return true
}

// POST /api/balance/invite — 내가 먼저 고른 게임을 같이 하자고 상대에게 알린다.
func (a *Service) HandleInvitePartner(w http.ResponseWriter, r *http.Request) error {
	ctx := r.Context()
	u := core.CurrentUser(r)
	answers, err := loadAnswers(ctx, a.DB, u)
	if err != nil {
		return err
	}
	waiting := 0
	for _, g := range games {
		if s := stateOf(g, answers[g.ID], u.ID); s.Mine != nil && !s.PartnerAnswered {
			waiting++
		}
	}
	if waiting == 0 {
		return httpx.Error(http.StatusConflict, "상대의 답을 기다리는 게임이 없어요")
	}
	now := a.Now()
	tag, err := a.DB.Exec(ctx, `
		update users set balance_invited_at = $2
		where id = $1 and (balance_invited_at is null or balance_invited_at <= $3)`, u.ID, now, now.Add(-inviteGap))
	if err != nil {
		return err
	}
	if tag.RowsAffected() == 0 {
		return httpx.Error(http.StatusConflict, "조금 전에 같이 하자고 했어요. 한 시간 뒤에 다시 할 수 있어요")
	}
	a.NotifyPartner(u, core.PushNote{
		Kind: core.PushAnswer, Title: u.Nickname + " · 밸런스게임",
		Body: fmt.Sprintf("밸런스게임을 같이 하자고 해요. 내가 고를 게임이 %d개 있어요", waiting),
		Path: "/decide/balance", Thread: "balance",
	})
	return httpx.NoContent(w)
}
