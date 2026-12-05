package main

import (
	"encoding/json"
	"errors"
	"net/http"

	"github.com/jackc/pgx/v5"
)

// 성별 교환권 값(실타래)
const petGenderSwapPrice = 5000

// 성별마다 처음 입는 모습. 상점에서 사지 않아도 되는 옷만 쓴다(freeItems). design/tamagotchi/cast.mjs의 기본 캐릭터와 같다.
var petGenderDefaults = map[string]json.RawMessage{
	"male":   json.RawMessage(`{"hair":["spiky","#3a312b"],"top":["tee","#ffffff"],"bottom":["shorts","#7f9ccb"]}`),
	"female": json.RawMessage(`{"hair":["fringe","#3a312b"],"back":["bob"],"top":["tee","#ffffff"],"bottom":["skirt","#7f9ccb"]}`),
}

// POST /api/pet/gender — 상대 다마고치의 성별을 처음 한 번 고른다. 아직 꾸민 적이 없으면 그 성별의 기본 모습을 입힌다.
// 이미 골랐으면 409다. 그 뒤로는 성별 교환권(POST /api/pet/gender/swap)으로만 바꾼다.
func (a *app) handlePickPetGender(w http.ResponseWriter, r *http.Request) {
	var body struct {
		Gender string `json:"gender"`
	}
	if err := readJSON(r, &body, 1<<10); err != nil || petGenderDefaults[body.Gender] == nil {
		writeError(w, http.StatusBadRequest, "gender는 male이나 female이어야 합니다")
		return
	}
	ctx := r.Context()
	partner, err := a.partnerID(ctx, a.db, currentUser(r))
	if err != nil {
		a.internalError(w, r, err)
		return
	}
	var character json.RawMessage
	err = a.db.QueryRow(ctx, `update users set pet_gender = $2, character = coalesce(character, $3)
		where id = $1 and pet_gender is null returning character`, partner, body.Gender, []byte(petGenderDefaults[body.Gender])).Scan(&character)
	if errors.Is(err, pgx.ErrNoRows) {
		writeError(w, http.StatusConflict, "이미 성별을 골랐어요. 바꾸려면 상점의 성별 교환권을 써 주세요")
		return
	}
	if err != nil {
		a.internalError(w, r, err)
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"gender": body.Gender, "character": character})
}

// POST /api/pet/gender/swap — 성별 교환권을 사서 상대 다마고치의 성별을 바꾼다. 새 성별의 기본 모습으로 갈아입히고, 사 둔 옷은 옷장에 남는다.
func (a *app) handleSwapPetGender(w http.ResponseWriter, r *http.Request) {
	ctx := r.Context()
	u := currentUser(r)
	tx, err := a.db.Begin(ctx)
	if err != nil {
		a.internalError(w, r, err)
		return
	}
	defer tx.Rollback(ctx)
	// 옷 사기와 같이 산 사람 행을 잠가서 두 번 눌러도 같은 실타래를 겹쳐 쓰지 않게 한다.
	if _, err := tx.Exec(ctx, `select 1 from users where id = $1 for update`, u.ID); err != nil {
		a.internalError(w, r, err)
		return
	}
	points, err := pointsOf(ctx, tx, u.ID)
	if err != nil {
		a.internalError(w, r, err)
		return
	}
	if points < petGenderSwapPrice {
		writeError(w, http.StatusConflict, "실타래가 모자라요. 일상 기록을 남기면 실타래가 쌓여요")
		return
	}
	partner, err := a.partnerID(ctx, tx, u)
	if err != nil {
		a.internalError(w, r, err)
		return
	}
	var current *string
	if err := tx.QueryRow(ctx, `select pet_gender from users where id = $1 for update`, partner).Scan(&current); err != nil {
		a.internalError(w, r, err)
		return
	}
	if current == nil {
		writeError(w, http.StatusConflict, "아직 성별을 고르지 않았어요")
		return
	}
	next := "female"
	if *current == "female" {
		next = "male"
	}
	if _, err := tx.Exec(ctx, `update users set pet_gender = $2, character = $3 where id = $1`, partner, next, []byte(petGenderDefaults[next])); err != nil {
		a.internalError(w, r, err)
		return
	}
	if _, err := tx.Exec(ctx, `insert into pet_gender_swaps (user_id, bought_by, gender, price) values ($1, $2, $3, $4)`,
		partner, u.ID, next, petGenderSwapPrice); err != nil {
		a.internalError(w, r, err)
		return
	}
	if err := tx.Commit(ctx); err != nil {
		a.internalError(w, r, err)
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"gender": next, "character": petGenderDefaults[next], "points": points - petGenderSwapPrice})
}
