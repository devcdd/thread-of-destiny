package pet

import (
	"cmp"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"maps"
	"net/http"
	"reflect"
	"slices"
	"strings"
	"time"

	"github.com/jackc/pgx/v5"

	"thread-of-destiny/server/internal/core"
	"thread-of-destiny/server/internal/httpx"
)

// 꾸며 준 것은 이만큼 지나면 '나' 화면에서 고맙다고 하지 않아도 사라진다.
const makeoverTTL = 7 * 24 * time.Hour

// 상대가 돌보는 내 캐릭터가 나오는 '나' 화면. 내 캐릭터 일로 온 소식을 누르면 여기로 간다.
const myPetPath = "/gifts/pet?view=mine"

// decoration은 캐릭터 하나의 모습과 방이다. 꾸민 적이 없는 쪽은 비어 있다.
type decoration struct {
	character, home json.RawMessage
	// homeItems는 home에 자유롭게 놓은 가구다. 좌표를 모르는 화면이 보냈거나 자유 배치로 저장한 적이 없으면 nil이다.
	homeItems []homeItem
}

// makeover는 상대가 꾸며 준 일이다. target은 알림에서 text 앞에 붙이는 말이고, '나' 화면은 text만 쓴다.
type makeover struct {
	target, text string
	items        []string
	bought       []string
}

// petMakeover는 '나' 화면에 보여 줄, 아직 고맙다고 하지 않은 꾸며 준 것이다.
type petMakeover struct {
	// "트렌치코트를 사 줬어요"처럼 앞에 상대 이름만 붙이면 되는 말
	Text string    `json:"text"`
	At   time.Time `json:"at"`
}

// decoratePartner는 내가 키우는 상대 캐릭터의 모습이나 방을 next로 바꾸고, 달라졌으면 상대에게 알린다. 바꾼 뒤의 모습을 돌려준다.
func (a *Service) decoratePartner(r *http.Request, next decoration) (after decoration, err error) {
	ctx := r.Context()
	u := core.CurrentUser(r)
	tx, err := a.DB.Begin(ctx)
	if err != nil {
		return after, err
	}
	defer tx.Rollback(ctx)
	partner, err := a.PartnerID(ctx, tx, u)
	if err != nil {
		return after, err
	}
	owned, err := ownedItemsOf(ctx, tx, partner)
	if err != nil {
		return after, err
	}
	after, made, err := a.decorate(ctx, tx, partner, next, owned, nil)
	if err != nil {
		return after, err
	}
	if err := tx.Commit(ctx); err != nil {
		return after, err
	}
	a.tellMakeover(ctx, u, made)
	return after, nil
}

// decorate는 partner의 캐릭터와 방을 next로 바꾼다. next에서 빈 쪽은 그대로 둔다.
// 바꾼 뒤의 모습과, 화면에서 달라지는 것이 있으면 적어 둔 것을 돌려준다. 없으면 made가 nil이다. bought는 이번에 같이 산 것이다.
func (a *Service) decorate(ctx context.Context, tx pgx.Tx, partner string, next decoration, owned map[string]bool, bought []shopItem) (after decoration, made *makeover, err error) {
	// 두 기기에서 같이 저장해도 앞서 저장한 모습과 견주게 잠근다.
	var before decoration
	var layout *homeLayout
	if err := tx.QueryRow(ctx, `select character, home, home_items from users where id = $1 for no key update`, partner).Scan(&before.character, &before.home, &layout); err != nil {
		return after, nil, err
	}
	before.homeItems = layout.shownIn(before.home, owned)
	after = before
	if next.character != nil {
		if err := checkCharacterItems(ctx, tx, partner, next.character, owned); err != nil {
			return after, nil, err
		}
		after.character = next.character
	}
	if next.home != nil {
		if err := checkHomeItems(ctx, tx, partner, next.home, owned); err != nil {
			return after, nil, err
		}
		// 좌표를 모르는 화면이 저장하면 home_items는 그대로 둔다. 숨어 있던 가구의 자리가 지워지지 않는다.
		if next.homeItems != nil {
			if layout, err = homeLayoutOf(next.homeItems, next.home, before, owned); err != nil {
				return after, nil, err
			}
			if _, err := tx.Exec(ctx, `update users set home_items = $2 where id = $1`, partner, layout); err != nil {
				return after, nil, err
			}
		}
		after.home, after.homeItems = next.home, layout.shownIn(next.home, owned)
	}
	if _, err := tx.Exec(ctx, `update users set character = $2, home = $3 where id = $1`, partner, []byte(after.character), []byte(after.home)); err != nil {
		return after, nil, err
	}
	if made = makeoverOf(before, after, bought); made == nil {
		return after, nil, nil
	}
	return after, made, a.recordMakeover(ctx, tx, partner, made)
}

// makeoverOf는 before에서 after로 바꾼 일을 말로 적는다. 달라진 것이 없으면 nil이다. 가구를 옮기거나 뒤집기만 한 것은 달라진 것으로 보지 않는다.
func makeoverOf(before, after decoration, bought []shopItem) *makeover {
	isLookSame := isSameJSON(before.character, after.character)
	if isLookSame && maps.Equal(before.placed(), after.placed()) {
		return nil
	}
	used := before.items()
	made := &makeover{items: []string{}, bought: []string{}}
	for id := range after.items() {
		if used[id] {
			continue
		}
		made.items = append(made.items, id)
		if slices.ContainsFunc(bought, func(item shopItem) bool { return item.ID == id }) {
			made.bought = append(made.bought, id)
		}
	}
	made.target, made.text = describeMakeover(made.items, made.bought)
	if len(made.items) == 0 && isLookSame {
		made.target = "내 캐릭터 방을"
	}
	return made
}

// items는 입고 있거나 방에 놓인 상점 상품 id다. 처음부터 있던 옷과 벽지는 뺀다.
func (d decoration) items() map[string]bool {
	used := d.placed()
	worn, _ := wornItemsOf(d.character)
	for _, id := range worn {
		if !freeItems[id] {
			used[id] = true
		}
	}
	return used
}

// placed는 방에 놓인 상점 상품 id다.
func (d decoration) placed() map[string]bool {
	placed := map[string]bool{}
	ids, _ := homeItemsOf(d.home)
	for _, id := range ids {
		if !freeItems[id] {
			placed[id] = true
		}
	}
	for _, item := range d.homeItems {
		placed["home:"+item.Name] = true
	}
	return placed
}

func isSameJSON(a, b json.RawMessage) bool {
	var x, y any
	_ = json.Unmarshal(a, &x)
	_ = json.Unmarshal(b, &y)
	return reflect.DeepEqual(x, y)
}

// describeMakeover는 새로 입히거나 놓은 것 가운데 가장 비싼 것의 이름을 부른다. 산 것이 있으면 산 것만 말해서, 모아 둔 실타래를 쓴 것을 받은 사람이 알게 한다.
func describeMakeover(ids, bought []string) (target, text string) {
	if items := byPrice(bought); len(items) > 0 {
		return "내 캐릭터에게", core.Josa(titleOf(items), "을", "를") + " 사 줬어요"
	}
	items := byPrice(ids)
	if len(items) == 0 {
		return "내 캐릭터를", "새로 꾸며 줬어요"
	}
	title := titleOf(items)
	if len(items) > 1 {
		return "내 캐릭터를", core.JosaRo(title) + " 꾸며 줬어요"
	}
	slot, _, _ := strings.Cut(items[0].ID, ":")
	switch slot {
	case "hat", "glasses":
		return "내 캐릭터에게", core.Josa(title, "을", "를") + " 씌워 줬어요"
	case "held":
		return "내 캐릭터에게", core.Josa(title, "을", "를") + " 쥐여 줬어요"
	case "home":
		return "내 캐릭터 방에", core.Josa(title, "을", "를") + " 놓아 줬어요"
	case "wall", "pattern", "floor", "curtain":
		return "내 캐릭터 방을", core.JosaRo(title) + " 바꿔 줬어요"
	}
	return "내 캐릭터에게", core.Josa(title, "을", "를") + " 입혀 줬어요"
}

// byPrice는 상품을 비싼 것부터 늘어놓는다. 상점에서 뺀 것은 부를 이름이 없어서 건너뛴다.
func byPrice(ids []string) []shopItem {
	var items []shopItem
	for _, id := range ids {
		if item, ok := FindShopItem(id); ok {
			items = append(items, item)
		}
	}
	slices.SortFunc(items, func(a, b shopItem) int { return cmp.Or(b.Price-a.Price, strings.Compare(a.ID, b.ID)) })
	return items
}

// recordMakeover는 owner의 '나' 화면에 보여 줄 것을 적는다. 아직 고맙다고 하지 않은 것이 있으면 이어서 적는다.
func (a *Service) recordMakeover(ctx context.Context, tx pgx.Tx, owner string, made *makeover) error {
	now := a.Now()
	_, err := tx.Exec(ctx, `insert into pet_makeovers as last (user_id, items, bought, made_at) values ($1, $2, $3, $4)
		on conflict (user_id) do update set made_at = excluded.made_at, thanked_at = null,
			items = case when last.thanked_at is null and last.made_at > $5 then array(select distinct unnest(last.items || excluded.items)) else excluded.items end,
			bought = case when last.thanked_at is null and last.made_at > $5 then array(select distinct unnest(last.bought || excluded.bought)) else excluded.bought end`,
		owner, made.items, made.bought, now, now.Add(-makeoverTTL))
	return err
}

// petMakeoverOf는 owner가 아직 고맙다고 하지 않은 꾸며 준 것이다. 그 뒤에 벗기거나 치운 것은 빼고 말한다.
func (a *Service) petMakeoverOf(ctx context.Context, q core.Queryer, owner string, now decoration) (*petMakeover, error) {
	var items, bought []string
	var made petMakeover
	err := q.QueryRow(ctx, `select items, bought, made_at from pet_makeovers where user_id = $1 and thanked_at is null and made_at > $2`,
		owner, a.Now().Add(-makeoverTTL)).Scan(&items, &bought, &made.At)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	used := now.items()
	isGone := func(id string) bool { return !used[id] }
	_, made.Text = describeMakeover(slices.DeleteFunc(items, isGone), slices.DeleteFunc(bought, isGone))
	return &made, nil
}

// tellMakeover는 꾸며 준 것을 캐릭터 주인에게 하루에 한 번까지 알린다. 그날 더 꾸며 준 것은 '나' 화면에서 본다.
func (a *Service) tellMakeover(ctx context.Context, u core.User, made *makeover) {
	if made == nil {
		return
	}
	a.tellDaily(ctx, u, dailyDress, core.PushNote{Kind: core.PushPet, Body: fmt.Sprintf("%s님이 %s %s", u.Nickname, made.target, made.text), Path: myPetPath, Thread: "pet"})
}

// POST /api/pet/thanks — 상대가 내 캐릭터를 꾸며 준 것에 고맙다고 한다. 꾸며 준 것마다 한 번만 알리고, 두 번 눌러도 오류로 답하지 않는다.
func (a *Service) HandleThankPetMakeover(w http.ResponseWriter, r *http.Request) error {
	ctx := r.Context()
	u := core.CurrentUser(r)
	if a.IsQuiet(ctx, u) {
		return httpx.Error(http.StatusConflict, "살금살금 모드를 끄면 고맙다고 할 수 있어요")
	}
	now := a.Now()
	tag, err := a.DB.Exec(ctx, `update pet_makeovers set thanked_at = $2 where user_id = $1 and thanked_at is null and made_at > $3`, u.ID, now, now.Add(-makeoverTTL))
	if err != nil {
		return err
	}
	if tag.RowsAffected() > 0 {
		a.NotifyPartner(u, core.PushNote{Kind: core.PushPet, Body: u.Nickname + "님이 꾸며 줘서 고맙대요", Path: "/gifts/pet", Thread: "pet"})
	}
	return httpx.NoContent(w)
}
