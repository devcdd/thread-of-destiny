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

// 오늘의 질문 모아보기 한 번에 내려주는 날 수. 하루가 질문 하나와 두 사람의 답이라 글보다 길다.
const statsAnswersPage = 20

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

type collectedAnswer struct {
	ID       string `json:"id"`
	AuthorID string `json:"authorId"`
	// 줄을 이어 붙인 답의 앞부분. 찾는 낱말이 답의 뒤쪽에 있으면 그 둘레다.
	Excerpt string `json:"excerpt"`
}

type answeredDay struct {
	Day string `json:"day"`
	// 그날 오늘의 질문. {상대} 자리는 화면이 이름으로 채운다.
	Question string            `json:"question"`
	Answers  []collectedAnswer `json:"answers"`
}

// GET /api/stats/answers?offset=N&who=mine|partner&q=낱말 — 답이 있는 오늘의 질문을 최근 것부터 statsAnswersPage일씩 두 사람의 답과 함께 돌려준다.
// who를 주면 그 사람이 답한 날과 그 사람의 답만 준다. q는 질문이나 답에서 찾고, 맞는 날은 답을 모두 준다. total은 who와 q에 맞는 날 수다.
// 질문은 앞날 것까지 미리 들어 있어서 답이 있는 날만 읽는다.
func (a *Service) HandleStatsAnswers(w http.ResponseWriter, r *http.Request) error {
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
	// 화면은 {상대:이/가} 자리에 이름과 받침에 맞는 조사를 넣는다. 어느 조사로 채워도 찾게 두 가지로 채워 견준다.
	// 이름의 \는 regexp_replace가 뒷참조로 읽어서 겹쳐 쓴다. 하루 더 받아서 다음 쪽이 있는지 본다.
	rows, err := a.DB.Query(r.Context(), `
		with partner as (
			select coalesce(max(replace(nickname, '\', '\\')), '') || '\2' as filled from users where couple_id = $1 and id::text <> $5
		), days as (
			select x.day, coalesce(d.body, '') as question, (count(*) over ())::int as total
			from daily_answers x join users u on u.id = x.user_id cross join partner left join daily_questions d on d.day = x.day
			where u.couple_id = $1 and ($4 = '' or ($4 = 'mine') = (x.user_id::text = $5))
			group by x.day, d.body, partner.filled
			having $6 = '' or bool_or(position(lower($6) in lower(x.body)) > 0)
				or position(lower($6) in lower(regexp_replace(d.body, '\{상대(:([^/{}]+)/[^/{}]+)?\}', partner.filled, 'g'))) > 0
				or position(lower($6) in lower(regexp_replace(d.body, '\{상대(:[^/{}]+/([^/{}]+))?\}', partner.filled, 'g'))) > 0
			order by x.day desc limit $2 offset $3
		)
		select days.day, days.question, days.total, x.id::text, x.user_id::text, x.body
		from days join daily_answers x on x.day = days.day join users u on u.id = x.user_id
		where u.couple_id = $1 and ($4 = '' or ($4 = 'mine') = (x.user_id::text = $5))
		order by days.day desc, x.created_at, x.id`, u.CoupleID, statsAnswersPage+1, offset, who, u.ID, q)
	if err != nil {
		return err
	}
	var (
		d              time.Time
		question, body string
		ans            collectedAnswer
	)
	total, list := 0, []answeredDay{}
	_, err = pgx.ForEachRow(rows, []any{&d, &question, &total, &ans.ID, &ans.AuthorID, &body}, func() error {
		day := core.FormatDay(d)
		if len(list) == 0 || list[len(list)-1].Day != day {
			list = append(list, answeredDay{Day: day, Question: question})
		}
		ans.Excerpt = excerptOf(strings.Join(strings.Fields(body), " "), q)
		last := &list[len(list)-1]
		last.Answers = append(last.Answers, ans)
		return nil
	})
	if err != nil {
		return err
	}
	list, next := cutPage(list, offset, statsAnswersPage)
	return httpx.WriteJSON(w, http.StatusOK, map[string]any{"days": list, "nextOffset": next, "total": total})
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
