package balance

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"slices"
	"strings"
	"testing"
	"time"

	"thread-of-destiny/server/internal/core"
	"thread-of-destiny/server/internal/httpx"
	"thread-of-destiny/server/internal/testutil"
)

func TestGames(t *testing.T) {
	ids, labels, counts := map[string]bool{}, map[string]string{}, map[string]int{}
	for _, g := range games {
		if g.ID == "" || ids[g.ID] {
			t.Errorf("id가 비었거나 겹친다: %q", g.ID)
		}
		ids[g.ID] = true
		counts[g.Category]++
		for _, label := range []string{g.A, g.B} {
			if label == "" || label != strings.TrimSpace(label) || len([]rune(label)) > 30 {
				t.Errorf("%s 선택지가 비었거나 길다: %q", g.ID, label)
			}
			if other, ok := labels[label]; ok {
				t.Errorf("%s와 %s의 선택지가 겹친다: %q", other, g.ID, label)
			}
			labels[label] = g.ID
		}
	}
	if counts["love"] < 100 || counts["fun"] < 100 || len(counts) != 2 {
		t.Errorf("종류별 개수 = %v", counts)
	}
}

func TestShuffledFor(t *testing.T) {
	first, second := shuffledFor("couple-1"), shuffledFor("couple-2")
	if !slices.Equal(first, shuffledFor("couple-1")) {
		t.Error("같은 커플에게는 늘 같은 차례여야 한다")
	}
	if slices.Equal(first, second) || slices.Equal(first, games) {
		t.Error("커플마다 다르게 섞어야 한다")
	}
	byID := func(x, y game) int { return strings.Compare(x.ID, y.ID) }
	if !slices.Equal(slices.SortedFunc(slices.Values(first), byID), slices.SortedFunc(slices.Values(games), byID)) {
		t.Error("섞어도 빠지거나 겹치는 게임이 없어야 한다")
	}
}

func stateIn(t *testing.T, list []gameState, id string) gameState {
	t.Helper()
	i := slices.IndexFunc(list, func(s gameState) bool { return s.ID == id })
	if i < 0 {
		t.Fatalf("목록에 %s가 없다", id)
	}
	return list[i]
}

func call(t *testing.T, h httpx.Handler, u core.User, id, body string, out any) int {
	t.Helper()
	r := httptest.NewRequest(http.MethodPut, "/api/balance/"+id+"/answer", strings.NewReader(body))
	r.SetPathValue("id", id)
	r = r.WithContext(context.WithValue(r.Context(), core.CtxKey{}, u))
	rec := httptest.NewRecorder()
	h.ServeHTTP(rec, r)
	if rec.Code == http.StatusOK {
		if err := json.Unmarshal(rec.Body.Bytes(), out); err != nil {
			t.Fatal(err)
		}
	}
	return rec.Code
}

func TestAnswerGame(t *testing.T) {
	a := &Service{App: testutil.NewDBApp(t)}
	me, partner := testutil.NewTestCouple(t, a.App)
	id := games[0].ID

	var s gameState
	if code := call(t, a.HandleAnswerGame, me, id, `{"choice":"a"}`, &s); code != http.StatusOK || s.Mine == nil || *s.Mine != "a" || s.PartnerAnswered {
		t.Fatalf("처음 고르기 = %d %+v", code, s)
	}
	if code := call(t, a.HandleAnswerGame, me, id, `{"choice":"b"}`, &s); code != http.StatusOK || *s.Mine != "b" {
		t.Fatalf("상대가 고르기 전 바꾸기 = %d %+v", code, s)
	}

	var list struct{ Games []gameState }
	if code := call(t, a.HandleListGames, partner, "", "", &list); code != http.StatusOK || len(list.Games) != len(games) {
		t.Fatalf("목록 = %d, %d개", code, len(list.Games))
	}
	if g := stateIn(t, list.Games, id); !g.PartnerAnswered || g.Partner != nil || g.OpenedAt != nil {
		t.Errorf("내가 고르기 전에는 상대 답을 가려야 한다: %+v", g)
	}

	var p gameState
	if code := call(t, a.HandleAnswerGame, partner, id, `{"choice":"a"}`, &p); code != http.StatusOK || p.Partner == nil || *p.Partner != "b" {
		t.Fatalf("둘 다 고른 뒤 = %d %+v", code, p)
	}
	list.Games = nil
	call(t, a.HandleListGames, me, "", "", &list)
	if g := stateIn(t, list.Games, id); g.OpenedAt == nil || p.MineAt == nil || !g.OpenedAt.Equal(*p.MineAt) {
		t.Errorf("답이 열린 때는 나중에 고른 사람이 고른 때여야 한다: %+v", g)
	}
	if code := call(t, a.HandleAnswerGame, me, id, `{"choice":"a"}`, &s); code != http.StatusConflict {
		t.Errorf("답이 열린 뒤 바꾸기 = %d, want 409", code)
	}
	if code := call(t, a.HandleAnswerGame, me, id, `{"choice":"c"}`, &s); code != http.StatusBadRequest {
		t.Errorf("없는 선택지 = %d, want 400", code)
	}
	if code := call(t, a.HandleAnswerGame, me, "love-999", `{"choice":"a"}`, &s); code != http.StatusNotFound {
		t.Errorf("없는 게임 = %d, want 404", code)
	}

	other, _ := testutil.NewTestCouple(t, a.App)
	list.Games = nil
	call(t, a.HandleListGames, other, "", "", &list)
	if g := stateIn(t, list.Games, id); g.PartnerAnswered || g.Mine != nil {
		t.Errorf("다른 커플의 답이 보인다: %+v", g)
	}
}

func TestAnswerNotifiesOncePerSitting(t *testing.T) {
	a := &Service{App: testutil.NewDBApp(t)}
	me, partner := testutil.NewTestCouple(t, a.App)
	now := time.Now()
	a.Now = func() time.Time { return now }
	count := func() (n int) {
		a.Notifying.Wait()
		if err := a.DB.QueryRow(context.Background(), `select count(*) from inbox_items where user_id = $1 and path = '/decide/balance'`, partner.ID).Scan(&n); err != nil {
			t.Fatal(err)
		}
		return n
	}
	var s gameState
	for _, g := range games[:3] {
		call(t, a.HandleAnswerGame, me, g.ID, `{"choice":"a"}`, &s)
	}
	if n := count(); n != 1 {
		t.Errorf("이어서 세 개를 고르면 알림 = %d개, want 1", n)
	}
	now = now.Add(notifyGap)
	call(t, a.HandleAnswerGame, me, games[3].ID, `{"choice":"a"}`, &s)
	if n := count(); n != 2 {
		t.Errorf("쉬었다 다시 고르면 알림 = %d개, want 2", n)
	}

	call(t, a.HandleAnswerGame, partner, games[0].ID, `{"choice":"b"}`, &s)
	a.Notifying.Wait()
	var path string
	if err := a.DB.QueryRow(context.Background(), `select path from inbox_items where user_id = $1`, me.ID).Scan(&path); err != nil {
		t.Fatal(err)
	}
	if path != "/decide/balance?view=results" {
		t.Errorf("답이 열렸다는 알림의 주소 = %q", path)
	}
}

func TestInvitePartner(t *testing.T) {
	a := &Service{App: testutil.NewDBApp(t)}
	me, partner := testutil.NewTestCouple(t, a.App)
	now := time.Now()
	a.Now = func() time.Time { return now }
	invite := func() int { return call(t, a.HandleInvitePartner, me, "", "", nil) }
	invited := func() (n int) {
		t.Helper()
		a.Notifying.Wait()
		if err := a.DB.QueryRow(context.Background(), `select count(*) from inbox_items where user_id = $1 and body like '%같이 하자고%'`, partner.ID).Scan(&n); err != nil {
			t.Fatal(err)
		}
		return n
	}
	if code := invite(); code != http.StatusConflict {
		t.Errorf("상대가 고를 게임이 없을 때 = %d, want 409", code)
	}
	var s gameState
	call(t, a.HandleAnswerGame, me, games[0].ID, `{"choice":"a"}`, &s)
	if code := invite(); code != http.StatusNoContent || invited() != 1 {
		t.Fatalf("같이 하자고 하기 = %d, 알림 %d개", code, invited())
	}
	if code := invite(); code != http.StatusConflict || invited() != 1 {
		t.Errorf("바로 다시 = %d, 알림 %d개, want 409, 1개", code, invited())
	}
	now = now.Add(inviteGap)
	if code := invite(); code != http.StatusNoContent || invited() != 2 {
		t.Errorf("한 시간 뒤 = %d, 알림 %d개, want 204, 2개", code, invited())
	}
	now = now.Add(inviteGap)
	call(t, a.HandleAnswerGame, partner, games[0].ID, `{"choice":"a"}`, &s)
	if code := invite(); code != http.StatusConflict {
		t.Errorf("상대가 다 고른 뒤 = %d, want 409", code)
	}
}
