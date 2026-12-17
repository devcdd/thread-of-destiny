package account

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"thread-of-destiny/server/internal/httpx"
)

func signInForTest(t *testing.T, a *Service) string {
	t.Helper()
	session, err := a.issueSession(context.Background(), newTestUser(t, a), nil)
	if err != nil {
		t.Fatal(err)
	}
	return session.RefreshToken
}

func postToken(a *Service, h httpx.Handler, ctx context.Context, token string) *httptest.ResponseRecorder {
	body, _ := json.Marshal(map[string]string{"refreshToken": token})
	rec := httptest.NewRecorder()
	h.ServeHTTP(rec, httptest.NewRequest(http.MethodPost, "/", strings.NewReader(string(body))).WithContext(ctx))
	return rec
}

// refresh는 token으로 갱신해 보고, 받아 주면 새 refresh token을 준다.
func refresh(t *testing.T, a *Service, token string) (status int, next string) {
	t.Helper()
	rec := postToken(a, a.HandleRefresh, context.Background(), token)
	if rec.Code != http.StatusOK {
		return rec.Code, ""
	}
	var session sessionResponse
	if err := json.Unmarshal(rec.Body.Bytes(), &session); err != nil {
		t.Fatal(err)
	}
	if session.RefreshToken == "" || session.RefreshToken == token || session.AccessToken == "" {
		t.Fatalf("새 세션이 이상합니다: %+v", session)
	}
	return rec.Code, session.RefreshToken
}

func mustRefresh(t *testing.T, a *Service, token string) string {
	t.Helper()
	status, next := refresh(t, a, token)
	if status != http.StatusOK {
		t.Fatalf("갱신 = %d, want 200", status)
	}
	return next
}

func wantRejected(t *testing.T, a *Service, name, token string) {
	t.Helper()
	if status, _ := refresh(t, a, token); status != http.StatusUnauthorized {
		t.Errorf("%s: 갱신 = %d, want 401", name, status)
	}
}

// 갱신 응답이 가는 길에 사라지면 클라이언트는 옛 토큰만 들고 있다. 얼마나 지나서 돌아오든 그 토큰으로 다시 갱신돼야 한다.
func TestRefreshSurvivesLostResponse(t *testing.T) {
	a := newDBApp(t)
	first := signInForTest(t, a)
	lost := mustRefresh(t, a, first)

	now := time.Now()
	a.Now = func() time.Time { return now.Add(3 * time.Hour) }
	second := mustRefresh(t, a, first)

	// second가 돌아오면 클라이언트가 second를 받은 것이라, first와 끝내 닿지 못한 lost를 더 받지 않는다.
	third := mustRefresh(t, a, second)
	wantRejected(t, a, "이전 토큰", first)
	wantRejected(t, a, "닿지 못한 토큰", lost)

	// third가 닿았는지는 아직 모르니 second는 계속 받는다.
	mustRefresh(t, a, second)
	mustRefresh(t, a, third)
}

// 탭 두 개가 같은 토큰으로 함께 갱신하면 둘 다 받아 주고, 그중 저장소에 남은 토큰이 돌아오면 나머지를 물린다.
func TestRefreshAcceptsConcurrentTabs(t *testing.T) {
	a := newDBApp(t)
	first := signInForTest(t, a)
	tabA := mustRefresh(t, a, first)
	tabB := mustRefresh(t, a, first)

	mustRefresh(t, a, tabB)
	wantRejected(t, a, "이전 토큰", first)
	wantRejected(t, a, "덮어쓴 토큰", tabA)
}

func TestRefreshRejectsUnusableTokens(t *testing.T) {
	a := newDBApp(t)
	token := signInForTest(t, a)

	wantRejected(t, a, "없는 토큰", "no-such-token")
	if rec := postToken(a, a.HandleRefresh, context.Background(), ""); rec.Code != http.StatusBadRequest {
		t.Errorf("빈 토큰 = %d, want 400", rec.Code)
	}

	now := time.Now()
	a.Now = func() time.Time { return now.Add(refreshTokenTTL + time.Minute) }
	wantRejected(t, a, "만료된 토큰", token)
}

// 화면은 401을 받으면 세션을 지운다. DB가 답하지 못한 것까지 401로 답하면 멀쩡한 세션이 지워진다.
func TestRefreshKeepsSessionOnDBError(t *testing.T) {
	a := newDBApp(t)
	token := signInForTest(t, a)

	canceled, cancel := context.WithCancel(context.Background())
	cancel()
	if rec := postToken(a, a.HandleRefresh, canceled, token); rec.Code != http.StatusInternalServerError {
		t.Errorf("DB 오류 = %d, want 500", rec.Code)
	}
	mustRefresh(t, a, token)
}

// 로그아웃은 아직 물러나지 않은 앞뒤 토큰까지 지워야 한다. 하나라도 남으면 로그아웃한 뒤에도 그 토큰으로 들어온다.
func TestSignOutRemovesUnconfirmedNeighbors(t *testing.T) {
	a := newDBApp(t)
	signOut := func(token string) {
		t.Helper()
		if rec := postToken(a, a.HandleSignOut, context.Background(), token); rec.Code != http.StatusNoContent {
			t.Fatalf("로그아웃 = %d, want 204", rec.Code)
		}
	}

	// current가 갱신에 쓰인 적이 없어서 prev와 sibling이 아직 살아 있다.
	prev := signInForTest(t, a)
	current := mustRefresh(t, a, prev)
	sibling := mustRefresh(t, a, prev)
	signOut(current)
	wantRejected(t, a, "로그아웃한 토큰", current)
	wantRejected(t, a, "이전 토큰", prev)
	wantRejected(t, a, "같은 토큰에서 나온 토큰", sibling)

	held := signInForTest(t, a)
	undelivered := mustRefresh(t, a, held)
	signOut(held)
	wantRejected(t, a, "닿지 못한 다음 토큰", undelivered)

	other := signInForTest(t, a)
	signOut(signInForTest(t, a))
	mustRefresh(t, a, other)
}

func TestPruneRefreshTokens(t *testing.T) {
	a := newDBApp(t)
	ctx := context.Background()
	u := newTestUser(t, a)
	rows := []struct {
		name               string
		expiresIn, rotated string
		kept               bool
	}{
		{"쓰는 중", "30 days", "", true},
		{"어제 물러남", "30 days", "1 day", true},
		{"8일 전에 물러남", "30 days", "8 days", false},
		{"어제 만료", "-1 day", "", true},
		{"8일 전에 만료", "-8 days", "", false},
	}
	for _, row := range rows {
		if _, err := a.DB.Exec(ctx, `insert into refresh_tokens (token_hash, user_id, expires_at, rotated_at)
			values ($1, $2, now() + $3::interval, now() - nullif($4, '')::interval)`, []byte(row.name), u.ID, row.expiresIn, row.rotated); err != nil {
			t.Fatal(err)
		}
	}
	if err := a.PruneRefreshTokens(ctx); err != nil {
		t.Fatal(err)
	}
	for _, row := range rows {
		var kept bool
		if err := a.DB.QueryRow(ctx, `select exists (select 1 from refresh_tokens where token_hash = $1)`, []byte(row.name)).Scan(&kept); err != nil {
			t.Fatal(err)
		}
		if kept != row.kept {
			t.Errorf("%s: 남음 = %v, want %v", row.name, kept, row.kept)
		}
	}
}
