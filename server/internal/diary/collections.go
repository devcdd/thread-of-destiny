package diary

import (
	"net/http"
	"slices"
	"strings"
	"time"
	"unicode"

	"github.com/jackc/pgx/v5"

	"thread-of-destiny/server/internal/core"
	"thread-of-destiny/server/internal/httpx"
)

// 글 모아보기 한 번에 내려주는 글 수. 글 하나가 두세 줄이라 화면 몇 장 분량이다.
const statsEntriesPage = 30

const (
	// 모아보기에 보내는 본문의 글자 수. 화면은 이 가운데 두세 줄만 보여 준다.
	excerptMaxRunes = 120
	// 찾은 낱말이 이보다 뒤에서 끝나면 앞을 자른다. 폭 320px에서 글자를 가장 크게 해도 두 줄에 들어가는 글자 수다.
	excerptVisibleRunes = 24
	// 앞을 자를 때 낱말 앞에 남기는 글자 수
	excerptLeadRunes = 10
)

type collectedEntry struct {
	ID       string `json:"id"`
	Day      string `json:"day"`
	AuthorID string `json:"authorId"`
	// 본문의 첫 줄. 낱말로 찾았으면 그 낱말이 든 줄이다.
	Excerpt string `json:"excerpt"`
	Photos  int    `json:"photos"`
}

// GET /api/stats/entries?offset=N&who=mine|partner&q=낱말 — 두 사람이 남긴 끄적끄적을 날짜가 최근인 것부터 statsEntriesPage편씩 돌려준다.
// total은 who와 q에 맞는 글 수다. 임시저장한 글은 쓴 사람의 것이라도 넣지 않는다.
func (a *Service) HandleStatsEntries(w http.ResponseWriter, r *http.Request) error {
	offset, err := httpx.ReadOffset(r)
	if err != nil {
		return err
	}
	who, err := readWho(r)
	if err != nil {
		return err
	}
	q := strings.TrimSpace(r.URL.Query().Get("q"))
	u := core.CurrentUser(r)
	// 하나 더 받아서 다음 쪽이 있는지 본다.
	rows, err := a.DB.Query(r.Context(), `
		select e.id::text, e.user_id::text, e.day, e.body, (select count(*) from entry_photos p where p.entry_id = e.id)::int, (count(*) over ())::int
		from entries e join users u on u.id = e.user_id
		where u.couple_id = $1 and ($4 = '' or ($4 = 'mine') = (e.user_id::text = $5))
			and ($6 = '' or position(lower($6) in lower(e.body)) > 0)
		order by e.day desc, e.created_at desc, e.id
		limit $2 offset $3`, u.CoupleID, statsEntriesPage+1, offset, who, u.ID, q)
	if err != nil {
		return err
	}
	total := 0
	list, err := pgx.CollectRows(rows, func(row pgx.CollectableRow) (collectedEntry, error) {
		var (
			e    collectedEntry
			d    time.Time
			body string
		)
		err := row.Scan(&e.ID, &e.AuthorID, &d, &body, &e.Photos, &total)
		e.Day = core.FormatDay(d)
		e.Excerpt = excerptOf(lineWith(body, q), q)
		return e, err
	})
	if err != nil {
		return err
	}
	list, next := cutPage(list, offset, statsEntriesPage)
	return httpx.WriteJSON(w, http.StatusOK, map[string]any{"entries": list, "nextOffset": next, "total": total})
}

// cutPage는 하나 더 받은 list를 size개로 자르고 다음 쪽의 offset을 돌려준다. 다음 쪽이 없으면 nil이다.
func cutPage[T any](list []T, offset, size int) ([]T, *int) {
	if len(list) <= size {
		return list, nil
	}
	next := offset + size
	return list[:size], &next
}

// lineWith는 본문에서 q가 든 첫 줄이다. q가 비었거나 든 줄이 없으면 본문의 첫 줄이다.
func lineWith(body, q string) string {
	lines := strings.Split(body, "\n")
	for _, line := range lines {
		if indexFold([]rune(line), []rune(q)) >= 0 {
			return strings.TrimSpace(line)
		}
	}
	return strings.TrimSpace(lines[0])
}

// excerptOf는 text를 excerptMaxRunes자까지 자른다. q가 뒤쪽에 있으면 q가 보이게 앞도 자르고, 자른 쪽에 …을 붙인다.
func excerptOf(text, q string) string {
	runes, word := []rune(text), []rune(q)
	start := 0
	if at := indexFold(runes, word); at+len(word) > excerptVisibleRunes {
		start = max(at-excerptLeadRunes, 0)
	}
	end := min(start+excerptMaxRunes, len(runes))
	cut := strings.TrimSpace(string(runes[start:end]))
	if start > 0 {
		cut = "…" + cut
	}
	if end < len(runes) {
		cut += "…"
	}
	return cut
}

// indexFold는 text에서 word가 처음 나오는 글자 위치다. 대소문자는 가리지 않고, 없으면 -1이다.
func indexFold(text, word []rune) int {
	same := func(a, b rune) bool { return unicode.ToLower(a) == unicode.ToLower(b) }
	for i := 0; i+len(word) <= len(text); i++ {
		if slices.EqualFunc(text[i:i+len(word)], word, same) {
			return i
		}
	}
	return -1
}
