package pet

import (
	"errors"
	"fmt"
	"net/http"
	"strings"
	"unicode"
	"unicode/utf8"

	"thread-of-destiny/server/internal/core"
	"thread-of-destiny/server/internal/httpx"
)

// 이름 변경권 값(실타래). 캐릭터마다 처음 한 번은 받지 않는다.
const petRenamePrice = 1000

const petNameMaxRunes = 4

// cleanPetName은 앞뒤 공백을 지우고, 비었거나 길거나 줄바꿈 같은 제어 문자가 섞인 이름을 거른다.
func cleanPetName(s string) (string, error) {
	s = strings.TrimSpace(s)
	if s == "" {
		return "", errors.New("이름을 적어 주세요")
	}
	if utf8.RuneCountInString(s) > petNameMaxRunes {
		return "", errors.New("이름은 4자까지 지을 수 있어요")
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
func (a *Service) HandleRenamePet(w http.ResponseWriter, r *http.Request) error {
	var body struct {
		Name string `json:"name"`
	}
	if err := httpx.ReadJSON(r, &body, 1<<10); err != nil {
		return httpx.Error(http.StatusBadRequest, "이름을 읽지 못했어요")
	}
	name, err := cleanPetName(body.Name)
	if err != nil {
		return httpx.BadRequest(err)
	}
	ctx := r.Context()
	u := core.CurrentUser(r)
	tx, err := a.DB.Begin(ctx)
	if err != nil {
		return err
	}
	defer tx.Rollback(ctx)
	// 성별 교환권과 같이 산 사람 행을 잠가서 두 번 눌러도 실타래를 겹쳐 쓰지 않게 한다.
	if err := core.LockUser(ctx, tx, u.ID); err != nil {
		return err
	}
	partner, err := a.PartnerID(ctx, tx, u)
	if err != nil {
		return err
	}
	var current *string
	if err := tx.QueryRow(ctx, `select pet_name from users where id = $1 for update`, partner).Scan(&current); err != nil {
		return err
	}
	if current != nil && *current == name {
		return httpx.Error(http.StatusConflict, "지금 이름과 같아요")
	}
	var renames int
	if err := tx.QueryRow(ctx, `select count(*) from pet_renames where user_id = $1`, partner).Scan(&renames); err != nil {
		return err
	}
	price := renamePriceOf(renames)
	points, err := core.PointsFor(ctx, tx, u.ID, price)
	if err != nil {
		return err
	}
	if _, err := tx.Exec(ctx, `update users set pet_name = $2 where id = $1`, partner, name); err != nil {
		return err
	}
	if _, err := tx.Exec(ctx, `insert into pet_renames (user_id, renamed_by, name, price) values ($1, $2, $3, $4)`,
		partner, u.ID, name, price); err != nil {
		return err
	}
	if err := tx.Commit(ctx); err != nil {
		return err
	}
	// 이름은 '나' 화면의 이름표에 늘 보여서 꾸며 준 것으로 적지 않고 알리기만 한다.
	a.tellMakeover(ctx, u, &makeover{target: "내 캐릭터 이름을", text: fmt.Sprintf("'%s'%s 지어 줬어요", name, towardOf(name))})
	return httpx.WriteJSON(w, http.StatusOK, map[string]any{"name": name, "points": points - price, "renamePrice": petRenamePrice})
}
