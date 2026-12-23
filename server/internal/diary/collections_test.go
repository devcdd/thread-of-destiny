package diary

import (
	"context"
	"encoding/json"
	"fmt"
	"net/http"
	"net/http/httptest"
	"net/url"
	"slices"
	"strings"
	"testing"
	"time"

	"thread-of-destiny/server/internal/core"
	"thread-of-destiny/server/internal/httpx"
)

func collect[T any](t *testing.T, handler httpx.Handler, u core.User, query url.Values) T {
	t.Helper()
	r := httptest.NewRequest(http.MethodGet, "/?"+query.Encode(), nil)
	rec := httptest.NewRecorder()
	handler.ServeHTTP(rec, r.WithContext(context.WithValue(r.Context(), core.CtxKey{}, u)))
	var body T
	if rec.Code != http.StatusOK {
		t.Fatalf("%v = %d: %s", query, rec.Code, rec.Body)
	}
	if err := json.Unmarshal(rec.Body.Bytes(), &body); err != nil {
		t.Fatal(err)
	}
	return body
}

type entriesPage struct {
	Entries []collectedEntry `json:"entries"`
	Next    *int             `json:"nextOffset"`
	Total   int              `json:"total"`
}

func (p entriesPage) excerpts() []string {
	list := []string{}
	for _, e := range p.Entries {
		list = append(list, e.Excerpt)
	}
	return list
}

func addEntry(t *testing.T, a *Service, author core.User, day, body string) string {
	t.Helper()
	var id string
	if err := a.DB.QueryRow(context.Background(), `insert into entries (user_id, day, body) values ($1, $2, $3) returning id::text`, author.ID, day, body).Scan(&id); err != nil {
		t.Fatal(err)
	}
	return id
}

func TestStatsEntriesListsWrittenEntriesOnly(t *testing.T) {
	a := newDBApp(t)
	me, partner := newTestCouple(t, a)
	other, _ := newTestCouple(t, a)
	ctx := context.Background()
	exec := func(sql string, args ...any) {
		t.Helper()
		if _, err := a.DB.Exec(ctx, sql, args...); err != nil {
			t.Fatal(err)
		}
	}
	addEntry(t, a, me, "2026-12-01", "첫눈이 왔다\n둘이 같이 봤다")
	withPhotos := addEntry(t, a, partner, "2026-12-02", "서울숲을 걸었다")
	addEntry(t, a, other, "2026-12-03", "남의 첫눈")
	exec(`insert into entry_photos (entry_id, width, height, bytes) values ($1, 10, 10, 1), ($1, 10, 10, 1)`, withPhotos)
	// 임시저장한 글과 정하자에서 상대가 먼저 고른 답은 상대에게 아직 가려져 있다.
	exec(`insert into entry_drafts (user_id, day, body) values ($1, '2026-12-04', '첫눈 임시저장'), ($2, '2026-12-04', '첫눈 임시저장')`, me.ID, partner.ID)
	exec(`with q as (insert into questions (couple_id, author_id, title, kind, mode) values ($1, $2, '첫눈 오면?', 'text', 'each') returning id)
		insert into question_answers (question_id, user_id, body) select id, $2, '첫눈 오면 가려진 답' from q`, me.CoupleID, partner.ID)

	for _, c := range []struct {
		who, q string
		want   []string
	}{
		{"", "", []string{"서울숲을 걸었다", "첫눈이 왔다"}},
		{"mine", "", []string{"첫눈이 왔다"}},
		{"partner", "", []string{"서울숲을 걸었다"}},
		{"", "첫눈", []string{"첫눈이 왔다"}},
		{"", " 같이 ", []string{"둘이 같이 봤다"}},
		{"partner", "첫눈", []string{}},
		{"", "임시저장", []string{}},
		{"", "가려진", []string{}},
	} {
		got := collect[entriesPage](t, a.HandleStatsEntries, me, url.Values{"who": {c.who}, "q": {c.q}})
		if !slices.Equal(got.excerpts(), c.want) || got.Total != len(c.want) || got.Next != nil {
			t.Errorf("who=%q q=%q: %v (모두 %d편, 다음 %v), want %v", c.who, c.q, got.excerpts(), got.Total, got.Next, c.want)
		}
	}

	first := collect[entriesPage](t, a.HandleStatsEntries, me, nil).Entries[0]
	if first.ID != withPhotos || first.Day != "2026-12-02" || first.AuthorID != partner.ID || first.Photos != 2 {
		t.Errorf("글 정보 = %+v", first)
	}
}

func TestStatsEntriesSearchTakesWordLiterally(t *testing.T) {
	a := newDBApp(t)
	me, _ := newTestCouple(t, a)
	addEntry(t, a, me, "2026-12-01", "할인 50% 받았다")
	addEntry(t, a, me, "2026-12-02", "505호에서 만났다")
	addEntry(t, a, me, "2026-12-03", "Netflix를 봤다")
	for q, want := range map[string]string{"50%": "할인 50% 받았다", "netflix": "Netflix를 봤다", "5_5": ""} {
		got := strings.Join(collect[entriesPage](t, a.HandleStatsEntries, me, url.Values{"q": {q}}).excerpts(), "|")
		if got != want {
			t.Errorf("%q로 찾기 = %q, want %q", q, got, want)
		}
	}
}

func TestStatsEntriesPages(t *testing.T) {
	a := newDBApp(t)
	me, _ := newTestCouple(t, a)
	base := time.Date(2026, 10, 1, 0, 0, 0, 0, time.UTC)
	for i := range statsEntriesPage + 1 {
		addEntry(t, a, me, base.AddDate(0, 0, i).Format("2006-01-02"), fmt.Sprintf("글 %d", i))
	}
	first := collect[entriesPage](t, a.HandleStatsEntries, me, nil)
	if len(first.Entries) != statsEntriesPage || first.Total != statsEntriesPage+1 || first.Next == nil || *first.Next != statsEntriesPage {
		t.Fatalf("첫 쪽 %d편, 모두 %d편, 다음 %v", len(first.Entries), first.Total, first.Next)
	}
	rest := collect[entriesPage](t, a.HandleStatsEntries, me, url.Values{"offset": {fmt.Sprint(*first.Next)}})
	if !slices.Equal(rest.excerpts(), []string{"글 0"}) || rest.Next != nil {
		t.Fatalf("둘째 쪽 %v, 다음 %v", rest.excerpts(), rest.Next)
	}
}

func TestExcerpt(t *testing.T) {
	long := strings.Repeat("가", 200)
	for _, c := range []struct{ name, body, q, want string }{
		{"첫 줄만", "첫 줄\n둘째 줄", "", "첫 줄"},
		{"낱말이 든 줄", "첫 줄\n  둘째 줄  ", "둘째", "둘째 줄"},
		{"대소문자", "첫 줄\nABC 마트", "abc", "ABC 마트"},
		{"없는 낱말", "첫 줄\n둘째 줄", "셋째", "첫 줄"},
		{"긴 줄", long, "", strings.Repeat("가", excerptMaxRunes) + "…"},
		{"긴 줄 뒤쪽의 낱말", long + "나비" + long, "나비", "…" + strings.Repeat("가", excerptLeadRunes) + "나비" + strings.Repeat("가", excerptMaxRunes-excerptLeadRunes-2) + "…"},
		{"긴 줄 끝의 낱말", long + "나비", "나비", "…" + strings.Repeat("가", excerptLeadRunes) + "나비"},
		{"앞쪽의 긴 낱말", strings.Repeat("가", 30), strings.Repeat("가", 30), strings.Repeat("가", 30)},
	} {
		if got := excerptOf(lineWith(c.body, c.q), c.q); got != c.want {
			t.Errorf("%s: %q, want %q", c.name, got, c.want)
		}
	}
}
