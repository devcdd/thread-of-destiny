package pet

import (
	"encoding/json"
	"maps"
	"net/http"
	"slices"

	"thread-of-destiny/server/internal/httpx"
)

// 각자의 방에서 원하는 자리에 놓은 가구. users.home은 자리마다 하나씩 놓던 때의 모양 그대로 두고, 놓은 가구 전부와 좌표는 users.home_items에 둔다.
// home의 furniture에는 좌표를 모르는 예전 화면도 그릴 수 있게 웹이 자리마다 하나씩 추린 이름이 온다. 자리와 좌표의 뜻은 웹만 안다.
// 예전 화면은 home만 고쳐서 둘이 어긋나므로, 읽을 때 homeLayout.shownIn으로 맞춘다. 맞춘 결과는 답에만 쓰고 저장한 좌표는 그대로 둔다.

const homeMaxItems = 200

// homeItem은 방에 놓은 가구 하나다. 가구마다 하나씩만 가질 수 있어서 id 대신 이름으로 가린다.
type homeItem struct {
	Name    string `json:"name"`
	X       int    `json:"x"`
	Y       int    `json:"y"`
	Flipped bool   `json:"flip"`
}

type homeLayout struct {
	// Items는 겹쳤을 때 아래에 오는 것부터다.
	Items []homeItem `json:"items"`
	// Base는 저장할 때의 home.furniture다. 여기 있는데 지금 furniture에 없으면 예전 화면에서 치운 것이다.
	Base []string `json:"base"`
	// Unowned는 산 기록 없이 놓여 있던 가구다. 예전 상대가 사 준 것이라 옷장에는 없어도 계속 놓아 둔다.
	Unowned []string `json:"unowned,omitempty"`
}

// shownIn은 놓은 가구 가운데 지금 home에서 보여 줄 것이다. 자유 배치로 저장한 적이 없거나 home이 비었으면 nil이다.
func (l *homeLayout) shownIn(home json.RawMessage, owned map[string]bool) []homeItem {
	if l == nil || !hasJSONValue(home) {
		return nil
	}
	furniture := furnitureOf(home)
	shown := []homeItem{}
	for _, item := range l.Items {
		isInHome := slices.Contains(furniture, item.Name)
		isRemoved := !isInHome && slices.Contains(l.Base, item.Name)
		// home_items를 모르는 서버로 되돌린 사이에 커플이 풀리면 좌표만 남는다. 옷장도 같이 비므로 옷장에 없는 것은 숨긴다.
		isKept := isInHome || owned["home:"+item.Name] || slices.Contains(l.Unowned, item.Name)
		if !isRemoved && isKept {
			shown = append(shown, item)
		}
	}
	return shown
}

func furnitureOf(home json.RawMessage) []string {
	var body struct {
		Furniture []string `json:"furniture"`
	}
	_ = json.Unmarshal(home, &body)
	return body.Furniture
}

// placeableIn은 now의 방에 놓을 수 있는 상품 id다. 예전 상대가 사 줬던 꾸미기가 남은 방도 다른 곳만 고쳐 저장할 수 있게, 지금 놓여 있는 것은 갖고 있지 않아도 넣는다.
func placeableIn(now decoration, owned map[string]bool) map[string]bool {
	placeable := maps.Clone(owned)
	maps.Copy(placeable, now.placed())
	return placeable
}

// homeLayoutOf는 home과 같이 온 items를 검사해서 저장할 모양으로 바꾼다. before는 저장하기 전의 방이다.
func homeLayoutOf(items []homeItem, home json.RawMessage, before decoration, owned map[string]bool) (*homeLayout, error) {
	if len(items) > homeMaxItems {
		return nil, httpx.Error(http.StatusBadRequest, "가구는 200개까지 놓을 수 있어요")
	}
	layout := &homeLayout{Items: items, Base: furnitureOf(home)}
	placeable := placeableIn(before, owned)
	seen := map[string]bool{}
	for _, item := range items {
		id := "home:" + item.Name
		switch {
		case seen[item.Name]:
			return nil, httpx.Error(http.StatusBadRequest, "같은 가구는 하나만 놓을 수 있어요")
		case !isRoomCoord(item.X) || !isRoomCoord(item.Y):
			return nil, httpx.Error(http.StatusBadRequest, "가구를 놓지 못했어요. 다시 해 주세요")
		case !placeable[id]:
			return nil, httpx.Error(http.StatusConflict, "아직 사지 않은 꾸미기가 있어요. 상점에서 먼저 사 주세요")
		}
		seen[item.Name] = true
		if !owned[id] {
			layout.Unowned = append(layout.Unowned, item.Name)
		}
	}
	// 좌표가 없는 가구가 furniture에만 있으면 예전 화면에서 새로 놓은 것과 가릴 수 없다.
	if slices.ContainsFunc(layout.Base, func(name string) bool { return !seen[name] }) {
		return nil, httpx.Error(http.StatusBadRequest, "가구를 놓지 못했어요. 다시 해 주세요")
	}
	return layout, nil
}
