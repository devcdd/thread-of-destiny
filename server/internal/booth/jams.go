package booth

import (
	"context"
	"errors"
	"log"
	"net/http"
	"strconv"
	"time"

	"github.com/jackc/pgx/v5"

	"thread-of-destiny/server/internal/core"
	"thread-of-destiny/server/internal/httpx"
	"thread-of-destiny/server/internal/imaging"
	"thread-of-destiny/server/internal/media"
)

// 배열마다 칸 수. 웹의 LAYOUTS와 맞춘다.
var layoutSlots = map[string]int{"s4": 4, "q4": 4, "g6": 6, "g9": 9}

const (
	// 한 커플이 열어 둘 수 있는 같이 찍기 수. 다 차고 꾸미지 않은 것이 쌓이지 않게 둔다.
	maxOpenJams = 5
	// 이만큼 아무도 손대지 않은 같이 찍기는 그만둔 것으로 보고 지운다.
	jamExpiry = 30 * 24 * time.Hour
	// 보관함에 넣으며 같이 찍기에서 떨어진 사진은 네컷이 다시 업로드되는 사이 지우지 않게 이만큼 기다렸다 정리한다.
	boothPhotoGrace = 24 * time.Hour
)

const jamNotFound = "이미 그만둔 같이 찍기예요"

// 같이 찍기로 꾸민 네컷을 보관함에 넣을 때 그 같이 찍기 id를 싣는 헤더.
const jamHeaderName = "X-Booth-Jam"

// JamSlot은 같이 찍기의 칸 하나다. 짝수 번째 칸은 청한 사람이, 홀수 번째 칸은 상대가 채운다.
type JamSlot struct {
	Slot    int          `json:"slot"`
	OwnerID string       `json:"ownerId"`
	Photo   *media.Photo `json:"photo"`
}

// Jam은 두 사람이 칸을 나눠 채우는 네컷 한 장이다.
type Jam struct {
	ID        string    `json:"id"`
	AuthorID  string    `json:"authorId"`
	Layout    string    `json:"layout"`
	Slots     []JamSlot `json:"slots"`
	CreatedAt time.Time `json:"createdAt"`
	// Draft는 꾸미다가 임시 저장한 것이다. 없으면 빠진다.
	Draft *JamDraft `json:"draft,omitempty"`
}

func (j Jam) filledBy(userID string) (filled, total int) {
	for _, s := range j.Slots {
		if s.OwnerID == userID {
			total++
			if s.Photo != nil {
				filled++
			}
		}
	}
	return filled, total
}

func (j Jam) isFull() bool {
	for _, s := range j.Slots {
		if s.Photo == nil {
			return false
		}
	}
	return true
}

// ownerOf는 칸을 채울 사람이다. 청한 사람이 먼저 찍게 첫 칸을 준다.
func ownerOf(slot int, authorID, me, partner string) string {
	if slot%2 == 0 {
		return authorID
	}
	if authorID == me {
		return partner
	}
	return me
}

// loadJams는 커플의 같이 찍기를 최근 것부터 칸과 함께 읽는다. jamID를 주면 그것 하나만 읽는다.
func (a *Service) loadJams(ctx context.Context, q core.Reader, u core.User, jamID string) ([]Jam, error) {
	partner, err := a.PartnerID(ctx, q, u)
	if err != nil {
		return nil, err
	}
	rows, err := q.Query(ctx, `select id::text, author_id::text, layout, created_at, draft, draft_by::text, draft_at from booth_jams
		where couple_id = $1 and ($2 = '' or id::text = $2) order by created_at desc, id`, u.CoupleID, jamID)
	if err != nil {
		return nil, err
	}
	jams, err := pgx.CollectRows(rows, func(row pgx.CollectableRow) (Jam, error) {
		var j Jam
		var draft []byte
		var draftBy *string
		var draftAt *time.Time
		err := row.Scan(&j.ID, &j.AuthorID, &j.Layout, &j.CreatedAt, &draft, &draftBy, &draftAt)
		j.Draft = jamDraftOf(draft, draftBy, draftAt)
		j.Slots = make([]JamSlot, layoutSlots[j.Layout])
		for i := range j.Slots {
			j.Slots[i] = JamSlot{Slot: i, OwnerID: ownerOf(i, j.AuthorID, u.ID, partner)}
		}
		return j, err
	})
	if err != nil || len(jams) == 0 {
		return jams, err
	}
	ids := make([]string, len(jams))
	at := map[string]int{}
	for i, j := range jams {
		ids[i], at[j.ID] = j.ID, i
	}
	photoRows, err := q.Query(ctx, `select id::text, jam_id::text, slot, width, height from booth_photos where jam_id::text = any($1) and slot is not null`, ids)
	if err != nil {
		return nil, err
	}
	defer photoRows.Close()
	for photoRows.Next() {
		var p media.Photo
		var jam string
		var slot int
		if err := photoRows.Scan(&p.ID, &jam, &slot, &p.Width, &p.Height); err != nil {
			return nil, err
		}
		p.URL, p.ThumbURL = media.PhotoURLs(p.ID)
		if j := &jams[at[jam]]; slot >= 0 && slot < len(j.Slots) {
			j.Slots[slot].Photo = &p
		}
	}
	return jams, photoRows.Err()
}

func (a *Service) loadJam(ctx context.Context, q core.Reader, u core.User, id string) (Jam, error) {
	jams, err := a.loadJams(ctx, q, u, id)
	if err != nil {
		return Jam{}, err
	}
	if len(jams) == 0 {
		return Jam{}, httpx.Error(http.StatusNotFound, jamNotFound)
	}
	return jams[0], nil
}

// GET /api/booth/jams — 열어 둔 같이 찍기를 최근 것부터 준다.
func (a *Service) HandleListJams(w http.ResponseWriter, r *http.Request) error {
	jams, err := a.loadJams(r.Context(), a.DB, core.CurrentUser(r), "")
	if err != nil {
		return err
	}
	return httpx.WriteJSON(w, http.StatusOK, jams)
}

// POST /api/booth/jams {layout} — 같이 찍기를 열고 상대에게 칸을 채워 달라고 알린다.
func (a *Service) HandleCreateJam(w http.ResponseWriter, r *http.Request) error {
	u := core.CurrentUser(r)
	var body struct {
		Layout string `json:"layout"`
	}
	if err := httpx.ReadJSON(r, &body, 1<<10); err != nil {
		return err
	}
	if layoutSlots[body.Layout] == 0 {
		return httpx.Error(http.StatusBadRequest, "고를 수 없는 모양이에요")
	}
	ctx := r.Context()
	var id string
	err := a.DB.QueryRow(ctx, `insert into booth_jams (couple_id, author_id, layout)
		select $1, $2, $3 where (select count(*) from booth_jams where couple_id = $1) < $4 returning id::text`, u.CoupleID, u.ID, body.Layout, maxOpenJams).Scan(&id)
	if errors.Is(err, pgx.ErrNoRows) {
		return httpx.Error(http.StatusConflict, "같이 찍기는 "+strconv.Itoa(maxOpenJams)+"개까지 열어 둘 수 있어요. 다 찬 것을 먼저 꾸며 주세요")
	}
	if err != nil {
		return err
	}
	jam, err := a.loadJam(ctx, a.DB, u, id)
	if err != nil {
		return err
	}
	a.notifyJam(ctx, u, core.PushNote{Title: u.Nickname + "님이 같이 찍자고 했어요", Body: "네컷의 남은 칸을 채워 주세요"}, id)
	return httpx.WriteJSON(w, http.StatusCreated, jam)
}

func (a *Service) notifyJam(ctx context.Context, u core.User, note core.PushNote, jamID string) {
	if a.IsQuiet(ctx, u) {
		return
	}
	note.Kind, note.Path, note.Thread = core.PushBooth, "/gifts/booth/jam/"+jamID, "booth"
	a.NotifyPartner(u, note)
}

// slotOf는 경로의 칸 번호를 읽고, 내가 채울 칸인지 본다.
func (a *Service) slotOf(r *http.Request, jam Jam, u core.User) (int, error) {
	slot, err := strconv.Atoi(r.PathValue("slot"))
	if err != nil || slot < 0 || slot >= len(jam.Slots) {
		return 0, httpx.Error(http.StatusBadRequest, "없는 칸이에요")
	}
	if jam.Slots[slot].OwnerID != u.ID {
		return 0, httpx.Error(http.StatusForbidden, "상대가 채울 칸이에요")
	}
	return slot, nil
}

// PUT /api/booth/jams/{id}/slots/{slot} — 내 칸에 사진을 넣는다. 본문은 사진 바이트 그대로고, 있던 사진은 바꾼다.
// 내 칸을 이번에 다 채웠으면 상대에게 알린다.
func (a *Service) HandlePutJamSlot(w http.ResponseWriter, r *http.Request) error {
	u := core.CurrentUser(r)
	ctx := r.Context()
	jam, err := a.loadJam(ctx, a.DB, u, r.PathValue("id"))
	if err != nil {
		return err
	}
	slot, err := a.slotOf(r, jam, u)
	if err != nil {
		return err
	}
	if wait, ok := a.UploadLimiter.Allow(u.ID, time.Now()); !ok {
		return httpx.TooManyRequests(wait, "사진을 너무 자주 넣었어요. 잠시 뒤에 다시 넣어 주세요")
	}
	processed, err := a.Media.ReceivePhoto(w, r, imaging.GradeBoothPhoto)
	if err != nil {
		return err
	}
	tx, err := a.DB.Begin(ctx)
	if err != nil {
		return err
	}
	defer tx.Rollback(ctx)
	// 두 기기에서 같은 칸을 동시에 채워도 하나만 남게 같이 찍기를 잠근다.
	tag, err := tx.Exec(ctx, `update booth_jams set updated_at = now() where id::text = $1 and couple_id = $2`, jam.ID, u.CoupleID)
	if err != nil {
		return err
	}
	// 사진을 받는 사이 상대가 완성하거나 그만뒀으면 칸을 넣을 곳이 없다.
	if tag.RowsAffected() == 0 {
		return httpx.Error(http.StatusNotFound, jamNotFound)
	}
	var old *string
	if err := tx.QueryRow(ctx, `delete from booth_photos where jam_id::text = $1 and slot = $2 returning id::text`, jam.ID, slot).Scan(&old); err != nil && !errors.Is(err, pgx.ErrNoRows) {
		return err
	}
	var id string
	if err := tx.QueryRow(ctx, `insert into booth_photos (couple_id, author_id, jam_id, slot, width, height, bytes) values ($1, $2, $3, $4, $5, $6, $7) returning id::text`,
		u.CoupleID, u.ID, jam.ID, slot, processed.Width, processed.Height, processed.Size()).Scan(&id); err != nil {
		return err
	}
	if err := a.Media.WritePhotoFiles(id, processed); err != nil {
		return err
	}
	if err := tx.Commit(ctx); err != nil {
		// 답만 못 받고 DB에는 남았을 수 있어서 파일을 지우지 않는다. 정말 남지 않았으면 SweepPhotos가 지운다.
		return err
	}
	if old != nil {
		a.Media.RemovePhotoFiles(*old)
	}
	next, err := a.loadJam(ctx, a.DB, u, jam.ID)
	if err != nil {
		return err
	}
	if filled, total := next.filledBy(u.ID); old == nil && filled == total {
		note := core.PushNote{Title: u.Nickname + "님이 같이 찍기 칸을 채웠어요", Body: "남은 칸을 채워 주세요"}
		if next.isFull() {
			note = core.PushNote{Title: u.Nickname + "님이 마지막 칸을 채웠어요", Body: "같이 찍은 네컷을 꾸며서 완성해 보세요"}
		}
		a.notifyJam(ctx, u, note, jam.ID)
	}
	return httpx.WriteJSON(w, http.StatusOK, next)
}

// DELETE /api/booth/jams/{id}/slots/{slot} — 내 칸의 사진을 뺀다.
func (a *Service) HandleDeleteJamSlot(w http.ResponseWriter, r *http.Request) error {
	u := core.CurrentUser(r)
	ctx := r.Context()
	jam, err := a.loadJam(ctx, a.DB, u, r.PathValue("id"))
	if err != nil {
		return err
	}
	slot, err := a.slotOf(r, jam, u)
	if err != nil {
		return err
	}
	var id string
	if err := a.DB.QueryRow(ctx, `delete from booth_photos where jam_id::text = $1 and slot = $2 returning id::text`, jam.ID, slot).Scan(&id); err != nil && !errors.Is(err, pgx.ErrNoRows) {
		return err
	}
	if id != "" {
		a.Media.RemovePhotoFiles(id)
	}
	next, err := a.loadJam(ctx, a.DB, u, jam.ID)
	if err != nil {
		return err
	}
	return httpx.WriteJSON(w, http.StatusOK, next)
}

// DELETE /api/booth/jams/{id} — 같이 찍기를 그만둔다. 두 사람 누구나 하고, 칸에 넣은 사진도 지운다.
func (a *Service) HandleDeleteJam(w http.ResponseWriter, r *http.Request) error {
	u := core.CurrentUser(r)
	ctx := r.Context()
	tx, err := a.DB.Begin(ctx)
	if err != nil {
		return err
	}
	defer tx.Rollback(ctx)
	var id string
	if err := tx.QueryRow(ctx, `select id::text from booth_jams where id::text = $1 and couple_id = $2 for update`, r.PathValue("id"), u.CoupleID).Scan(&id); err != nil {
		return httpx.NotFound(err, jamNotFound)
	}
	// 같이 찍기를 지우면 사진의 jam_id가 비어 버려서, 칸에 든 사진을 먼저 지운다.
	photos, err := collectIDs(tx.Query(ctx, `delete from booth_photos where jam_id::text = $1 returning id::text`, id))
	if err != nil {
		return err
	}
	if _, err := tx.Exec(ctx, `delete from booth_jams where id::text = $1`, id); err != nil {
		return err
	}
	if err := tx.Commit(ctx); err != nil {
		return err
	}
	for _, photo := range photos {
		a.Media.RemovePhotoFiles(photo)
	}
	return httpx.NoContent(w)
}

// closeJam은 다 꾸며 보관함에 넣은 같이 찍기를 닫는다. 사진은 네컷의 만든 방법이 가리켜서 같이 찍기에서 떼어 남긴다.
// 다시 완성해서 같이 찍기가 이미 없으면 그냥 넘어간다.
func closeJam(ctx context.Context, tx pgx.Tx, u core.User, jamID string) error {
	if jamID == "" {
		return nil
	}
	if _, err := tx.Exec(ctx, `update booth_photos set jam_id = null, slot = null where jam_id::text = $1 and couple_id = $2`, jamID, u.CoupleID); err != nil {
		return err
	}
	_, err := tx.Exec(ctx, `delete from booth_jams where id::text = $1 and couple_id = $2`, jamID, u.CoupleID)
	return err
}

// ExpireJams는 오래 손대지 않은 같이 찍기를 지우고, 같이 찍기의 칸과 임시 저장에도, 네컷의 만든 방법에도 남지 않은 사진을 지운다.
func (a *Service) ExpireJams(ctx context.Context) error {
	now := a.Now()
	if _, err := a.DB.Exec(ctx, `update booth_photos set jam_id = null, slot = null
		where jam_id in (select id from booth_jams where updated_at < $1)`, now.Add(-jamExpiry)); err != nil {
		return err
	}
	if _, err := a.DB.Exec(ctx, `delete from booth_jams where updated_at < $1`, now.Add(-jamExpiry)); err != nil {
		return err
	}
	ids, err := collectIDs(a.DB.Query(ctx, `delete from booth_photos p where p.slot is null and p.created_at < $1
		and not exists (select 1 from booth_jams j where j.id = p.jam_id
			and j.draft @> jsonb_build_object('photos', jsonb_build_array(jsonb_build_object('photoId', p.id::text))))
		and not exists (select 1 from booth_sheets s where s.couple_id = p.couple_id
			and s.recipe @> jsonb_build_object('cells', jsonb_build_array(jsonb_build_object('photoId', p.id::text))))
		returning p.id::text`, now.Add(-boothPhotoGrace)))
	if err != nil {
		return err
	}
	for _, id := range ids {
		a.Media.RemovePhotoFiles(id)
	}
	if len(ids) > 0 {
		log.Printf("booth jam expire: 쓰지 않는 같이 찍기 사진 %d장을 지웠습니다", len(ids))
	}
	return nil
}

func collectIDs(rows pgx.Rows, err error) ([]string, error) {
	if err != nil {
		return nil, err
	}
	return pgx.CollectRows(rows, pgx.RowTo[string])
}
