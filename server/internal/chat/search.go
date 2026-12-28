package chat

import (
	"net/http"
	"strings"

	"github.com/jackc/pgx/v5"

	"thread-of-destiny/server/internal/core"
	"thread-of-destiny/server/internal/httpx"
)

const (
	searchSize     = 30
	searchMaxRunes = 100
)

var likeEscaper = strings.NewReplacer(`\`, `\\`, `%`, `\%`, `_`, `\_`)

type searchHit struct {
	message
	// 질문 카드면 질문 글이다. 카드의 body는 비어 있다.
	QuestionTitle string `json:"questionTitle"`
}

// GET /api/chat/search?q=...&before=N — 메시지와 공지사항, 선물 한마디, 공유한 질문에서 찾아 최근 것부터 준다. before는 그 차례보다 앞선 것을 이어 받을 때 쓴다.
func (a *Service) HandleSearch(w http.ResponseWriter, r *http.Request) error {
	before, isOlder, err := readNumber(r, "before")
	if err != nil {
		return err
	}
	q := strings.TrimSpace(r.URL.Query().Get("q"))
	if q == "" || len([]rune(q)) > searchMaxRunes {
		return httpx.Error(http.StatusBadRequest, "찾을 말을 100자 안으로 적어 주세요")
	}
	rows, err := a.DB.Query(r.Context(), `select `+messageCols+`, coalesce((select title from questions where questions.id = question_id and chat_messages.kind = 'question'), '')
		from chat_messages where couple_id = $1 and deleted_at is null and (not $2 or seq < $3)
			and (body ilike $4 or kind = 'question' and question_id in (select id from questions where couple_id = $1 and title ilike $4))
		order by seq desc limit $5`, core.CurrentUser(r).CoupleID, isOlder, before, "%"+likeEscaper.Replace(q)+"%", searchSize+1)
	if err != nil {
		return err
	}
	hits, err := pgx.CollectRows(rows, func(row pgx.CollectableRow) (searchHit, error) {
		var hit searchHit
		var err error
		hit.message, err = scanMessage(row, &hit.QuestionTitle)
		return hit, err
	})
	if err != nil {
		return err
	}
	hasMore := len(hits) > searchSize
	if hasMore {
		hits = hits[:searchSize]
	}
	return httpx.WriteJSON(w, http.StatusOK, map[string]any{"hits": hits, "hasMore": hasMore})
}
