package play

import (
	"encoding/json"
	"errors"
	"fmt"
	"net/http"
	"slices"
	"strings"
	"time"
	"unicode/utf8"

	"github.com/jackc/pgx/v5"

	"thread-of-destiny/server/internal/core"
	"thread-of-destiny/server/internal/httpx"
	"thread-of-destiny/server/internal/imaging"
	"thread-of-destiny/server/internal/media"
)

const (
	playTitleMaxRunes = 50
	playMemoMaxRunes  = 100
)

const playNotFound = "놀도감에서 찾지 못했어요"

// 편집 화면에 보이는 순서. apps/web/src/features/plays/plays.ts의 PLAY_CATEGORIES와 같다.
var PlayCategories = []string{"movie", "series", "show", "exhibition"}

// 알림 문구에 넣는 카테고리 이름. 받침에 맞춰 목적격 조사까지 붙여 둔다.
var categoryObjects = map[string]string{"movie": "영화를", "series": "시리즈를", "show": "공연을", "exhibition": "전시회를"}

type PlayItem struct {
	ID       string `json:"id"`
	AuthorID string `json:"authorId"`
	// 도감 번호. 추가할 때 정하고, 앞의 것을 지워도 바뀌지 않는다.
	No       int    `json:"no"`
	Title    string `json:"title"`
	Category string `json:"category"`
	Memo     string `json:"memo"`
	// 같이 본 날(YYYY-MM-DD)
	// 아직 안 봤으면 null이다.
	SeenOn *string `json:"seenOn"`
	// 같이 본 시각(HH:MM). 안 적었으면 null이다.
	SeenTime *string `json:"seenTime"`
	// 본 날을 누가 언제 적었는지. 이것을 남기기 전에 적은 날은 둘 다 null이다.
	SeenBy    *string    `json:"seenBy"`
	SeenAt    *time.Time `json:"seenAt"`
	CreatedAt time.Time  `json:"createdAt"`
	// 마지막으로 고친 때. 고칠 때 baseUpdatedAt으로 되돌려 받아 그사이 바뀌었는지 본다.
	UpdatedAt time.Time    `json:"updatedAt"`
	Poster    *media.Photo `json:"poster"`
	// 봤거나 보러 갈 곳. 고르지 않았으면 null이다.
	Place *core.PickedPlace `json:"place"`
	// 지도에서 뽑았는지. 장소는 그대로 있다.
	MapHidden bool `json:"mapHidden"`
	// 이은 일정. 시작하는 날이 이른 것부터다.
	Schedules []playSchedule `json:"schedules"`
}

type playSchedule struct {
	ID    string `json:"id"`
	Title string `json:"title"`
	// 반복하는 일정이면 첫 회차의 날짜다.
	StartsOn string `json:"startsOn"`
	// 반복하는 일정이면 반복이 끝나는 날이고, 끝없이 반복하면 null이다.
	EndsOn    *string `json:"endsOn"`
	StartTime *string `json:"startTime"`
	Repeats   bool    `json:"repeats"`
	// 본 날을 적어서 저절로 생긴 일정인지. 체크를 풀거나 작품을 지우면 같이 지워진다.
	FromSeen bool `json:"fromSeen"`
}

// playCols는 returning에도 쓰여서, 이은 일정을 join하지 않고 하위 질의로 읽는다.
const playCols = `p.id::text, p.author_id::text, p.no, p.title, p.category, p.memo, p.seen_on::text, to_char(p.seen_time, 'HH24:MI'), p.seen_by::text, p.seen_checked_at, p.created_at, p.updated_at, p.photo_id::text, p.photo_width, p.photo_height,
	p.place_label, p.place_address, p.place_lat, p.place_lng, p.map_hidden,
	(select coalesce(json_agg(json_build_object('id', s.id, 'title', s.title, 'startsOn', s.starts_on, 'endsOn', case when s.repeat_unit is null then s.ends_on else s.repeat_until end,
		'startTime', to_char(s.start_time, 'HH24:MI'), 'repeats', s.repeat_unit is not null, 'fromSeen', s.from_dex) order by s.starts_on, s.start_time nulls first, s.id), '[]')
		from schedules s where s.play_id = p.id)`

// scanPlay는 playCols 뒤에 더 고른 열이 있으면 extra에 받는다.
func scanPlay(row pgx.Row, extra ...any) (PlayItem, error) {
	var (
		p              PlayItem
		photoID        *string
		width, height  *int
		label, address *string
		lat, lng       *float64
	)
	dest := []any{&p.ID, &p.AuthorID, &p.No, &p.Title, &p.Category, &p.Memo, &p.SeenOn, &p.SeenTime, &p.SeenBy, &p.SeenAt, &p.CreatedAt, &p.UpdatedAt, &photoID, &width, &height,
		&label, &address, &lat, &lng, &p.MapHidden, &p.Schedules}
	if err := row.Scan(append(dest, extra...)...); err != nil {
		return p, err
	}
	if photoID != nil && width != nil && height != nil {
		photo := media.Photo{ID: *photoID, Width: *width, Height: *height}
		photo.URL, photo.ThumbURL = media.PhotoURLs(photo.ID)
		p.Poster = &photo
	}
	p.Place = core.PickedPlaceOf(label, address, lat, lng)
	return p, nil
}

func cleanPlayTitle(s string) (string, error) {
	s = strings.Join(strings.Fields(s), " ")
	if s == "" {
		return "", errors.New("제목을 적어 주세요")
	}
	if utf8.RuneCountInString(s) > playTitleMaxRunes {
		return "", fmt.Errorf("제목은 %d자까지 쓸 수 있어요", playTitleMaxRunes)
	}
	return s, nil
}

func cleanPlayMemo(s string) (string, error) {
	s = strings.Join(strings.Fields(s), " ")
	if utf8.RuneCountInString(s) > playMemoMaxRunes {
		return "", fmt.Errorf("메모는 %d자까지 쓸 수 있어요", playMemoMaxRunes)
	}
	return s, nil
}

// parseSeenOn은 본 날이 오늘이나 그 전인지 본다. nil이면 아직 안 본 것이다.
func parseSeenOn(s *string, today core.Day) (*core.Day, error) {
	if s == nil {
		return nil, nil
	}
	d, err := core.ParseDay(*s)
	if err != nil {
		return nil, err
	}
	if d.After(today) {
		return nil, errors.New("본 날은 오늘까지만 고를 수 있어요")
	}
	return &d, nil
}

func parseSeenTime(s *string) (sent bool, clock *string, err error) {
	if s == nil {
		return false, nil, nil
	}
	clock, _, err = core.ParseClock(*s)
	return true, clock, err
}

type playInput struct {
	Title    string  `json:"title"`
	Category string  `json:"category"`
	Memo     string  `json:"memo"`
	SeenOn   *string `json:"seenOn"`
	// 본 시각. 빈 문자열이면 시각을 빼고, 예전 화면처럼 아예 안 보내면 고칠 때 원래 시각을 그대로 둔다.
	SeenTime *string `json:"seenTime"`
	// 장소. null이면 장소를 빼고, 예전 화면처럼 아예 안 보내면 고칠 때 원래 장소를 그대로 둔다.
	Place json.RawMessage `json:"place"`
	// 수정 창을 연 때의 updatedAt. 예전 화면은 보내지 않아서 그때는 그사이 바뀌었는지 보지 않는다.
	BaseUpdatedAt *time.Time `json:"baseUpdatedAt"`
}

type cleanPlay struct {
	title, category, memo string
	seenOn                *core.Day
	// timeSent가 false면 원래 시각을 그대로 두고, true인데 seenTime이 nil이면 시각을 뺀다.
	timeSent bool
	seenTime *string
	// placeSent가 false면 원래 장소를 그대로 두고, true인데 place가 nil이면 장소를 뺀다.
	placeSent     bool
	place         *core.PickedPlace
	baseUpdatedAt *time.Time
}

func (a *Service) readPlayInput(r *http.Request) (in cleanPlay, err error) {
	var body playInput
	if err := httpx.ReadJSON(r, &body, 4<<10); err != nil {
		return in, err
	}
	in.baseUpdatedAt = body.BaseUpdatedAt
	in.title, err = cleanPlayTitle(body.Title)
	if err == nil && !slices.Contains(PlayCategories, body.Category) {
		err = errors.New("영화, 시리즈, 공연, 전시회 가운데 하나를 골라 주세요")
	}
	in.category = body.Category
	if err == nil {
		in.memo, err = cleanPlayMemo(body.Memo)
	}
	if err == nil {
		in.seenOn, err = parseSeenOn(body.SeenOn, core.DayOf(a.Now()))
	}
	if err == nil {
		in.timeSent, in.seenTime, err = parseSeenTime(body.SeenTime)
	}
	if err == nil {
		in.placeSent = len(body.Place) > 0
		in.place, err = core.CleanPickedPlace(body.Place)
	}
	if err != nil {
		return in, httpx.BadRequest(err)
	}
	return in, nil
}

// playPath는 놀도감 알림 주소다. 화면이 그 카드까지 내려가 잠깐 강조한다.
func playPath(id string) string {
	return "/gifts/plays?item=" + id
}

func playCreatedTitle(nickname, category string, seen bool) string {
	if seen {
		return fmt.Sprintf("%s님이 놀도감에 본 %s 추가했어요", nickname, categoryObjects[category])
	}
	return fmt.Sprintf("%s님이 놀도감에 볼 %s 추가했어요", nickname, categoryObjects[category])
}

func playSeenTitle(nickname, category string) string {
	return fmt.Sprintf("%s님이 놀도감에 본 %s 체크했어요", nickname, categoryObjects[category])
}

// GET /api/plays — 추가한 순서대로 준다.
func (a *Service) HandleListPlays(w http.ResponseWriter, r *http.Request) error {
	rows, err := a.DB.Query(r.Context(), `select `+playCols+` from play_items p where p.couple_id = $1 order by p.created_at, p.id`, core.CurrentUser(r).CoupleID)
	if err != nil {
		return err
	}
	items, err := pgx.CollectRows(rows, func(row pgx.CollectableRow) (PlayItem, error) { return scanPlay(row) })
	if err != nil {
		return err
	}
	return httpx.WriteJSON(w, http.StatusOK, map[string]any{"items": items})
}

// POST /api/plays
func (a *Service) HandleCreatePlay(w http.ResponseWriter, r *http.Request) error {
	in, err := a.readPlayInput(r)
	if err != nil {
		return err
	}
	u := core.CurrentUser(r)
	tx, err := a.DB.Begin(r.Context())
	if err != nil {
		return err
	}
	defer tx.Rollback(r.Context())
	item, err := scanPlay(tx.QueryRow(r.Context(), `with numbered as (update couples set play_no = play_no + 1 where id = $1 returning play_no)
		insert into play_items as p (couple_id, author_id, title, category, memo, seen_on, seen_by, seen_checked_at, place_label, place_address, place_lat, place_lng, seen_time, no)
		select $1, $2::uuid, $3, $4, $5, $6::date, case when $6::date is not null then $2::uuid end, case when $6::date is not null then now() end,
			$7, $8, $9::double precision, $10::double precision, case when $6::date is not null then $11::time end, play_no from numbered
		returning `+playCols, append([]any{u.CoupleID, u.ID, in.title, in.category, in.memo, in.seenOn}, append(in.place.Args(), in.seenTime)...)...))
	if err != nil {
		return err
	}
	if item, err = syncSeenSchedule(r.Context(), tx, item.ID, in.seenOn != nil); err != nil {
		return err
	}
	if err := tx.Commit(r.Context()); err != nil {
		return err
	}
	a.queuePush(r.Context(), u, core.ItemPush{ID: item.ID, IsNew: true, IsDone: in.seenOn != nil})
	return httpx.WriteJSON(w, http.StatusCreated, item)
}

// PUT /api/plays/{id} — 누가 남겼든 두 사람 모두 고칠 수 있다. 안 본 것에 본 날을 처음 적었거나 바뀐 것이 있으면 상대에게 알린다. 창을 연 뒤에 누가 고쳤거나 체크나 포스터를 바꿨으면 덮어쓰지 않고 409로 답한다.
func (a *Service) HandleUpdatePlay(w http.ResponseWriter, r *http.Request) error {
	in, err := a.readPlayInput(r)
	if err != nil {
		return err
	}
	u := core.CurrentUser(r)
	tx, err := a.DB.Begin(r.Context())
	if err != nil {
		return err
	}
	defer tx.Rollback(r.Context())
	var (
		newlySeen, dayChanged bool
		fields                string
	)
	item, err := scanPlay(tx.QueryRow(r.Context(), `update play_items p set title = $3, category = $4, memo = $5, seen_on = $6, `+seenMark("$6::date", "$8::uuid", "now()")+`, updated_at = now(),
			seen_time = case when $6::date is null then null when $14 then $15::time else p.seen_time end,
			place_label = case when $9 then $10 else p.place_label end, place_address = case when $9 then $11 else p.place_address end,
			place_lat = case when $9 then $12 else p.place_lat end, place_lng = case when $9 then $13 else p.place_lng end,
			map_hidden = p.map_hidden and (not $9 or (p.place_label is not distinct from $10 and p.place_lat is not distinct from $12 and p.place_lng is not distinct from $13))
		from (select p.id, p.seen_on, p.updated_at, `+playFields+` as fields from play_items p where p.id::text = $1 and p.couple_id = $2 for update) old
		where p.id = old.id and ($7::timestamptz is null or old.updated_at = $7)
		returning `+playCols+`, old.seen_on is null and p.seen_on is not null, old.seen_on is distinct from p.seen_on, old.fields`,
		append([]any{r.PathValue("id"), u.CoupleID, in.title, in.category, in.memo, in.seenOn, in.baseUpdatedAt, u.ID, in.placeSent}, append(in.place.Args(), in.timeSent, in.seenTime)...)...), &newlySeen, &dayChanged, &fields)
	if errors.Is(err, pgx.ErrNoRows) {
		return core.MissingOrChanged(r.Context(), a.DB, "play_items", r.PathValue("id"), u, playNotFound, "그 사이 이 기록이 수정됐어요. 바뀐 내용을 보고 다시 수정해 주세요")
	}
	if err != nil {
		return err
	}
	if item, err = syncSeenSchedule(r.Context(), tx, item.ID, dayChanged); err != nil {
		return err
	}
	if err := tx.Commit(r.Context()); err != nil {
		return err
	}
	a.queuePush(r.Context(), u, core.ItemPush{ID: item.ID, IsDone: newlySeen, EditedFrom: fields})
	return httpx.WriteJSON(w, http.StatusOK, item)
}

// seenMark는 play_items를 고칠 때 본 날을 적은 사람과 때를 맞추는 질의 조각이다. old는 고치기 전의 줄이다.
// 안 본 것을 본 것으로 바꿀 때만 새로 적고, 본 날을 고치기만 하면 처음 체크한 사람을 그대로 둔다.
func seenMark(seenOn, by, at string) string {
	return `seen_by = case when ` + seenOn + ` is null then null when old.seen_on is null then ` + by + ` else p.seen_by end,
		seen_checked_at = case when ` + seenOn + ` is null then null when old.seen_on is null then ` + at + ` else p.seen_checked_at end`
}

// PUT /api/plays/{id}/seen — 카드의 체크로 봤는지만 바꾼다. 봤다고 하면 본 날이 없을 때만 오늘을 넣고, 안 봤다고 하면 본 날을 비운다.
// 볼 것을 봤다고 바꾸면 상대에게 알린다. 체크를 푼 것을 되돌릴 때는 restore에 풀기 전 체크한 사람과 때를 보내고, 그때는 알리지 않는다.
// 체크를 풀 때는 화면에 보이던 본 날을 seenOn에 같이 보낸다. 그사이 상대가 다른 날로 고쳤으면 지우지 않고 409로 답한다. 예전 화면은 보내지 않는다.
func (a *Service) HandleSetPlaySeen(w http.ResponseWriter, r *http.Request) error {
	var body struct {
		Seen   bool    `json:"seen"`
		SeenOn *string `json:"seenOn"`
		// 본 시각. 빈 문자열이면 시각을 빼고, 안 보내면 원래 시각을 그대로 둔다. 체크를 풀면 시각도 비운다.
		SeenTime *string `json:"seenTime"`
		Restore  *struct {
			By *string    `json:"by"`
			At *time.Time `json:"at"`
		} `json:"restore"`
	}
	if err := httpx.ReadJSON(r, &body, 1<<10); err != nil {
		return err
	}
	today := core.DayOf(a.Now())
	seenOn, err := parseSeenOn(body.SeenOn, today)
	if err != nil {
		return httpx.BadRequest(err)
	}
	timeSent, seenTime, err := parseSeenTime(body.SeenTime)
	if err != nil {
		return httpx.BadRequest(err)
	}
	u := core.CurrentUser(r)
	now := a.Now()
	by, at := &u.ID, &now
	if body.Restore != nil {
		by, at = body.Restore.By, body.Restore.At
	}
	tx, err := a.DB.Begin(r.Context())
	if err != nil {
		return err
	}
	defer tx.Rollback(r.Context())
	var newlySeen, dayChanged bool
	// 날을 고르지 않고 켜면 이미 본 날은 그대로 두고, 없을 때만 오늘을 넣는다. 이 커플이 아닌 사람은 체크한 사람으로 적지 않는다.
	item, err := scanPlay(tx.QueryRow(r.Context(), `update play_items p set seen_on = old.next, seen_time = old.next_time, `+
		seenMark("old.next", "(select id from users where id::text = $6 and couple_id = $2)", "case when $7::timestamptz is not null then least($7, now()) end")+`, updated_at = now()
		from (select id, seen_on, case when $3 then coalesce($4::date, seen_on, $5::date) end as next, case when not $3 then null when $8 then $9::time else seen_time end as next_time from play_items where id::text = $1 and couple_id = $2 for update) old
		where p.id = old.id and ($3 or $4::date is null or old.seen_on is null or old.seen_on = $4)
		returning `+playCols+`, old.seen_on is null and p.seen_on is not null, old.seen_on is distinct from p.seen_on`,
		r.PathValue("id"), u.CoupleID, body.Seen, seenOn, today, by, at, timeSent, seenTime), &newlySeen, &dayChanged)
	if errors.Is(err, pgx.ErrNoRows) {
		return core.MissingOrChanged(r.Context(), a.DB, "play_items", r.PathValue("id"), u, playNotFound, "그 사이 본 날이 바뀌었어요. 바뀐 날을 보고 다시 눌러 주세요")
	}
	if err != nil {
		return err
	}
	if item, err = syncSeenSchedule(r.Context(), tx, item.ID, dayChanged); err != nil {
		return err
	}
	if err := tx.Commit(r.Context()); err != nil {
		return err
	}
	if newlySeen && body.Restore == nil {
		a.queuePush(r.Context(), u, core.ItemPush{ID: item.ID, IsDone: true})
	}
	if dayChanged && item.SeenOn == nil {
		a.queuePush(r.Context(), u, core.ItemPush{ID: item.ID, IsUndone: true, DaysBefore: 1})
	}
	return httpx.WriteJSON(w, http.StatusOK, item)
}

// DELETE /api/plays/{id} — 본 날에 저절로 만든 일정은 같이 지우고, 사람이 이은 일정은 남긴다. 작품을 지운 것만 상대에게 알린다.
func (a *Service) HandleDeletePlay(w http.ResponseWriter, r *http.Request) error {
	tx, err := a.DB.Begin(r.Context())
	if err != nil {
		return err
	}
	defer tx.Rollback(r.Context())
	if _, err := tx.Exec(r.Context(), `delete from schedules where play_id::text = $1 and couple_id = $2 and from_dex`,
		r.PathValue("id"), core.CurrentUser(r).CoupleID); err != nil {
		return err
	}
	var (
		photoID *string
		removed core.PushedItem
	)
	u := core.CurrentUser(r)
	err = tx.QueryRow(r.Context(), `delete from play_items where id::text = $1 and couple_id = $2 returning photo_id::text, id::text, title, category`,
		r.PathValue("id"), u.CoupleID).Scan(&photoID, &removed.ID, &removed.Name, &removed.Category)
	if err != nil {
		return httpx.NotFound(err, playNotFound)
	}
	if err := tx.Commit(r.Context()); err != nil {
		return err
	}
	if photoID != nil {
		a.Media.RemovePhotoFiles(*photoID)
	}
	a.queuePush(r.Context(), u, core.ItemPush{ID: removed.ID, Removed: &removed})
	return httpx.NoContent(w)
}

// POST /api/plays/{id}/poster — 본문은 포스터 원본 바이트 그대로다. 포스터는 한 장이라 이미 있으면 바꾼다.
func (a *Service) HandlePutPlayPoster(w http.ResponseWriter, r *http.Request) error {
	id, u := r.PathValue("id"), core.CurrentUser(r)
	// 20MB를 다 받고 변환까지 한 뒤에 막으면 아까워서, 있는지 먼저 본다.
	if err := a.playExists(r, id, u.CoupleID); err != nil {
		return err
	}
	processed, err := a.Media.ReceivePhoto(w, r, imaging.GradePoster)
	if err != nil {
		return err
	}
	return a.savePoster(w, r, id, u, processed)
}

func (a *Service) playExists(r *http.Request, id string, coupleID *string) error {
	var found bool
	err := a.DB.QueryRow(r.Context(), `select true from play_items where id::text = $1 and couple_id = $2`, id, coupleID).Scan(&found)
	return httpx.NotFound(err, playNotFound)
}

// savePoster는 줄인 포스터를 파일로 쓰고 행에 잇는다. 원래 포스터 파일은 커밋한 뒤에 지운다.
func (a *Service) savePoster(w http.ResponseWriter, r *http.Request, id string, u core.User, processed imaging.Photo) error {
	ctx := r.Context()
	tx, err := a.DB.Begin(ctx)
	if err != nil {
		return err
	}
	defer tx.Rollback(ctx)
	var (
		oldPhotoID *string
		fields     string
	)
	item, err := scanPlay(tx.QueryRow(ctx, `update play_items p set photo_id = gen_random_uuid(), photo_width = $3, photo_height = $4, photo_bytes = $5, updated_at = now()
		from (select p.id, p.photo_id, `+playFields+` as fields from play_items p where p.id::text = $1 and p.couple_id = $2 for update) old
		where p.id = old.id returning `+playCols+`, old.photo_id::text, old.fields`,
		id, u.CoupleID, processed.Width, processed.Height, processed.Size()), &oldPhotoID, &fields)
	if err != nil {
		return httpx.NotFound(err, playNotFound)
	}
	if err := a.Media.WritePhotoFiles(item.Poster.ID, processed); err != nil {
		return err
	}
	if err := tx.Commit(ctx); err != nil {
		a.Media.RemovePhotoFiles(item.Poster.ID)
		return err
	}
	if oldPhotoID != nil {
		a.Media.RemovePhotoFiles(*oldPhotoID)
	}
	a.queuePush(r.Context(), u, core.ItemPush{ID: item.ID, EditedFrom: fields})
	return httpx.WriteJSON(w, http.StatusOK, item)
}

// DELETE /api/plays/{id}/poster
func (a *Service) HandleDeletePlayPoster(w http.ResponseWriter, r *http.Request) error {
	u := core.CurrentUser(r)
	var (
		oldPhotoID *string
		fields     string
	)
	item, err := scanPlay(a.DB.QueryRow(r.Context(), `update play_items p set photo_id = null, photo_width = null, photo_height = null, photo_bytes = null, updated_at = now()
		from (select p.id, p.photo_id, `+playFields+` as fields from play_items p where p.id::text = $1 and p.couple_id = $2 for update) old
		where p.id = old.id returning `+playCols+`, old.photo_id::text, old.fields`, r.PathValue("id"), u.CoupleID), &oldPhotoID, &fields)
	if err != nil {
		return httpx.NotFound(err, playNotFound)
	}
	if oldPhotoID != nil {
		a.Media.RemovePhotoFiles(*oldPhotoID)
	}
	a.queuePush(r.Context(), u, core.ItemPush{ID: item.ID, EditedFrom: fields})
	return httpx.WriteJSON(w, http.StatusOK, item)
}
