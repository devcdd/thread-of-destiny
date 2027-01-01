package pet

import (
	"context"
	"net/http"
	"slices"
	"strings"

	"github.com/jackc/pgx/v5"

	"thread-of-destiny/server/internal/core"
	"thread-of-destiny/server/internal/httpx"
)

// 우리 방은 두 사람이 함께 꾸미는 방이다. 한 사람이 통째로 저장하는 각자의 방(users.home, users.home_items)과 달리 가구마다 한 줄씩 저장해서
// 둘이 동시에 꾸며도 서로 다른 가구를 만지는 동안에는 덮어쓰지 않는다.

const sharedRoomMaxItems = 80

// isRoomCoord는 방 그림보다 넉넉한 범위 안의 좌표인지 본다. 자리가 맞는지는 화면이 정하고, 여기서는 터무니없는 값만 막는다.
func isRoomCoord(v int) bool { return v >= -2000 && v <= 2000 }

type sharedRoomItem struct {
	ID      string `json:"id"`
	Name    string `json:"name"`
	X       int    `json:"x"`
	Y       int    `json:"y"`
	Flipped bool   `json:"flip"`
}

type sharedRoomLook struct {
	Wall    string `json:"wall"`
	Pattern string `json:"pattern"`
	Floor   string `json:"floor"`
	Curtain string `json:"curtain"`
}

// itemIDs는 고른 칸의 상품 id다. 비어 있는 칸은 바꾸지 않는 칸이라 뺀다.
func (l sharedRoomLook) itemIDs() []string {
	var ids []string
	for _, s := range []struct{ slot, name string }{{"wall", l.Wall}, {"pattern", l.Pattern}, {"floor", l.Floor}, {"curtain", l.Curtain}} {
		if s.name != "" {
			ids = append(ids, s.slot+":"+s.name)
		}
	}
	return ids
}

type sharedRoom struct {
	sharedRoomLook
	// Items는 겹쳤을 때 아래에 오는 것부터다.
	Items []sharedRoomItem `json:"items"`
	// Stock은 놓을 수 있는 가구의 수다. 이미 놓은 것도 센다.
	Stock map[string]int `json:"stock"`
	// Looks는 고를 수 있는 벽지, 무늬, 바닥, 커튼의 상품 id다.
	Looks []string `json:"looks"`
}

// 산 가구가 없는 두 사람도 바로 꾸며 볼 수 있게 우리 방에만 하나씩 주는 기본 가구와, 방을 처음 열었을 때 놓여 있는 자리다.
var sharedRoomStarters = []sharedRoomItem{
	{Name: "frame", X: 271, Y: 60},
	{Name: "shelf", X: -62, Y: 224},
	{Name: "plant", X: 572, Y: 226},
	{Name: "rug", X: 271, Y: 372},
	{Name: "sofa", X: 271, Y: 262},
	{Name: "lamp", X: 398, Y: 236},
}

// sharedRoomStock은 두 사람이 가진 것과 기본 가구를 합친, 우리 방에 쓸 수 있는 가구의 수와 벽지 같은 것의 id다.
func sharedRoomStock(ctx context.Context, q core.RowsQueryer, coupleID string) (stock map[string]int, looks []string, err error) {
	rows, err := q.Query(ctx, `select item from character_items i join users u on u.id = i.user_id where u.couple_id = $1`, coupleID)
	if err != nil {
		return nil, nil, err
	}
	owned, err := pgx.CollectRows(rows, pgx.RowTo[string])
	if err != nil {
		return nil, nil, err
	}
	stock = map[string]int{}
	for _, item := range sharedRoomStarters {
		stock[item.Name]++
	}
	for id := range freeItems {
		if isRoomLook(id) {
			looks = append(looks, id)
		}
	}
	for _, id := range owned {
		if name, ok := strings.CutPrefix(id, "home:"); ok {
			stock[name]++
		} else if isRoomLook(id) {
			looks = append(looks, id)
		}
	}
	slices.Sort(looks)
	return stock, slices.Compact(looks), nil
}

func isRoomLook(id string) bool {
	slot, _, _ := strings.Cut(id, ":")
	return slot == "wall" || slot == "pattern" || slot == "floor" || slot == "curtain"
}

// openSharedRoom은 우리 방이 아직 없으면 기본 가구를 놓아서 만든다. 둘이 동시에 처음 열어도 한 번만 놓인다.
func openSharedRoom(ctx context.Context, tx pgx.Tx, coupleID string) error {
	tag, err := tx.Exec(ctx, `insert into shared_rooms (couple_id) values ($1) on conflict (couple_id) do nothing`, coupleID)
	if err != nil || tag.RowsAffected() == 0 {
		return err
	}
	for _, item := range sharedRoomStarters {
		if _, err := tx.Exec(ctx, `insert into shared_room_items (id, couple_id, name, x, y) values (gen_random_uuid(), $1, $2, $3, $4)`, coupleID, item.Name, item.X, item.Y); err != nil {
			return err
		}
	}
	return nil
}

func readSharedRoom(ctx context.Context, tx pgx.Tx, coupleID string) (*sharedRoom, error) {
	room := &sharedRoom{}
	if err := tx.QueryRow(ctx, `select wall, pattern, floor, curtain from shared_rooms where couple_id = $1`, coupleID).Scan(&room.Wall, &room.Pattern, &room.Floor, &room.Curtain); err != nil {
		return nil, err
	}
	rows, err := tx.Query(ctx, `select id::text, name, x, y, is_flipped from shared_room_items where couple_id = $1 order by seq`, coupleID)
	if err != nil {
		return nil, err
	}
	if room.Items, err = pgx.CollectRows(rows, pgx.RowToStructByPos[sharedRoomItem]); err != nil {
		return nil, err
	}
	room.Stock, room.Looks, err = sharedRoomStock(ctx, tx, coupleID)
	return room, err
}

// GET /api/pet/room — 우리 방을 읽는다. 처음 열면 기본 가구가 놓인 방을 만든다.
func (a *Service) HandleGetSharedRoom(w http.ResponseWriter, r *http.Request) error {
	ctx, coupleID := r.Context(), *core.CurrentUser(r).CoupleID
	tx, err := a.DB.Begin(ctx)
	if err != nil {
		return err
	}
	defer tx.Rollback(ctx)
	if err := openSharedRoom(ctx, tx, coupleID); err != nil {
		return err
	}
	room, err := readSharedRoom(ctx, tx, coupleID)
	if err != nil {
		return err
	}
	if err := tx.Commit(ctx); err != nil {
		return err
	}
	return httpx.WriteJSON(w, http.StatusOK, room)
}

// sharedRoomEdit은 한 번에 저장할 바뀐 것이다. 놓거나 옮기거나 뒤집은 가구는 Put, 치운 가구는 Remove에 담고 Look에는 벽지, 무늬, 바닥, 커튼 가운데 바꾼 칸만 온다.
type sharedRoomEdit struct {
	Look   *sharedRoomLook  `json:"look"`
	Put    []sharedRoomItem `json:"put"`
	Remove []string         `json:"remove"`
}

func (e sharedRoomEdit) check() error {
	if (e.Look == nil || len(e.Look.itemIDs()) == 0) && len(e.Put) == 0 && len(e.Remove) == 0 {
		return httpx.Error(http.StatusBadRequest, "바뀐 것이 없어요")
	}
	if len(e.Put) > sharedRoomMaxItems || len(e.Remove) > sharedRoomMaxItems {
		return httpx.Error(http.StatusBadRequest, "한 번에 너무 많이 바꿨어요")
	}
	for _, item := range e.Put {
		if _, ok := FindShopItem("home:" + item.Name); !ok || !roomItemID.MatchString(item.ID) || !isRoomCoord(item.X) || !isRoomCoord(item.Y) {
			return httpx.Error(http.StatusBadRequest, "가구를 놓지 못했어요. 다시 해 주세요")
		}
	}
	for _, id := range e.Remove {
		if !roomItemID.MatchString(id) {
			return httpx.Error(http.StatusBadRequest, "가구를 치우지 못했어요. 다시 해 주세요")
		}
	}
	return nil
}

// 화면이 만든 가구의 id. 대화의 말과 같은 모양이다.
var roomItemID = meetTalkID

// POST /api/pet/room — 우리 방에서 바꾼 것을 저장하고 바뀐 방을 돌려준다. 상대에게는 하루에 한 번만 알린다.
func (a *Service) HandleEditSharedRoom(w http.ResponseWriter, r *http.Request) error {
	var edit sharedRoomEdit
	if err := httpx.ReadJSON(r, &edit, 32<<10); err != nil {
		return err
	}
	if err := edit.check(); err != nil {
		return err
	}
	ctx, u := r.Context(), core.CurrentUser(r)
	room, err := a.editSharedRoom(ctx, *u.CoupleID, edit)
	if err != nil {
		return err
	}
	// 만나기에 와 있는 상대는 바뀌는 것을 바로 보고 있어서 알리지 않고, 오늘 차례도 남겨 둔다.
	if (edit.Look != nil || len(edit.Put) > 0) && a.meet.partnerOf(*u.CoupleID, u.ID, a.Now()) == nil {
		a.tellDaily(ctx, u, dailyRoom, core.PushNote{Kind: core.PushPet, Body: u.Nickname + "님이 우리 방을 꾸미고 있어요", Path: "/gifts/pet/meet?at=ourRoom", Thread: "pet"})
	}
	return httpx.WriteJSON(w, http.StatusOK, room)
}

func (a *Service) editSharedRoom(ctx context.Context, coupleID string, edit sharedRoomEdit) (*sharedRoom, error) {
	tx, err := a.DB.Begin(ctx)
	if err != nil {
		return nil, err
	}
	defer tx.Rollback(ctx)
	// 하나 남은 가구를 둘이 동시에 놓으면 한쪽만 놓이게 줄을 세운다.
	if err := lockCouple(ctx, tx, coupleID); err != nil {
		return nil, err
	}
	if err := openSharedRoom(ctx, tx, coupleID); err != nil {
		return nil, err
	}
	if look := edit.Look; look != nil {
		if _, err := tx.Exec(ctx, `update shared_rooms set wall = coalesce(nullif($2, ''), wall), pattern = coalesce(nullif($3, ''), pattern),
			floor = coalesce(nullif($4, ''), floor), curtain = coalesce(nullif($5, ''), curtain) where couple_id = $1`, coupleID, look.Wall, look.Pattern, look.Floor, look.Curtain); err != nil {
			return nil, err
		}
	}
	if len(edit.Remove) > 0 {
		if _, err := tx.Exec(ctx, `delete from shared_room_items where couple_id = $1 and id = any($2::uuid[])`, coupleID, edit.Remove); err != nil {
			return nil, err
		}
	}
	for _, item := range edit.Put {
		tag, err := tx.Exec(ctx, `insert into shared_room_items as i (id, couple_id, name, x, y, is_flipped) values ($1, $2, $3, $4, $5, $6)
			on conflict (id) do update set x = excluded.x, y = excluded.y, is_flipped = excluded.is_flipped, seq = excluded.seq
			where i.couple_id = excluded.couple_id and i.name = excluded.name`,
			item.ID, coupleID, item.Name, item.X, item.Y, item.Flipped)
		if err != nil {
			return nil, err
		}
		if tag.RowsAffected() == 0 {
			return nil, httpx.Error(http.StatusConflict, "가구를 놓지 못했어요. 다시 해 주세요")
		}
	}
	room, err := readSharedRoom(ctx, tx, coupleID)
	if err != nil {
		return nil, err
	}
	if edit.Look != nil {
		for _, id := range edit.Look.itemIDs() {
			if !slices.Contains(room.Looks, id) {
				return nil, httpx.Error(http.StatusConflict, "아직 사지 않은 꾸미기가 있어요. 상점에서 먼저 사 주세요")
			}
		}
	}
	if len(edit.Put) > 0 {
		if len(room.Items) > sharedRoomMaxItems {
			return nil, httpx.Error(http.StatusConflict, "가구는 80개까지 놓을 수 있어요")
		}
		placed := map[string]int{}
		for _, item := range room.Items {
			placed[item.Name]++
		}
		for _, item := range edit.Put {
			if placed[item.Name] > room.Stock[item.Name] {
				return nil, httpx.Error(http.StatusConflict, "남은 가구가 없어요. 상대가 방금 놓았을 수 있어요")
			}
		}
	}
	return room, tx.Commit(ctx)
}
