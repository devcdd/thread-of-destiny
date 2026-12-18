package server

import (
	"context"
	"encoding/json"
	"net/http"
	"testing"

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
