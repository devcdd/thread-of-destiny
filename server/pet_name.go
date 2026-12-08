package main

import (
	"errors"
	"net/http"
	"strings"
	"unicode"
	"unicode/utf8"
)

// 이름 변경권 값(실타래). 캐릭터마다 처음 한 번은 받지 않는다.
const petRenamePrice = 1000

const petNameMaxRunes = 10

// cleanPetName은 앞뒤 공백을 지우고, 비었거나 길거나 줄바꿈 같은 제어 문자가 섞인 이름을 거른다.
func cleanPetName(s string) (string, error) {
	s = strings.TrimSpace(s)
	if s == "" {
		return "", errors.New("이름을 적어 주세요")
	}
	if utf8.RuneCountInString(s) > petNameMaxRunes {
		return "", errors.New("이름은 10자까지 지을 수 있어요")
	}
	if strings.IndexFunc(s, unicode.IsControl) >= 0 {
		return "", errors.New("이름에 쓸 수 없는 글자가 있어요")
	}
	return s, nil
}

// renamePriceOf는 이 캐릭터의 이름을 지금 바꾸는 값이다. 한 번도 바꾼 적이 없으면 0이다.
func renamePriceOf(renames int) int {
	if renames == 0 {
		return 0
	}
	return petRenamePrice
}

// POST /api/pet/name — 이름 변경권을 사서 상대 캐릭터의 이름을 바꾼다. 처음 한 번은 실타래가 들지 않는다.
func (a *app) handleRenamePet(w http.ResponseWriter, r *http.Request) {
	var body struct {
		Name string `json:"name"`
	}
	if err := readJSON(r, &body, 1<<10); err != nil {
		writeError(w, http.StatusBadRequest, "이름을 읽지 못했어요")
		return
	}
	name, err := cleanPetName(body.Name)
	if err != nil {
		writeError(w, http.StatusBadRequest, err.Error())
		return
	}
	ctx := r.Context()
	u := currentUser(r)
	tx, err := a.db.Begin(ctx)
	if err != nil {
		a.internalError(w, r, err)
		return
	}
	defer tx.Rollback(ctx)
	// 성별 교환권과 같이 산 사람 행을 잠가서 두 번 눌러도 실타래를 겹쳐 쓰지 않게 한다.
	if _, err := tx.Exec(ctx, `select 1 from users where id = $1 for update`, u.ID); err != nil {
		a.internalError(w, r, err)
		return
	}
	partner, err := a.partnerID(ctx, tx, u)
	if err != nil {
		a.internalError(w, r, err)
		return
	}
	var current *string
	if err := tx.QueryRow(ctx, `select pet_name from users where id = $1 for update`, partner).Scan(&current); err != nil {
		a.internalError(w, r, err)
		return
	}
	if current != nil && *current == name {
		writeError(w, http.StatusConflict, "지금 이름과 같아요")
		return
	}
	var renames int
	if err := tx.QueryRow(ctx, `select count(*) from pet_renames where user_id = $1`, partner).Scan(&renames); err != nil {
		a.internalError(w, r, err)
		return
	}
	price := renamePriceOf(renames)
	points, err := pointsOf(ctx, tx, u.ID)
	if err != nil {
		a.internalError(w, r, err)
		return
	}
	if points < price {
		writeError(w, http.StatusConflict, "실타래가 모자라요. 끄적끄적을 남기면 실타래가 쌓여요")
		return
	}
	if _, err := tx.Exec(ctx, `update users set pet_name = $2 where id = $1`, partner, name); err != nil {
		a.internalError(w, r, err)
		return
	}
	if _, err := tx.Exec(ctx, `insert into pet_renames (user_id, renamed_by, name, price) values ($1, $2, $3, $4)`,
		partner, u.ID, name, price); err != nil {
		a.internalError(w, r, err)
		return
	}
	if err := tx.Commit(ctx); err != nil {
		a.internalError(w, r, err)
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"name": name, "points": points - price, "renamePrice": petRenamePrice})
}
