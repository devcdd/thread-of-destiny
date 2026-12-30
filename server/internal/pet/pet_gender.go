package pet

import (
	"encoding/json"
	"net/http"

	"thread-of-destiny/server/internal/core"
	"thread-of-destiny/server/internal/httpx"
)

// 성별 교환권 값(실타래)
const petGenderSwapPrice = 5000

var petGenderLabels = map[string]string{"male": "남자", "female": "여자"}

// 성별마다 처음 입는 모습. 상점에서 사지 않아도 되는 옷만 쓴다(freeItems). design/tamagotchi/cast.mjs의 기본 캐릭터와 같다.
var petGenderDefaults = map[string]json.RawMessage{
	"male":   json.RawMessage(`{"hair":["spiky","#3a312b"],"top":["tee","#ffffff"],"bottom":["shorts","#7f9ccb"]}`),
	"female": json.RawMessage(`{"hair":["fringe","#3a312b"],"back":["bob"],"top":["tee","#ffffff"],"bottom":["skirt","#7f9ccb"]}`),
}

// POST /api/pet/gender — 상대 캐릭터의 성별을 처음 한 번 고른다. 아직 꾸민 적이 없으면 그 성별의 기본 모습을 입힌다.
// 상대에게 키우기 시작했다고 알린다. 이미 골랐으면 409다. 그 뒤로는 성별 교환권(POST /api/pet/gender/swap)으로만 바꾼다.
func (a *Service) HandlePickPetGender(w http.ResponseWriter, r *http.Request) error {
	var body struct {
		Gender string `json:"gender"`
	}
	if err := httpx.ReadJSON(r, &body, 1<<10); err != nil || petGenderDefaults[body.Gender] == nil {
		return httpx.Error(http.StatusBadRequest, "성별은 남자나 여자 가운데 골라 주세요")
	}
	ctx := r.Context()
	u := core.CurrentUser(r)
	partner, err := a.PartnerID(ctx, a.DB, u)
	if err != nil {
		return err
	}
	now := a.Now()
	var character json.RawMessage
	err = a.DB.QueryRow(ctx, `update users set pet_gender = $2, character = coalesce(character, $3), pet_started_at = $4
		where id = $1 and pet_gender is null returning character`, partner, body.Gender, []byte(petGenderDefaults[body.Gender]), now).Scan(&character)
	if err != nil {
		return httpx.NoRows(err, http.StatusConflict, "이미 성별을 골랐어요. 바꾸려면 상점의 성별 교환권을 써 주세요")
	}
	a.tellPetStart(ctx, u)
	cares, err := a.PetCares(ctx, a.DB, partner)
	if err != nil {
		return err
	}
	return httpx.WriteJSON(w, http.StatusOK, map[string]any{"gender": body.Gender, "character": character, "stats": PetStatsOf(cares, now)})
}

// POST /api/pet/gender/swap — 성별 교환권을 사서 상대 캐릭터의 성별을 to로 바꾼다. 새 성별의 기본 모습으로 갈아입히고, 사 둔 옷은 옷장에 남는다.
// 이미 to면 409다. 답을 받지 못해 다시 보낸 요청이 한 번 더 뒤집으면서 값을 또 받지 않게 한다. 본문 없이 보내는 예전 화면은 지금의 반대로 바꾼다.
func (a *Service) HandleSwapPetGender(w http.ResponseWriter, r *http.Request) error {
	var body struct {
		To string `json:"to"`
	}
	if r.ContentLength != 0 {
		if err := httpx.ReadJSON(r, &body, 1<<10); err != nil {
			return err
		}
	}
	if body.To != "" && petGenderDefaults[body.To] == nil {
		return httpx.Error(http.StatusBadRequest, "성별은 남자나 여자 가운데 골라 주세요")
	}
	ctx := r.Context()
	u := core.CurrentUser(r)
	tx, err := a.DB.Begin(ctx)
	if err != nil {
		return err
	}
	defer tx.Rollback(ctx)
	// 옷 사기와 같이 산 사람 행을 잠가서 두 번 눌러도 같은 실타래를 겹쳐 쓰지 않게 한다.
	if err := lockCouple(ctx, tx, *u.CoupleID); err != nil {
		return err
	}
	partner, err := a.PartnerID(ctx, tx, u)
	if err != nil {
		return err
	}
	var current *string
	if err := tx.QueryRow(ctx, `select pet_gender from users where id = $1`, partner).Scan(&current); err != nil {
		return err
	}
	if current == nil {
		return httpx.Error(http.StatusConflict, "아직 성별을 고르지 않았어요")
	}
	next := "female"
	if *current == "female" {
		next = "male"
	}
	if body.To != "" && body.To != next {
		return httpx.Error(http.StatusConflict, "이미 "+petGenderLabels[body.To]+"로 바뀌어 있어요")
	}
	points, err := core.PointsFor(ctx, tx, u.ID, petGenderSwapPrice)
	if err != nil {
		return err
	}
	if _, err := tx.Exec(ctx, `update users set pet_gender = $2, character = $3 where id = $1`, partner, next, []byte(petGenderDefaults[next])); err != nil {
		return err
	}
	if _, err := tx.Exec(ctx, `insert into pet_gender_swaps (user_id, bought_by, gender, price) values ($1, $2, $3, $4)`,
		partner, u.ID, next, petGenderSwapPrice); err != nil {
		return err
	}
	made := &makeover{target: "내 캐릭터 성별을", text: "바꿔 줬어요", items: []string{}, bought: []string{}}
	if err := a.recordMakeover(ctx, tx, partner, made); err != nil {
		return err
	}
	if err := tx.Commit(ctx); err != nil {
		return err
	}
	a.tellMakeover(ctx, u, made)
	return httpx.WriteJSON(w, http.StatusOK, map[string]any{"gender": next, "character": petGenderDefaults[next], "points": points - petGenderSwapPrice})
}
