package pet

import (
	"bytes"
	"encoding/json"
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
		return httpx.Error(http.StatusBadRequest, "캐릭터를 읽지 못했습니다")
	}
	ctx := r.Context()
	u := core.CurrentUser(r)
	partner, err := a.PartnerID(ctx, a.DB, u)
	if err != nil {
		return err
	}
	worn, err := wornItemsOf(body.Character)
	colors, colorErr := wornColorsOf(body.Character)
	if err != nil || colorErr != nil {
		return httpx.Error(http.StatusBadRequest, "캐릭터를 읽지 못했습니다")
	}
	worn = append(worn, colors...)
	owned, err := ownedItemsOf(ctx, a.DB, partner)
	if err != nil {
		return err
	}
	// 색을 상점에서 팔기 전부터 입던 색은 사지 않아도 계속 입게 둔다. 다른 곳만 고쳐 저장해도 막히지 않는다.
	var current json.RawMessage
	if err := a.DB.QueryRow(ctx, `select character from users where id = $1`, partner).Scan(&current); err != nil {
		return err
	}
	if current != nil {
		if keep, err := wornColorsOf(current); err == nil {
			for _, id := range keep {
				owned[id] = true
			}
		}
	}
	if missing := missingItemsOf(worn, owned); len(missing) > 0 {
		return httpx.Error(http.StatusConflict, "아직 사지 않은 옷이 있어요. 상점에서 먼저 사 주세요")
	}
	if _, err := a.DB.Exec(ctx, `update users set character = $2 where id = $1`, partner, []byte(body.Character)); err != nil {
		return err
	}
	return httpx.WriteJSON(w, http.StatusOK, map[string]json.RawMessage{"character": body.Character})
}
