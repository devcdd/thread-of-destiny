package pet

import (
	"bytes"
	"context"
	"encoding/json"
	"maps"
	"net/http"

	"thread-of-destiny/server/internal/core"
	"thread-of-destiny/server/internal/httpx"
)

// 파츠 조합 하나가 넉넉히 들어가는 크기. 화면이 그릴 때 파츠 이름과 색을 다시 걸러서 서버는 모양만 본다.
const characterMaxBytes = 2 << 10

// isCharacterObject는 캐릭터나 방 값이 JSON 객체인지 본다. 배열이나 문자열, null은 받지 않는다.
func isCharacterObject(raw json.RawMessage) bool {
	trimmed := bytes.TrimSpace(raw)
	if len(trimmed) == 0 || len(trimmed) > characterMaxBytes || trimmed[0] != '{' {
		return false
	}
	var obj map[string]any
	return json.Unmarshal(trimmed, &obj) == nil
}

// PUT /api/couple/partner-character — 상대의 캐릭터를 꾸민다. 내 캐릭터는 상대가 꾸며 준다.
// 상점 옷은 상대 캐릭터의 옷장에 있는 것만 입힐 수 있다.
func (a *Service) HandlePutPartnerCharacter(w http.ResponseWriter, r *http.Request) error {
	var body struct {
		Character json.RawMessage `json:"character"`
	}
	if err := httpx.ReadJSON(r, &body, 4<<10); err != nil || !isCharacterObject(body.Character) {
		return httpx.Error(http.StatusBadRequest, "캐릭터를 읽지 못했어요")
	}
	ctx := r.Context()
	partner, err := a.PartnerID(ctx, a.DB, core.CurrentUser(r))
	if err != nil {
		return err
	}
	owned, err := ownedItemsOf(ctx, a.DB, partner)
	if err != nil {
		return err
	}
	if err := checkCharacterItems(ctx, a.DB, partner, body.Character, owned); err != nil {
		return err
	}
	if _, err := a.DB.Exec(ctx, `update users set character = $2 where id = $1`, partner, []byte(body.Character)); err != nil {
		return err
	}
	return httpx.WriteJSON(w, http.StatusOK, map[string]json.RawMessage{"character": body.Character})
}

// checkCharacterItems는 partner 캐릭터에 입히려는 옷과 색이 모두 기본 옷이거나 owned에 있거나 지금 입고 있는 것인지 본다.
func checkCharacterItems(ctx context.Context, q core.Queryer, partner string, character json.RawMessage, owned map[string]bool) error {
	worn, err := wornItemsOf(character)
	colors, colorErr := wornColorsOf(character)
	if err != nil || colorErr != nil {
		return httpx.Error(http.StatusBadRequest, "캐릭터를 읽지 못했어요")
	}
	worn = append(worn, colors...)
	// 색을 상점에서 팔기 전부터 입던 색과 예전 상대가 사 줬던 옷은 갖고 있지 않아도 계속 입게 둔다. 다른 곳만 고쳐 저장해도 막히지 않는다.
	var current json.RawMessage
	if err := q.QueryRow(ctx, `select character from users where id = $1`, partner).Scan(&current); err != nil {
		return err
	}
	allowed := maps.Clone(owned)
	if current != nil {
		if keep, err := wornColorsOf(current); err == nil {
			for _, id := range keep {
				allowed[id] = true
			}
		}
		if keep, err := wornItemsOf(current); err == nil {
			for _, id := range keep {
				allowed[id] = true
			}
		}
	}
	if missing := missingItemsOf(worn, allowed); len(missing) > 0 {
		return httpx.Error(http.StatusConflict, "아직 사지 않은 옷이 있어요. 상점에서 먼저 사 주세요")
	}
	return nil
}
