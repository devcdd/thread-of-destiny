package main

import (
	"context"
	"errors"
	"fmt"
	"net/http"
	"regexp"
	"slices"
	"strings"
	"unicode/utf8"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"
)

const (
	// 커플마다 꽂아 둘 수 있는 깃발 수. 지도가 깃발로 덮이지 않게 막는다.
	mapFlagsMax = 50
	// 화면의 apps/web/src/features/map/components/MapFlags.tsx의 FLAG_NAME_MAX와 같아야 한다.
	flagNameMaxRunes = 40
	// 화면의 FLAG_MEMO_MAX와 같아야 한다.
	flagMemoMaxRunes = 200
)

var errFlagsFull = errors.New("깃발은 50개까지 꽂을 수 있어요. 안 쓰는 깃발을 뽑아 주세요")

var flagColorPattern = regexp.MustCompile(`^#[0-9a-f]{6}$`)

// 지도에 꽂은 깃발. 주소 검색에서 고른 곳이고 두 사람이 같이 본다.
type mapFlag struct {
	ID string `json:"id"`
	// 검색 결과의 이름이거나 꽂은 사람이 고쳐 쓴 이름
	Name    string  `json:"name"`
	Address string  `json:"address"`
	Lat     float64 `json:"lat"`
	Lng     float64 `json:"lng"`
	Mine    bool    `json:"mine"`
	// 깃발을 눌러 고른 색. 고르지 않았으면 빈 문자열이고 화면이 꽂은 사람의 색으로 그린다.
	Color string `json:"color"`
	// 두 사람이 남긴 메모. 없으면 빈 문자열이다.
	Memo string `json:"memo"`
	// 깃발에 단 표시. flagMarkOrder 순서이고 없으면 빈 배열이다.
	Marks []string `json:"marks"`
	// 이 깃발과 이은 버킷리스트. 없으면 null
	Bucket *linkedBucket `json:"bucket"`
	// 지도에서 뽑았지만 버킷리스트의 위치라 남겨 둔 깃발. 지도에는 띄우지 않는다.
	Hidden bool `json:"hidden"`
}

func mapFlagsOf(ctx context.Context, q rowsQueryer, u user) ([]mapFlag, error) {
	rows, err := q.Query(ctx, `select g.id::text, g.name, g.address, g.lat, g.lng, g.user_id = $2, coalesce(g.color, ''), g.memo, g.marks, b.id::text, b.title, g.hidden
		from map_flags g left join bucket_items b on b.flag_id = g.id where g.couple_id = $1 order by g.created_at, g.id`, *u.CoupleID, u.ID)
	if err != nil {
		return nil, err
	}
	return pgx.CollectRows(rows, func(row pgx.CollectableRow) (mapFlag, error) {
		var (
			f               mapFlag
			bucketID, title *string
		)
		err := row.Scan(&f.ID, &f.Name, &f.Address, &f.Lat, &f.Lng, &f.Mine, &f.Color, &f.Memo, &f.Marks, &bucketID, &title, &f.Hidden)
		if bucketID != nil && title != nil {
			f.Bucket = &linkedBucket{ID: *bucketID, Title: *title}
		}
		return f, err
	})
}

func (a *app) writeMapState(w http.ResponseWriter, r *http.Request) {
	state, err := a.mapStateOf(r.Context(), a.db, currentUser(r))
	if err != nil {
		a.internalError(w, r, err)
		return
	}
	writeJSON(w, http.StatusOK, state)
}

// POST /api/map/flags — 주소 검색에서 고른 곳에 깃발을 꽂는다. name은 검색 결과의 이름을 고쳐 쓴 것일 수 있다.
func (a *app) handlePlantFlag(w http.ResponseWriter, r *http.Request) {
	var body struct {
		Name    string  `json:"name"`
		Address string  `json:"address"`
		Lat     float64 `json:"lat"`
		Lng     float64 `json:"lng"`
		// 비었거나 없으면 꽂은 사람의 색을 따른다.
		Color string `json:"color"`
		Memo  string `json:"memo"`
	}
	if err := readJSON(r, &body, 1<<10); err != nil {
		writeError(w, http.StatusBadRequest, "요청을 읽지 못했습니다")
		return
	}
	color, ok := cleanFlagColor(body.Color)
	if !ok {
		writeError(w, http.StatusBadRequest, flagColorError)
		return
	}
	memo, ok := cleanFlagMemo(body.Memo)
	if !ok {
		writeError(w, http.StatusBadRequest, flagMemoError)
		return
	}
	name, address := strings.TrimSpace(body.Name), strings.TrimSpace(body.Address)
	if !validFlagName(name) {
		writeError(w, http.StatusBadRequest, flagNameError)
		return
	}
	if utf8.RuneCountInString(address) > locationLabelMaxRunes || !validCoordinate(body.Lat, body.Lng) {
		writeError(w, http.StatusBadRequest, "위치가 올바르지 않습니다")
		return
	}
	u := currentUser(r)
	lat, lng := roundCoordinate(body.Lat), roundCoordinate(body.Lng)
	// 뽑아 둔 깃발 자리에 다시 꽂으면 그 깃발을 다시 띄워서 이어 둔 버킷리스트가 그대로 붙는다.
	tag, err := a.db.Exec(r.Context(), `update map_flags set hidden = false, name = $4, address = $5, color = coalesce(nullif($6, ''), color),
			memo = case when $7 = '' then memo else $7 end
		where id = (select id from map_flags where couple_id = $1 and hidden and lat = $2 and lng = $3 order by created_at limit 1)`,
		*u.CoupleID, lat, lng, name, address, color, memo)
	if err != nil {
		a.internalError(w, r, err)
		return
	}
	if tag.RowsAffected() > 0 {
		a.writeMapState(w, r)
		return
	}
	var id string
	err = a.db.QueryRow(r.Context(), `insert into map_flags (couple_id, user_id, name, address, lat, lng, color, memo)
		select $1, $2, $3, $4, $5, $6, nullif($8, ''), $9 where (select count(*) from map_flags where couple_id = $1 and not hidden) < $7 returning id::text`,
		*u.CoupleID, u.ID, name, address, lat, lng, mapFlagsMax, color, memo).Scan(&id)
	if errors.Is(err, pgx.ErrNoRows) {
		writeError(w, http.StatusConflict, errFlagsFull.Error())
		return
	}
	if err != nil {
		a.internalError(w, r, err)
		return
	}
	a.flagPushes.add(u, id, a.now(), a.sendFlagPush)
	a.writeMapState(w, r)
}

const flagNameError = "깃발 이름을 40자 안으로 적어 주세요"

func validFlagName(name string) bool {
	return name != "" && utf8.RuneCountInString(name) <= flagNameMaxRunes
}

// PUT /api/map/flags/{id}/name — 깃발 이름을 고친다. 상대가 꽂은 것도 고칠 수 있다.
func (a *app) handleRenameFlag(w http.ResponseWriter, r *http.Request) {
	var body struct {
		Name string `json:"name"`
	}
	if err := readJSON(r, &body, 1<<10); err != nil {
		writeError(w, http.StatusBadRequest, "요청을 읽지 못했습니다")
		return
	}
	name := strings.TrimSpace(body.Name)
	if !validFlagName(name) {
		writeError(w, http.StatusBadRequest, flagNameError)
		return
	}
	tag, err := a.db.Exec(r.Context(), `update map_flags set name = $3 where id::text = $1 and couple_id = $2`, r.PathValue("id"), currentUser(r).CoupleID, name)
	if err != nil {
		a.internalError(w, r, err)
		return
	}
	if tag.RowsAffected() == 0 {
		writeError(w, http.StatusNotFound, "이미 뽑은 깃발이에요")
		return
	}
	a.writeMapState(w, r)
}

const flagColorError = "색이 올바르지 않습니다"

// cleanFlagColor는 #rrggbb를 소문자로 맞춘다. 빈 문자열은 꽂은 사람의 색을 따른다는 뜻이라 그대로 받는다.
func cleanFlagColor(raw string) (string, bool) {
	color := strings.ToLower(strings.TrimSpace(raw))
	return color, color == "" || flagColorPattern.MatchString(color)
}

var flagMemoError = fmt.Sprintf("메모는 %d자까지 쓸 수 있어요", flagMemoMaxRunes)

// cleanFlagMemo는 앞뒤 공백을 다듬는다. 빈 메모는 메모를 지운다는 뜻이다.
func cleanFlagMemo(raw string) (string, bool) {
	memo := strings.TrimSpace(raw)
	return memo, utf8.RuneCountInString(memo) <= flagMemoMaxRunes
}

// PUT /api/map/flags/{id}/memo — 깃발 메모를 고친다. 빈 문자열이면 지운다. 상대가 꽂은 것도 고칠 수 있다.
func (a *app) handleMemoFlag(w http.ResponseWriter, r *http.Request) {
	var body struct {
		Memo string `json:"memo"`
	}
	if err := readJSON(r, &body, 2<<10); err != nil {
		writeError(w, http.StatusBadRequest, "요청을 읽지 못했습니다")
		return
	}
	memo, ok := cleanFlagMemo(body.Memo)
	if !ok {
		writeError(w, http.StatusBadRequest, flagMemoError)
		return
	}
	tag, err := a.db.Exec(r.Context(), `update map_flags set memo = $3 where id::text = $1 and couple_id = $2`, r.PathValue("id"), currentUser(r).CoupleID, memo)
	if err != nil {
		a.internalError(w, r, err)
		return
	}
	if tag.RowsAffected() == 0 {
		writeError(w, http.StatusNotFound, "이미 뽑은 깃발이에요")
		return
	}
	a.writeMapState(w, r)
}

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
func (a *app) handleMarkFlag(w http.ResponseWriter, r *http.Request) {
	var body struct {
		Marks []string `json:"marks"`
	}
	if err := readJSON(r, &body, 1<<10); err != nil {
		writeError(w, http.StatusBadRequest, "요청을 읽지 못했습니다")
		return
	}
	marks, ok := cleanFlagMarks(body.Marks)
	if !ok {
		writeError(w, http.StatusBadRequest, "표시가 올바르지 않습니다")
		return
	}
	tag, err := a.db.Exec(r.Context(), `update map_flags set marks = $3 where id::text = $1 and couple_id = $2`, r.PathValue("id"), currentUser(r).CoupleID, marks)
	if err != nil {
		a.internalError(w, r, err)
		return
	}
	if tag.RowsAffected() == 0 {
		writeError(w, http.StatusNotFound, "이미 뽑은 깃발이에요")
		return
	}
	a.writeMapState(w, r)
}

// PUT /api/map/flags/{id}/color — 깃발 색을 바꾼다. 빈 문자열이면 꽂은 사람의 색으로 되돌린다. 상대가 꽂은 것도 바꿀 수 있다.
func (a *app) handleColorFlag(w http.ResponseWriter, r *http.Request) {
	var body struct {
		Color string `json:"color"`
	}
	if err := readJSON(r, &body, 1<<10); err != nil {
		writeError(w, http.StatusBadRequest, "요청을 읽지 못했습니다")
		return
	}
	color, ok := cleanFlagColor(body.Color)
	if !ok {
		writeError(w, http.StatusBadRequest, flagColorError)
		return
	}
	tag, err := a.db.Exec(r.Context(), `update map_flags set color = nullif($3, '') where id::text = $1 and couple_id = $2`, r.PathValue("id"), currentUser(r).CoupleID, color)
	if err != nil {
		a.internalError(w, r, err)
		return
	}
	if tag.RowsAffected() == 0 {
		writeError(w, http.StatusNotFound, "이미 뽑은 깃발이에요")
		return
	}
	a.writeMapState(w, r)
}

// DELETE /api/map/flags/{id} — 깃발을 뽑는다. 상대가 꽂은 것도 뽑을 수 있다.
func (a *app) handleRemoveFlag(w http.ResponseWriter, r *http.Request) {
	found, err := pullFlag(r.Context(), a.db, *currentUser(r).CoupleID, r.PathValue("id"))
	if err != nil {
		a.internalError(w, r, err)
		return
	}
	if !found {
		writeError(w, http.StatusNotFound, "이미 뽑은 깃발이에요")
		return
	}
	a.writeMapState(w, r)
}

type execer interface {
	Exec(ctx context.Context, sql string, args ...any) (pgconn.CommandTag, error)
}

// pullFlag는 깃발을 지도에서 뺀다. 버킷리스트가 위치로 쓰는 깃발은 숨기기만 하고, 아니면 지운다. 이미 뽑았으면 found가 false다.
func pullFlag(ctx context.Context, q execer, coupleID, id string) (found bool, err error) {
	tag, err := q.Exec(ctx, `update map_flags g set hidden = true
		where g.id::text = $1 and g.couple_id = $2 and not g.hidden and exists (select 1 from bucket_items b where b.flag_id = g.id)`, id, coupleID)
	if err != nil || tag.RowsAffected() > 0 {
		return tag.RowsAffected() > 0, err
	}
	tag, err = q.Exec(ctx, `delete from map_flags where id::text = $1 and couple_id = $2 and not hidden`, id, coupleID)
	return tag.RowsAffected() > 0, err
}

// dropOrphanFlags는 버킷리스트가 떨어져 나가 더 쓸 데가 없는 숨긴 깃발을 지운다.
func dropOrphanFlags(ctx context.Context, q execer, coupleID string) error {
	_, err := q.Exec(ctx, `delete from map_flags g where g.couple_id = $1 and g.hidden and not exists (select 1 from bucket_items b where b.flag_id = g.id)`, coupleID)
	return err
}

// POST /api/map/pull — 지도의 한 자리를 뽑는다. 깃발은 pullFlag대로 빼고, 그 자리의 먹도감 음식과 일정은 장소를 그대로 둔 채 지도에서만 뺀다.
func (a *app) handlePullPlace(w http.ResponseWriter, r *http.Request) {
	var body struct {
		FlagID      string   `json:"flagId"`
		FoodIDs     []string `json:"foodIds"`
		ScheduleIDs []string `json:"scheduleIds"`
	}
	if err := readJSON(r, &body, 16<<10); err != nil {
		writeError(w, http.StatusBadRequest, "요청을 읽지 못했습니다")
		return
	}
	ctx := r.Context()
	coupleID := *currentUser(r).CoupleID
	tx, err := a.db.Begin(ctx)
	if err != nil {
		a.internalError(w, r, err)
		return
	}
	defer tx.Rollback(ctx)
	if body.FlagID != "" {
		if _, err := pullFlag(ctx, tx, coupleID, body.FlagID); err != nil {
			a.internalError(w, r, err)
			return
		}
	}
	if _, err := tx.Exec(ctx, `update food_items set map_hidden = true where couple_id = $1 and id::text = any($2)`, coupleID, body.FoodIDs); err != nil {
		a.internalError(w, r, err)
		return
	}
	if _, err := tx.Exec(ctx, `update schedules set map_hidden = true where couple_id = $1 and id::text = any($2)`, coupleID, body.ScheduleIDs); err != nil {
		a.internalError(w, r, err)
		return
	}
	if err := tx.Commit(ctx); err != nil {
		a.internalError(w, r, err)
		return
	}
	a.writeMapState(w, r)
}

// PUT /api/map/flags/{id}/shown — 버킷리스트 때문에 숨겨 둔 깃발을 지도에 다시 꽂는다.
func (a *app) handleShowFlag(w http.ResponseWriter, r *http.Request) {
	a.showOnMap(w, r, `update map_flags set hidden = false where id::text = $1 and couple_id = $2`)
}

// PUT /api/foods/{id}/shown — 지도에서 뽑은 음식을 다시 띄운다.
func (a *app) handleShowFood(w http.ResponseWriter, r *http.Request) {
	a.showOnMap(w, r, `update food_items set map_hidden = false where id::text = $1 and couple_id = $2 and place_lat is not null`)
}

// PUT /api/schedules/{id}/shown — 지도에서 뽑은 일정을 다시 띄운다.
func (a *app) handleShowSchedule(w http.ResponseWriter, r *http.Request) {
	a.showOnMap(w, r, `update schedules set map_hidden = false where id::text = $1 and couple_id = $2 and place_lat is not null`)
}

func (a *app) showOnMap(w http.ResponseWriter, r *http.Request, update string) {
	tag, err := a.db.Exec(r.Context(), update, r.PathValue("id"), currentUser(r).CoupleID)
	if err != nil {
		a.internalError(w, r, err)
		return
	}
	if tag.RowsAffected() == 0 {
		writeError(w, http.StatusNotFound, "지도에 다시 꽂을 장소를 찾지 못했어요")
		return
	}
	w.WriteHeader(http.StatusNoContent)
}
