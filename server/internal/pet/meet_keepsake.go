package pet

import (
	"context"
	"fmt"
	"net/http"
	"strconv"
	"strings"
	"time"

	"github.com/jackc/pgx/v5"

	"thread-of-destiny/server/internal/core"
	"thread-of-destiny/server/internal/httpx"
)

// 만나기에 남기는 글. 벚꽃길의 소원 나무에 다는 소원 쪽지, 전망대의 철망에 거는 자물쇠, 동네의 우체통에 넣는 편지다.
// 글의 내용은 알림과 로그에 남기지 않는다.

const (
	keepsakePage = 30
	// 나무와 철망에 그리는 자리 수. apps/web의 WISH_SPOTS, LOCK_SPOTS보다 적으면 달린 글이 덜 보인다.
	keepsakesShown = 12
	letterKind     = "letter"
)

// keepsakeKind는 글 한 가지를 어디에 얼마나 남길 수 있는지다.
type keepsakeKind struct {
	venue, toy string
	maxRunes   int
	// 한 사람이 하루(한국 날짜)에 남길 수 있는 수와 넘었을 때의 문구
	daily int
	full  string
}

// 장소와 놀 것, 글자 수는 apps/web의 features/pet/meet/keepsakes.ts와 같아야 하고, keepsakes.test.ts가 이 표를 읽어 견준다.
var keepsakeKinds = map[string]keepsakeKind{
	"wish":     {"blossom", "wish", 40, 10, "소원 쪽지는 하루에 %d장까지 달 수 있어요. 내일 또 달아 주세요"},
	"lock":     {"lookout", "lock", 24, 10, "자물쇠는 하루에 %d개까지 걸 수 있어요. 내일 또 걸어 주세요"},
	letterKind: {"village", "mailbox", 500, 5, "편지는 하루에 %d통까지 보낼 수 있어요. 내일 또 써 주세요"},
}

type meetKeepsake struct {
	ID   string `json:"id"`
	Mine bool   `json:"mine"`
	Seq  int64  `json:"seq"`
	// 받고 아직 열어 보지 않은 편지면 없다.
	Body      *string   `json:"body,omitempty"`
	CreatedAt time.Time `json:"createdAt"`
	// 편지를 받은 사람이 열어 본 때
	ReadAt *time.Time `json:"readAt,omitempty"`
}

// keepsakeCols의 $1은 보는 사람이다.
const keepsakeCols = `id::text, user_id = $1, seq, case when kind = '` + letterKind + `' and user_id <> $1 and read_at is null then null else body end, created_at, read_at`

func scanKeepsake(row pgx.CollectableRow) (meetKeepsake, error) {
	return pgx.RowToStructByPos[meetKeepsake](row)
}

// keepsakeHung은 나무나 철망에 달린 글의 수와, 그릴 만큼의 id다. 최근 것부터 준다.
type keepsakeHung struct {
	Count int      `json:"count"`
	Hung  []string `json:"hung"`
}

type keepsakeCounts struct {
	Wish   keepsakeHung `json:"wish"`
	Lock   keepsakeHung `json:"lock"`
	Letter struct {
		Count int `json:"count"`
		// 내가 받고 아직 열어 보지 않은 편지의 수
		Unread int `json:"unread"`
	} `json:"letter"`
}

// GET /api/pet/meet/keepsakes — 둘이 남긴 글이 몇 개인지와 장소에 그릴 것을 준다. 글의 내용은 없다.
func (a *Service) HandleCountKeepsakes(w http.ResponseWriter, r *http.Request) error {
	u := core.CurrentUser(r)
	var got keepsakeCounts
	hung := func(kind string) string {
		return `array(select id::text from meet_keepsakes where couple_id = $1 and kind = '` + kind + `' order by seq desc limit $3)`
	}
	if err := a.DB.QueryRow(r.Context(), `select count(*) filter (where kind = 'wish'), `+hung("wish")+`,
			count(*) filter (where kind = 'lock'), `+hung("lock")+`,
			count(*) filter (where kind = 'letter'), count(*) filter (where kind = 'letter' and user_id <> $2 and read_at is null)
		from meet_keepsakes where couple_id = $1`, u.CoupleID, u.ID, keepsakesShown).
		Scan(&got.Wish.Count, &got.Wish.Hung, &got.Lock.Count, &got.Lock.Hung, &got.Letter.Count, &got.Letter.Unread); err != nil {
		return err
	}
	return httpx.WriteJSON(w, http.StatusOK, got)
}

// GET /api/pet/meet/keepsakes/{kind}?before=N — 한 가지 글을 최근 것부터 한 쪽씩 준다. before를 주면 그 차례보다 앞선 것을 준다.
func (a *Service) HandleListKeepsakes(w http.ResponseWriter, r *http.Request) error {
	kind := r.PathValue("kind")
	if _, ok := keepsakeKinds[kind]; !ok {
		return httpx.Error(http.StatusNotFound, "모르는 글이에요")
	}
	var before *int64
	if raw := r.URL.Query().Get("before"); raw != "" {
		n, err := strconv.ParseInt(raw, 10, 64)
		if err != nil || n < 1 {
			return httpx.Error(http.StatusBadRequest, "before는 1 이상의 정수여야 해요")
		}
		before = &n
	}
	u := core.CurrentUser(r)
	rows, err := a.DB.Query(r.Context(), `select `+keepsakeCols+` from meet_keepsakes where couple_id = $2 and kind = $3 and ($4::bigint is null or seq < $4) order by seq desc limit $5`,
		u.ID, u.CoupleID, kind, before, keepsakePage+1)
	if err != nil {
		return err
	}
	items, err := pgx.CollectRows(rows, scanKeepsake)
	if err != nil {
		return err
	}
	hasMore := len(items) > keepsakePage
	if hasMore {
		items = items[:keepsakePage]
	}
	return httpx.WriteJSON(w, http.StatusOK, map[string]any{"items": items, "hasMore": hasMore})
}

// POST /api/pet/meet/keepsakes — 글을 남기고 오늘의 할 일로 센다. 같은 id로 다시 보내면 남아 있는 것을 돌려준다.
// 편지만 상대에게 알린다. 쪽지와 자물쇠는 상대 화면이 변경 번호로 다시 받을 뿐이다.
func (a *Service) HandleAddKeepsake(w http.ResponseWriter, r *http.Request) error {
	var body struct {
		ID   string `json:"id"`
		Kind string `json:"kind"`
		Body string `json:"body"`
	}
	if err := httpx.ReadJSON(r, &body, 16<<10); err != nil {
		return err
	}
	kind, ok := keepsakeKinds[body.Kind]
	if !ok || !meetTalkID.MatchString(body.ID) {
		return httpx.Error(http.StatusBadRequest, "글을 남기지 못했어요. 다시 해 주세요")
	}
	if body.Kind != letterKind {
		body.Body = strings.Join(strings.Fields(body.Body), " ")
	}
	text, err := core.CleanBody(body.Body, kind.maxRunes)
	if err != nil {
		return httpx.BadRequest(err)
	}
	ctx, u, now := r.Context(), core.CurrentUser(r), a.Now()
	tx, err := a.DB.Begin(ctx)
	if err != nil {
		return err
	}
	defer tx.Rollback(ctx)
	tag, err := tx.Exec(ctx, `insert into meet_keepsakes (id, couple_id, user_id, kind, body, created_at) values ($1, $2, $3, $4, $5, $6) on conflict (id) do nothing`,
		body.ID, u.CoupleID, u.ID, body.Kind, text, now)
	if err != nil {
		return err
	}
	isNew := tag.RowsAffected() > 0
	var news *taskNews
	if isNew {
		if err := claimKeepsake(ctx, tx, u.ID, body.Kind, kind, now); err != nil {
			return err
		}
		if news, err = a.countTask(ctx, tx, u, taskDeed{taskToy, kind.venue, kind.toy, 1}, now); err != nil {
			return err
		}
	}
	rows, err := tx.Query(ctx, `select `+keepsakeCols+` from meet_keepsakes where id = $2 and couple_id = $3 and user_id = $1 and kind = $4`, u.ID, body.ID, u.CoupleID, body.Kind)
	if err != nil {
		return err
	}
	left, err := pgx.CollectExactlyOneRow(rows, scanKeepsake)
	if err != nil {
		return httpx.NoRows(err, http.StatusConflict, "글을 남기지 못했어요. 다시 해 주세요")
	}
	if err := tx.Commit(ctx); err != nil {
		return err
	}
	a.bumpTask(r, u, news, now)
	if isNew && body.Kind == letterKind {
		// 동네에 같이 있는 상대는 우체통에 편지가 들어오는 것을 바로 본다.
		if _, together := a.meet.together(*u.CoupleID, u.ID, now); !together {
			a.NotifyPartner(u, core.PushNote{Kind: core.PushPet, Body: u.Nickname + "님이 편지를 보냈어요. 동네 우체통에 들어 있어요", Path: "/gifts/pet/meet?at=" + kind.venue, Thread: "pet"})
		}
	}
	return httpx.WriteJSON(w, http.StatusOK, struct {
		meetKeepsake
		Task *taskNews `json:"task,omitempty"`
	}{left, news})
}

// claimKeepsake는 오늘 남긴 수를 하나 올리고, 이미 다 남겼으면 429로 답할 오류를 준다. 두 기기에서 동시에 남겨도 줄을 잠그고 세어서 넘지 않는다.
func claimKeepsake(ctx context.Context, q core.Execer, userID, name string, kind keepsakeKind, now time.Time) error {
	day := core.DayOf(now)
	// 자정 앞에 보낸 글이 늦게 처리되면 오늘 수로 센다.
	tag, err := q.Exec(ctx, `insert into meet_keepsake_days as d (user_id, kind, day, count) values ($1, $2, $3, 1)
		on conflict (user_id, kind) do update set day = greatest(d.day, excluded.day), count = case when d.day >= excluded.day then d.count + 1 else 1 end
		where d.day < excluded.day or d.count < $4`, userID, name, day, kind.daily)
	if err != nil {
		return err
	}
	if tag.RowsAffected() == 0 {
		tomorrow := time.Date(day.Year(), day.Month(), day.Day()+1, 0, 0, 0, 0, core.KST)
		return httpx.TooManyRequests(tomorrow.Sub(now), fmt.Sprintf(kind.full, kind.daily))
	}
	return nil
}

// POST /api/pet/meet/keepsakes/{id}/read — 받은 편지를 열어 본다. 이때부터 내용을 주고, 보낸 사람에게도 읽은 것으로 보인다.
func (a *Service) HandleReadLetter(w http.ResponseWriter, r *http.Request) error {
	const gone = "편지를 찾지 못했어요. 보낸 사람이 지웠을 수 있어요"
	id, u := r.PathValue("id"), core.CurrentUser(r)
	if !meetTalkID.MatchString(id) {
		return httpx.Error(http.StatusNotFound, gone)
	}
	rows, err := a.DB.Query(r.Context(), `update meet_keepsakes set read_at = coalesce(read_at, $4) where id = $2 and couple_id = $3 and user_id <> $1 and kind = '`+letterKind+`' returning `+keepsakeCols,
		u.ID, id, u.CoupleID, a.Now())
	if err != nil {
		return err
	}
	letter, err := pgx.CollectExactlyOneRow(rows, scanKeepsake)
	if err != nil {
		return httpx.NotFound(err, gone)
	}
	return httpx.WriteJSON(w, http.StatusOK, letter)
}

// DELETE /api/pet/meet/keepsakes/{id} — 내가 남긴 글을 지운다. 상대가 남긴 글은 404다.
func (a *Service) HandleDeleteKeepsake(w http.ResponseWriter, r *http.Request) error {
	const gone = "지울 글을 찾지 못했어요"
	id, u := r.PathValue("id"), core.CurrentUser(r)
	if !meetTalkID.MatchString(id) {
		return httpx.Error(http.StatusNotFound, gone)
	}
	tag, err := a.DB.Exec(r.Context(), `delete from meet_keepsakes where id = $1 and couple_id = $2 and user_id = $3`, id, u.CoupleID, u.ID)
	if err := httpx.Affected(tag, err, gone); err != nil {
		return err
	}
	return httpx.NoContent(w)
}
