package pet

import (
	"net/http"
	"regexp"
	"slices"
	"strconv"
	"time"

	"github.com/jackc/pgx/v5"

	"thread-of-destiny/server/internal/core"
	"thread-of-destiny/server/internal/httpx"
)

// 만나기의 대화. 캐릭터가 한 말을 남겨서 미니 채팅방에서 다시 본다. 말풍선은 만나기 소식(say)으로 따로 가고, 여기서는 기록만 맡는다.

const (
	meetTalkPage = 50
	// 화면의 입력칸(apps/web의 features/pet/meet/talk.ts)과 같은 수다.
	meetTalkMaxRunes = 100
)

var meetTalkID = regexp.MustCompile(`^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$`)

type meetTalk struct {
	ID        string    `json:"id"`
	AuthorID  string    `json:"authorId"`
	Seq       int64     `json:"seq"`
	Body      string    `json:"body"`
	CreatedAt time.Time `json:"createdAt"`
}

const meetTalkCols = `id::text, user_id::text, seq, body, created_at`

func scanMeetTalk(row pgx.CollectableRow) (meetTalk, error) {
	return pgx.RowToStructByPos[meetTalk](row)
}

// GET /api/pet/meet/talks?before=N — 만나기에서 나눈 말을 최근 것부터 한 쪽씩 준다. before를 주면 그 차례보다 앞선 것을 준다. 한 쪽 안에서는 보낸 차례다.
func (a *Service) HandleListMeetTalks(w http.ResponseWriter, r *http.Request) error {
	var before *int64
	if raw := r.URL.Query().Get("before"); raw != "" {
		n, err := strconv.ParseInt(raw, 10, 64)
		if err != nil || n < 1 {
			return httpx.Error(http.StatusBadRequest, "before는 1 이상의 정수여야 해요")
		}
		before = &n
	}
	rows, err := a.DB.Query(r.Context(), `select `+meetTalkCols+` from meet_talks where couple_id = $1 and ($2::bigint is null or seq < $2) order by seq desc limit $3`,
		core.CurrentUser(r).CoupleID, before, meetTalkPage+1)
	if err != nil {
		return err
	}
	talks, err := pgx.CollectRows(rows, scanMeetTalk)
	if err != nil {
		return err
	}
	hasMore := len(talks) > meetTalkPage
	if hasMore {
		talks = talks[:meetTalkPage]
	}
	slices.Reverse(talks)
	return httpx.WriteJSON(w, http.StatusOK, map[string]any{"talks": talks, "hasMore": hasMore})
}

// POST /api/pet/meet/talks — 만나기에서 한 말을 남긴다. 같은 id로 다시 보내면 남아 있는 것을 돌려준다. 상대에게 푸시를 보내지 않는다.
func (a *Service) HandleSendMeetTalk(w http.ResponseWriter, r *http.Request) error {
	var body struct {
		ID   string `json:"id"`
		Body string `json:"body"`
	}
	if err := httpx.ReadJSON(r, &body, 4<<10); err != nil {
		return err
	}
	if !meetTalkID.MatchString(body.ID) {
		return httpx.Error(http.StatusBadRequest, "말을 전하지 못했어요. 다시 해 주세요")
	}
	text, err := core.CleanBody(body.Body, meetTalkMaxRunes)
	if err != nil {
		return httpx.BadRequest(err)
	}
	ctx, u, now := r.Context(), core.CurrentUser(r), a.Now()
	tx, err := a.DB.Begin(ctx)
	if err != nil {
		return err
	}
	defer tx.Rollback(ctx)
	tag, err := tx.Exec(ctx, `insert into meet_talks (id, couple_id, user_id, body, created_at) values ($1, $2, $3, $4, $5) on conflict (id) do nothing`,
		body.ID, u.CoupleID, u.ID, text, now)
	if err != nil {
		return err
	}
	rows, err := tx.Query(ctx, `select `+meetTalkCols+` from meet_talks where id = $1 and couple_id = $2 and user_id = $3`, body.ID, u.CoupleID, u.ID)
	if err != nil {
		return err
	}
	sent, err := pgx.CollectExactlyOneRow(rows, scanMeetTalk)
	if err != nil {
		return httpx.NoRows(err, http.StatusConflict, "말을 전하지 못했어요. 다시 해 주세요")
	}
	var news *taskNews
	if tag.RowsAffected() > 0 {
		if news, err = a.countTask(ctx, tx, u, taskDeed{kind: taskTalk, times: 1}, now); err != nil {
			return err
		}
	}
	if err := tx.Commit(ctx); err != nil {
		return err
	}
	a.bumpTask(r, u, news, now)
	return httpx.WriteJSON(w, http.StatusOK, struct {
		meetTalk
		Task *taskNews `json:"task,omitempty"`
	}{sent, news})
}
