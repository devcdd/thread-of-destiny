package server

import (
	"context"
	"encoding/json"
	"net/http"
	"slices"
	"strconv"
	"testing"
	"time"

	"thread-of-destiny/server/internal/core"
)

func inboxIDs(t *testing.T, a *Service, u core.User) []string {
	t.Helper()
	rec := call(a.HandleGetInbox, u, http.MethodGet, "", "", "")
	var got struct {
		Items []struct {
			ID string `json:"id"`
		} `json:"items"`
	}
	if rec.Code != http.StatusOK || json.Unmarshal(rec.Body.Bytes(), &got) != nil {
		t.Fatalf("get inbox: %d %s", rec.Code, rec.Body)
	}
	ids := make([]string, len(got.Items))
	for i, item := range got.Items {
		ids[i] = item.ID
	}
	return ids
}

type shownInboxItem struct {
	ID        string    `json:"id"`
	Body      string    `json:"body"`
	CreatedAt time.Time `json:"createdAt"`
	Unread    bool      `json:"unread"`
}

func shownInbox(t *testing.T, a *Service, u core.User) []shownInboxItem {
	t.Helper()
	rec := call(a.HandleGetInbox, u, http.MethodGet, "", "", "")
	var got struct {
		Items []shownInboxItem `json:"items"`
	}
	if rec.Code != http.StatusOK || json.Unmarshal(rec.Body.Bytes(), &got) != nil {
		t.Fatalf("get inbox: %d %s", rec.Code, rec.Body)
	}
	return got.Items
}

func bodiesOf(items []shownInboxItem) []string {
	bodies := make([]string, len(items))
	for i, item := range items {
		bodies[i] = item.Body
	}
	return bodies
}

func TestInboxGathersPokesInOneRow(t *testing.T) {
	a := newDBApp(t)
	me, partner := newTestCouple(t, a)
	ctx := context.Background()
	exec := func(sql string, args ...any) {
		t.Helper()
		if _, err := a.DB.Exec(ctx, sql, args...); err != nil {
			t.Fatal(err)
		}
	}
	poke := func(from core.User, count int) {
		t.Helper()
		// 3초 간격 제한에 걸리지 않게 마지막으로 찌른 때를 당긴다.
		exec(`update pokes set created_at = created_at - interval '1 minute' where from_user_id = $1`, from.ID)
		if accepted, _, err := a.PokePartner(ctx, from, count); err != nil || !accepted {
			t.Fatalf("poke: %v %v", accepted, err)
		}
		a.Notifying.Wait()
	}
	expect := func(step string, want ...string) []shownInboxItem {
		t.Helper()
		items := shownInbox(t, a, me)
		if got := bodiesOf(items); !slices.Equal(got, want) {
			t.Fatalf("%s: %v, want %v", step, got, want)
		}
		return items
	}
	call(a.HandleReadInbox, me, http.MethodPost, "", "", "")

	poke(partner, 3)
	first := expect("first poke", "테스트님이 3번 찔렀어요!")[0]
	poke(partner, 5)
	merged := expect("second poke", "테스트님이 8번 찔렀어요!")[0]
	if merged.ID != first.ID || !merged.CreatedAt.After(first.CreatedAt) {
		t.Fatalf("merged = %+v, first = %+v", merged, first)
	}

	// 이미 본 줄에 모여도 새 소식으로 다시 뜬다.
	call(a.HandleReadInbox, me, http.MethodPost, "", "", "")
	if expect("read", "테스트님이 8번 찔렀어요!")[0].Unread {
		t.Fatal("read row is unread")
	}
	poke(partner, 1)
	if !expect("poke after read", "테스트님이 9번 찔렀어요!")[0].Unread {
		t.Fatal("merged row is read")
	}

	// 슈퍼 찌르기와 내가 찌른 것은 섞이지 않고, 그 사이 다른 소식이 오면 새 줄로 남는다.
	if _, err := a.SuperPokePartner(ctx, partner, 300); err != nil {
		t.Fatal(err)
	}
	a.Notifying.Wait()
	poke(me, 2)
	poke(partner, 2)
	expect("after super poke", "테스트님이 2번 찔렀어요!", "테스트님이 슈퍼 찌르기로 300번 찔렀어요!", "테스트님이 9번 찔렀어요!")

	// 지운 줄에는 모으지 않고, 되돌리면 지울 때 모습 그대로 돌아온다.
	top := shownInbox(t, a, me)[0]
	if code := call(a.HandleDeleteInbox, me, http.MethodDelete, "", top.ID, "").Code; code != http.StatusNoContent {
		t.Fatalf("delete: %d", code)
	}
	poke(partner, 4)
	expect("poke after delete", "테스트님이 4번 찔렀어요!", "테스트님이 슈퍼 찌르기로 300번 찔렀어요!", "테스트님이 9번 찔렀어요!")
	if code := call(a.HandleRestoreInbox, me, http.MethodPost, "", top.ID, "").Code; code != http.StatusNoContent {
		t.Fatalf("restore: %d", code)
	}
	expect("restore", "테스트님이 4번 찔렀어요!", "테스트님이 2번 찔렀어요!", "테스트님이 슈퍼 찌르기로 300번 찔렀어요!", "테스트님이 9번 찔렀어요!")

	// 날이 바뀌면 새 줄로 센다.
	exec(`update inbox_items set created_at = created_at - interval '1 day' where user_id = $1`, me.ID)
	poke(partner, 6)
	if got := bodiesOf(shownInbox(t, a, me)); len(got) != 5 || got[0] != "테스트님이 6번 찔렀어요!" {
		t.Fatalf("next day: %v", got)
	}

	// 많이 찔러도 다른 소식을 밀어내지 않는다.
	exec(`delete from inbox_items where user_id = $1`, me.ID)
	exec(`insert into inbox_items (user_id, from_user_id, kind, body, path) values ($1, $2, 'comment', '댓글', '/calendar')`, me.ID, partner.ID)
	for range 45 {
		poke(partner, 1)
	}
	expect("many pokes", "테스트님이 45번 찔렀어요!", "댓글")
}

func TestInboxGathersPokesArrivingTogether(t *testing.T) {
	a := newDBApp(t)
	me, partner := newTestCouple(t, a)
	for range 10 {
		a.NotifyPartner(partner, core.PushNote{Kind: core.PushPoke, Body: "1", Path: "/", Merge: &core.InboxMerge{Key: "poke", Count: 1, Body: strconv.Itoa}})
	}
	a.Notifying.Wait()
	if got := bodiesOf(shownInbox(t, a, me)); !slices.Equal(got, []string{"10"}) {
		t.Fatalf("bodies = %v", got)
	}
}

func TestInboxDeleteCanBeRestoredOnlyForAWhile(t *testing.T) {
	a := newDBApp(t)
	me, partner := newTestCouple(t, a)
	ctx := context.Background()
	var first, second string
	for _, id := range []*string{&first, &second} {
		if err := a.DB.QueryRow(ctx, `insert into inbox_items (user_id, from_user_id, kind, body, path) values ($1, $2, 'poke', '콕', '/') returning id::text`,
			me.ID, partner.ID).Scan(id); err != nil {
			t.Fatal(err)
		}
	}

	if code := call(a.HandleDeleteInbox, me, http.MethodDelete, "", first, "").Code; code != http.StatusNoContent {
		t.Fatalf("delete: %d", code)
	}
	if ids := inboxIDs(t, a, me); len(ids) != 1 || ids[0] != second {
		t.Fatalf("after delete = %v", ids)
	}
	// 남의 소식은 되돌리지 못한다.
	if code := call(a.HandleRestoreInbox, partner, http.MethodPost, "", first, "").Code; code != http.StatusNotFound {
		t.Fatalf("restore by partner: %d", code)
	}
	if code := call(a.HandleRestoreInbox, me, http.MethodPost, "", first, "").Code; code != http.StatusNoContent {
		t.Fatalf("restore: %d", code)
	}
	if ids := inboxIDs(t, a, me); len(ids) != 2 {
		t.Fatalf("after restore = %v", ids)
	}

	// 되돌릴 수 있는 동안이 지나면 되돌리지 못하고, 다음에 지울 때 행까지 지워진다.
	if code := call(a.HandleDeleteInbox, me, http.MethodDelete, "", first, "").Code; code != http.StatusNoContent {
		t.Fatalf("delete again: %d", code)
	}
	if _, err := a.DB.Exec(ctx, `update inbox_items set deleted_at = now() - interval '2 minutes' where id = $1`, first); err != nil {
		t.Fatal(err)
	}
	if code := call(a.HandleRestoreInbox, me, http.MethodPost, "", first, "").Code; code != http.StatusNotFound {
		t.Fatalf("restore after window: %d", code)
	}
	if code := call(a.HandleDeleteInbox, me, http.MethodDelete, "", second, "").Code; code != http.StatusNoContent {
		t.Fatalf("delete second: %d", code)
	}
	var rows int
	if err := a.DB.QueryRow(ctx, `select count(*) from inbox_items where user_id = $1`, me.ID).Scan(&rows); err != nil || rows != 1 {
		t.Fatalf("rows left = %d, %v", rows, err)
	}
}

func TestInboxClearsAndRestoresTogether(t *testing.T) {
	a := newDBApp(t)
	me, partner := newTestCouple(t, a)
	ctx := context.Background()
	leave := func(to core.User, body string) string {
		t.Helper()
		var id string
		if err := a.DB.QueryRow(ctx, `insert into inbox_items (user_id, kind, body, path) values ($1, 'grant', $2, '/') returning id::text`, to.ID, body).Scan(&id); err != nil {
			t.Fatal(err)
		}
		return id
	}
	bodyOf := func(ids ...string) string {
		raw, _ := json.Marshal(map[string][]string{"ids": ids})
		return string(raw)
	}
	expect := func(step string, u core.User, want ...string) {
		t.Helper()
		if got := bodiesOf(shownInbox(t, a, u)); !slices.Equal(got, want) {
			t.Fatalf("%s: %v, want %v", step, got, want)
		}
	}
	first, second := leave(me, "하나"), leave(me, "둘")
	partners := leave(partner, "상대 것")
	// 목록을 본 뒤에 온 소식은 지울 것에 없어서 남는다.
	leave(me, "나중에 온 것")

	if code := call(a.HandleClearInbox, me, http.MethodPost, "", "", bodyOf(first, second, partners)).Code; code != http.StatusNoContent {
		t.Fatalf("clear: %d", code)
	}
	expect("after clear", me, "나중에 온 것")
	expect("partner", partner, "상대 것")

	if code := call(a.HandleRestoreInboxItems, partner, http.MethodPost, "", "", bodyOf(first, second)).Code; code != http.StatusNotFound {
		t.Fatalf("restore by partner: %d", code)
	}
	if code := call(a.HandleRestoreInboxItems, me, http.MethodPost, "", "", bodyOf(first, second)).Code; code != http.StatusNoContent {
		t.Fatalf("restore: %d", code)
	}
	expect("after restore", me, "나중에 온 것", "둘", "하나")

	// 먼저 지운 것이 되돌릴 수 있는 동안을 지났으면 나머지만 되돌린다.
	call(a.HandleClearInbox, me, http.MethodPost, "", "", bodyOf(first, second))
	if _, err := a.DB.Exec(ctx, `update inbox_items set deleted_at = now() - interval '2 minutes' where id = $1`, first); err != nil {
		t.Fatal(err)
	}
	if code := call(a.HandleRestoreInboxItems, me, http.MethodPost, "", "", bodyOf(first, second)).Code; code != http.StatusNoContent {
		t.Fatalf("restore some: %d", code)
	}
	expect("after partial restore", me, "나중에 온 것", "둘")

	for name, body := range map[string]string{"empty": bodyOf(), "too many": bodyOf(slices.Repeat([]string{first}, 41)...), "broken": "{"} {
		if code := call(a.HandleClearInbox, me, http.MethodPost, "", "", body).Code; code != http.StatusBadRequest {
			t.Fatalf("%s: %d", name, code)
		}
	}
}

func TestInboxReadsOnlyTheTappedItem(t *testing.T) {
	a := newDBApp(t)
	me, partner := newTestCouple(t, a)
	a.NotifyUsersWithInbox(context.Background(), []string{me.ID}, core.PushNote{Kind: core.PushSchedule, Body: "하나", Path: "/calendar"})
	a.NotifyUsersWithInbox(context.Background(), []string{me.ID}, core.PushNote{Kind: core.PushSchedule, Body: "둘", Path: "/calendar"})
	unread := func() (bodies []string) {
		for _, item := range shownInbox(t, a, me) {
			if item.Unread {
				bodies = append(bodies, item.Body)
			}
		}
		return bodies
	}
	latest := shownInbox(t, a, me)[0].ID
	call(a.HandleReadInboxItem, partner, http.MethodPost, "", latest, "")
	if got := unread(); len(got) != 2 {
		t.Fatalf("남의 소식은 읽은 것으로 두지 못해야 합니다: %v", got)
	}
	if rec := call(a.HandleReadInboxItem, me, http.MethodPost, "", latest, ""); rec.Code != http.StatusNoContent {
		t.Fatalf("read: %d %s", rec.Code, rec.Body)
	}
	if got := unread(); !slices.Equal(got, []string{"하나"}) {
		t.Fatalf("누른 소식만 읽은 것이 돼야 합니다: %v", got)
	}
	// 잇달아 온 소식이 읽은 줄에 모이면 받은 때가 바뀐다.
	if _, err := a.DB.Exec(context.Background(), `update inbox_items set created_at = now() where id = $1`, latest); err != nil {
		t.Fatal(err)
	}
	if got := unread(); len(got) != 2 {
		t.Fatalf("읽은 줄에 새로 모이면 다시 안 읽은 것이 돼야 합니다: %v", got)
	}
}
