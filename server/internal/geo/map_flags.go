package geo

import (
	"context"
	"errors"
	"fmt"
	"net/http"
	"slices"
	"strings"
	"unicode/utf8"

	"github.com/jackc/pgx/v5"

	"thread-of-destiny/server/internal/core"
	"thread-of-destiny/server/internal/httpx"
)

const (
	// 커플마다 꽂아 둘 수 있는 깃발 수. 지도가 깃발로 덮이지 않게 막는다. 슈퍼 프리미엄이 꽂을 때는 따지지 않는다.
	MapFlagsMax = 50
	// 화면의 apps/web/src/features/map/components/MapFlags.tsx의 FLAG_NAME_MAX와 같아야 한다.
	FlagNameMaxRunes = 40
	// 화면의 FLAG_MEMO_MAX와 같아야 한다.
	flagMemoMaxRunes = 200
)

var ErrFlagsFull = httpx.Error(http.StatusConflict, "깃발은 50개까지 꽂을 수 있어요. 안 쓰는 깃발을 뽑아 주세요")

// FlagsLimit은 u가 깃발을 새로 꽂을 때 따질 커플의 깃발 수 한도다. 한도가 없는 슈퍼 프리미엄은 0이다.
func FlagsLimit(u core.User) int {
	if u.PremiumLevel.AtLeast(core.LevelSuper) {
		return 0
	}
	return MapFlagsMax
}

// 지도에 꽂은 깃발. 주소 검색에서 고른 곳이고 두 사람이 같이 본다.
type MapFlag struct {
	ID string `json:"id"`
	// 검색 결과의 이름이거나 꽂은 사람이 고쳐 쓴 이름
	Name    string  `json:"name"`
	Address string  `json:"address"`
	Lat     float64 `json:"lat"`
	Lng     float64 `json:"lng"`
	Mine    bool    `json:"mine"`
	// 깃발을 눌러 고른 색. 고르지 않았으면 빈 문자열이고 화면이 깃발 색 규칙(flagColors)대로 그린다.
	Color string `json:"color"`
	// 두 사람이 남긴 메모. 없으면 빈 문자열이다.
	Memo string `json:"memo"`
	// 깃발에 단 표시. flagMarkOrder 순서이고 없으면 빈 배열이다.
	Marks []string `json:"marks"`
	// 이 깃발을 갈 곳으로 고른 버킷리스트. 담은 순서이고 없으면 빈 배열이다.
	Buckets []core.LinkedBucket `json:"buckets"`
	// 지도에서 뽑았지만 버킷리스트의 위치라 남겨 둔 깃발. 지도에는 띄우지 않는다.
	Hidden bool `json:"hidden"`
}

func MapFlagsOf(ctx context.Context, q core.RowsQueryer, u core.User) ([]MapFlag, error) {
	rows, err := q.Query(ctx, `select g.id::text, g.name, g.address, g.lat, g.lng, g.user_id = $2, coalesce(g.color, ''), g.memo, g.marks, g.hidden, b.id::text, b.title, b.done_at is not null
		from map_flags g left join bucket_items b on b.flag_id = g.id where g.couple_id = $1 order by g.created_at, g.id, b.created_at, b.id`, *u.CoupleID, u.ID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	flags := []MapFlag{}
	for rows.Next() {
		var (
			f               = MapFlag{Buckets: []core.LinkedBucket{}}
			bucketID, title *string
			done            bool
		)
		if err := rows.Scan(&f.ID, &f.Name, &f.Address, &f.Lat, &f.Lng, &f.Mine, &f.Color, &f.Memo, &f.Marks, &f.Hidden, &bucketID, &title, &done); err != nil {
			return nil, err
		}
		// 버킷리스트를 여럿 이은 깃발은 버킷리스트마다 한 줄씩 와서 앞줄의 깃발에 모은다.
		if last := len(flags) - 1; last < 0 || flags[last].ID != f.ID {
			flags = append(flags, f)
		}
		if bucketID != nil && title != nil {
			flag := &flags[len(flags)-1]
			flag.Buckets = append(flag.Buckets, core.LinkedBucket{ID: *bucketID, Title: *title, Done: done})
		}
	}
	return flags, rows.Err()
}

func (a *Service) writeMapState(w http.ResponseWriter, r *http.Request) error {
	state, err := a.MapStateOf(r.Context(), a.DB, core.CurrentUser(r))
	if err != nil {
		return err
	}
	return httpx.WriteJSON(w, http.StatusOK, state)
}

const flagGone = "이미 뽑은 깃발이에요"

// updateFlag는 깃발 한 줄을 set대로 고치고 바뀐 지도를 돌려준다. set의 $3이 value다. 상대가 꽂은 것도 고칠 수 있다.
func (a *Service) updateFlag(w http.ResponseWriter, r *http.Request, set string, value any) error {
	tag, err := a.DB.Exec(r.Context(), `update map_flags set `+set+` where id::text = $1 and couple_id = $2`, r.PathValue("id"), core.CurrentUser(r).CoupleID, value)
	if err := httpx.Affected(tag, err, flagGone); err != nil {
		return err
	}
	return a.writeMapState(w, r)
}

// 깃발을 꽂은 답. 바뀐 지도에 꽂았거나 다시 띄운 깃발의 id를 얹는다.
type plantedFlag struct {
	mapState
	FlagID string `json:"flagId"`
}

func (a *Service) writePlantedFlag(w http.ResponseWriter, r *http.Request, id string) error {
	state, err := a.MapStateOf(r.Context(), a.DB, core.CurrentUser(r))
	if err != nil {
		return err
	}
	return httpx.WriteJSON(w, http.StatusOK, plantedFlag{state, id})
}

// POST /api/map/flags — 주소 검색에서 고른 곳에 깃발을 꽂는다. name은 검색 결과의 이름을 고쳐 쓴 것일 수 있고, marks는 꽂으면서 단 표시다.
// quiet면 상대에게 알리지 않는다. 먹도감이나 일정만 붙은 자리의 색이나 메모를 고칠 때 화면이 그 자리에 깃발을 저절로 꽂으면서 보낸다.
// 뽑아 둔 깃발 자리면 새로 꽂지 않고 그 깃발을 다시 띄워서, 답의 flagId가 가장 나중에 꽂은 깃발이 아닐 수 있다.
func (a *Service) HandlePlantFlag(w http.ResponseWriter, r *http.Request) error {
	var body struct {
		Name    string  `json:"name"`
		Address string  `json:"address"`
		Lat     float64 `json:"lat"`
		Lng     float64 `json:"lng"`
		// 비었거나 없으면 깃발 색 규칙을 따른다.
		Color string   `json:"color"`
		Memo  string   `json:"memo"`
		Marks []string `json:"marks"`
		Quiet bool     `json:"quiet"`
	}
	if err := httpx.ReadJSON(r, &body, 1<<10); err != nil {
		return err
	}
	color, ok := cleanFlagColor(body.Color)
	if !ok {
		return httpx.Error(http.StatusBadRequest, flagColorError)
	}
	memo, ok := cleanFlagMemo(body.Memo)
	if !ok {
		return httpx.Error(http.StatusBadRequest, flagMemoError)
	}
	marks, ok := cleanFlagMarks(body.Marks)
	if !ok {
		return httpx.Error(http.StatusBadRequest, flagMarksError)
	}
	name, address := strings.TrimSpace(body.Name), strings.TrimSpace(body.Address)
	if !validFlagName(name) {
		return httpx.Error(http.StatusBadRequest, flagNameError)
	}
	if utf8.RuneCountInString(address) > core.LocationLabelMaxRunes || !core.ValidCoordinate(body.Lat, body.Lng) {
		return httpx.Error(http.StatusBadRequest, "위치가 올바르지 않아요")
	}
	u := core.CurrentUser(r)
	lat, lng := core.RoundCoordinate(body.Lat), core.RoundCoordinate(body.Lng)
	var id string
	// 뽑아 둔 깃발 자리에 다시 꽂으면 그 깃발을 다시 띄워서 이어 둔 버킷리스트가 그대로 붙는다.
	err := a.DB.QueryRow(r.Context(), `update map_flags set hidden = false, name = $4, address = $5, color = coalesce(nullif($6, ''), color),
			memo = case when $7 = '' then memo else $7 end, marks = case when cardinality($8::text[]) = 0 then marks else $8 end
		where id = (select id from map_flags where couple_id = $1 and hidden and lat = $2 and lng = $3 order by created_at limit 1)
		returning id::text`, *u.CoupleID, lat, lng, name, address, color, memo, marks).Scan(&id)
	if err == nil {
		return a.writePlantedFlag(w, r, id)
	}
	if !errors.Is(err, pgx.ErrNoRows) {
		return err
	}
	err = a.DB.QueryRow(r.Context(), `insert into map_flags (couple_id, user_id, name, address, lat, lng, color, memo, marks)
		select $1, $2, $3, $4, $5, $6, nullif($8, ''), $9, $10 where $7 = 0 or (select count(*) from map_flags where couple_id = $1 and not hidden) < $7 returning id::text`,
		*u.CoupleID, u.ID, name, address, lat, lng, FlagsLimit(u), color, memo, marks).Scan(&id)
	if errors.Is(err, pgx.ErrNoRows) {
		return ErrFlagsFull
	}
	if err != nil {
		return err
	}
	if !body.Quiet {
		a.flagPushes.Add(u.ID, flagPush{from: u, id: id}, a.Now(), a.sendFlagPush)
	}
	return a.writePlantedFlag(w, r, id)
}

const flagNameError = "깃발 이름을 40자 안으로 적어 주세요"

func validFlagName(name string) bool {
	return name != "" && utf8.RuneCountInString(name) <= FlagNameMaxRunes
}

// PUT /api/map/flags/{id}/name — 깃발 이름을 고친다. 상대가 꽂은 것도 고칠 수 있다.
func (a *Service) HandleRenameFlag(w http.ResponseWriter, r *http.Request) error {
	var body struct {
		Name string `json:"name"`
	}
	if err := httpx.ReadJSON(r, &body, 1<<10); err != nil {
		return err
	}
	name := strings.TrimSpace(body.Name)
	if !validFlagName(name) {
		return httpx.Error(http.StatusBadRequest, flagNameError)
	}
	return a.updateFlag(w, r, `name = $3`, name)
}

const flagColorError = "색이 올바르지 않아요"

// cleanFlagColor는 #rrggbb를 소문자로 맞춘다. 빈 문자열은 깃발 색 규칙을 따른다는 뜻이라 그대로 받는다.
func cleanFlagColor(raw string) (string, bool) {
	color := strings.ToLower(strings.TrimSpace(raw))
	return color, color == "" || core.HexColor.MatchString(color)
}

var flagMemoError = fmt.Sprintf("메모는 %d자까지 쓸 수 있어요", flagMemoMaxRunes)

// cleanFlagMemo는 앞뒤 공백을 다듬는다. 빈 메모는 메모를 지운다는 뜻이다.
func cleanFlagMemo(raw string) (string, bool) {
	memo := strings.TrimSpace(raw)
	return memo, utf8.RuneCountInString(memo) <= flagMemoMaxRunes
}

// PUT /api/map/flags/{id}/memo — 깃발 메모를 고친다. 빈 문자열이면 지운다. 상대가 꽂은 것도 고칠 수 있다.
func (a *Service) HandleMemoFlag(w http.ResponseWriter, r *http.Request) error {
	var body struct {
		Memo string `json:"memo"`
	}
	if err := httpx.ReadJSON(r, &body, 2<<10); err != nil {
		return err
	}
	memo, ok := cleanFlagMemo(body.Memo)
	if !ok {
		return httpx.Error(http.StatusBadRequest, flagMemoError)
	}
	return a.updateFlag(w, r, `memo = $3`, memo)
}

const flagMarksError = "표시가 올바르지 않아요"

// 화면이 이 순서로 배지를 그린다. apps/web/src/features/map/api.ts의 FLAG_MARKS와 같아야 한다.
var flagMarkOrder = []string{"visited", "star", "heart"}

// cleanFlagMarks는 겹친 것을 빼고 flagMarkOrder 순서로 맞춘다. 모르는 표시가 섞여 있으면 false다.
func cleanFlagMarks(raw []string) ([]string, bool) {
	wanted := map[string]bool{}
	for _, mark := range raw {
		if !slices.Contains(flagMarkOrder, mark) {
			return nil, false
		}
		wanted[mark] = true
	}
	marks := []string{}
	for _, mark := range flagMarkOrder {
		if wanted[mark] {
			marks = append(marks, mark)
		}
	}
	return marks, true
}

// PUT /api/map/flags/{id}/marks — 깃발에 단 표시를 통째로 바꾼다. 빈 배열이면 모두 뗀다. 상대가 꽂은 것도 바꿀 수 있다.
func (a *Service) HandleMarkFlag(w http.ResponseWriter, r *http.Request) error {
	var body struct {
		Marks []string `json:"marks"`
	}
	if err := httpx.ReadJSON(r, &body, 1<<10); err != nil {
		return err
	}
	marks, ok := cleanFlagMarks(body.Marks)
	if !ok {
		return httpx.Error(http.StatusBadRequest, flagMarksError)
	}
	return a.updateFlag(w, r, `marks = $3`, marks)
}

// PUT /api/map/flags/{id}/color — 깃발 색을 바꾼다. 빈 문자열이면 깃발 색 규칙을 따르게 되돌린다. 상대가 꽂은 것도 바꿀 수 있다.
func (a *Service) HandleColorFlag(w http.ResponseWriter, r *http.Request) error {
	var body struct {
		Color string `json:"color"`
	}
	if err := httpx.ReadJSON(r, &body, 1<<10); err != nil {
		return err
	}
	color, ok := cleanFlagColor(body.Color)
	if !ok {
		return httpx.Error(http.StatusBadRequest, flagColorError)
	}
	return a.updateFlag(w, r, `color = nullif($3, '')`, color)
}

// DELETE /api/map/flags/{id} — 깃발을 뽑는다. 상대가 꽂은 것도 뽑을 수 있다.
func (a *Service) HandleRemoveFlag(w http.ResponseWriter, r *http.Request) error {
	found, err := pullFlag(r.Context(), a.DB, *core.CurrentUser(r).CoupleID, r.PathValue("id"))
	if err != nil {
		return err
	}
	if !found {
		return httpx.Error(http.StatusNotFound, flagGone)
	}
	return a.writeMapState(w, r)
}

// pullFlag는 깃발을 지도에서 뺀다. 버킷리스트가 위치로 쓰는 깃발은 숨기기만 하고, 아니면 지운다. 이미 뽑았으면 found가 false다.
func pullFlag(ctx context.Context, q core.Execer, coupleID, id string) (found bool, err error) {
	tag, err := q.Exec(ctx, `update map_flags g set hidden = true
		where g.id::text = $1 and g.couple_id = $2 and not g.hidden and exists (select 1 from bucket_items b where b.flag_id = g.id)`, id, coupleID)
	if err != nil || tag.RowsAffected() > 0 {
		return tag.RowsAffected() > 0, err
	}
	tag, err = q.Exec(ctx, `delete from map_flags where id::text = $1 and couple_id = $2 and not hidden`, id, coupleID)
	return tag.RowsAffected() > 0, err
}

// DropOrphanFlags는 버킷리스트가 떨어져 나가 더 쓸 데가 없는 숨긴 깃발을 지운다.
func DropOrphanFlags(ctx context.Context, q core.Execer, coupleID string) error {
	_, err := q.Exec(ctx, `delete from map_flags g where g.couple_id = $1 and g.hidden and not exists (select 1 from bucket_items b where b.flag_id = g.id)`, coupleID)
	return err
}

// POST /api/map/pull — 지도의 한 자리를 뽑는다. 깃발은 pullFlag대로 빼고, 그 자리의 먹도감 음식과 일정 장소는 장소를 그대로 둔 채 지도에서만 뺀다.
// 일정은 장소가 여럿일 수 있어서 일정이 아니라 그 자리의 일정 장소(schedulePlaceIds)를 받는다.
func (a *Service) HandlePullPlace(w http.ResponseWriter, r *http.Request) error {
	var body struct {
		FlagID           string   `json:"flagId"`
		FoodIDs          []string `json:"foodIds"`
		SchedulePlaceIDs []string `json:"schedulePlaceIds"`
	}
	if err := httpx.ReadJSON(r, &body, 16<<10); err != nil {
		return err
	}
	ctx := r.Context()
	coupleID := *core.CurrentUser(r).CoupleID
	tx, err := a.DB.Begin(ctx)
	if err != nil {
		return err
	}
	defer tx.Rollback(ctx)
	if body.FlagID != "" {
		if _, err := pullFlag(ctx, tx, coupleID, body.FlagID); err != nil {
			return err
		}
	}
	if _, err := tx.Exec(ctx, `update food_items set map_hidden = true where couple_id = $1 and id::text = any($2)`, coupleID, body.FoodIDs); err != nil {
		return err
	}
	if _, err := tx.Exec(ctx, `update schedule_places p set map_hidden = true from schedules s
		where s.id = p.schedule_id and s.couple_id = $1 and p.id::text = any($2)`, coupleID, body.SchedulePlaceIDs); err != nil {
		return err
	}
	if err := tx.Commit(ctx); err != nil {
		return err
	}
	return a.writeMapState(w, r)
}

// PUT /api/map/flags/{id}/shown — 버킷리스트 때문에 숨겨 둔 깃발을 지도에 다시 꽂는다.
func (a *Service) HandleShowFlag(w http.ResponseWriter, r *http.Request) error {
	return a.showOnMap(w, r, `update map_flags set hidden = false where id::text = $1 and couple_id = $2`)
}

// PUT /api/foods/{id}/shown — 지도에서 뽑은 음식을 다시 띄운다.
func (a *Service) HandleShowFood(w http.ResponseWriter, r *http.Request) error {
	return a.showOnMap(w, r, `update food_items set map_hidden = false where id::text = $1 and couple_id = $2 and place_lat is not null`)
}

// PUT /api/schedule-places/{id}/shown — 지도에서 뽑은 일정 장소를 다시 띄운다.
func (a *Service) HandleShowSchedulePlace(w http.ResponseWriter, r *http.Request) error {
	return a.showOnMap(w, r, `update schedule_places p set map_hidden = false from schedules s
		where p.id::text = $1 and s.id = p.schedule_id and s.couple_id = $2 and p.lat is not null`)
}

func (a *Service) showOnMap(w http.ResponseWriter, r *http.Request, update string) error {
	tag, err := a.DB.Exec(r.Context(), update, r.PathValue("id"), core.CurrentUser(r).CoupleID)
	if err := httpx.Affected(tag, err, "지도에 다시 꽂을 장소를 찾지 못했어요"); err != nil {
		return err
	}
	return httpx.NoContent(w)
}
