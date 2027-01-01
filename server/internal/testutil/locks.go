package testutil

import (
	"bytes"
	"context"
	"io"
	"net"
	"sync/atomic"
	"testing"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"

	"thread-of-destiny/server/internal/core"
)

// WaitForLock은 a의 DB에서 누군가 잠금을 기다리기 시작할 때까지 기다린다.
func WaitForLock(t *testing.T, a *core.App) {
	t.Helper()
	for range 200 {
		var isWaiting bool
		if err := a.DB.QueryRow(context.Background(), `select exists (select 1 from pg_stat_activity where datname = current_database() and wait_event_type = 'Lock')`).Scan(&isWaiting); err != nil {
			t.Fatal(err)
		}
		if isWaiting {
			return
		}
		time.Sleep(10 * time.Millisecond)
	}
	t.Fatal("잠금을 기다리는 요청이 없습니다")
}

// WhileLockingCouple은 커플의 두 행을 id 순서로 하나씩 잠그고, 그 사이에 run을 돌린다.
// run이 다른 차례로 잠그면 서로 기다리다 한쪽이 실패하고, 이쪽이 실패하면 테스트를 실패시킨다.
func WhileLockingCouple(t *testing.T, a *core.App, one, other core.User, run func()) {
	t.Helper()
	ctx := context.Background()
	first, second := one.ID, other.ID
	if second < first {
		first, second = second, first
	}
	tx, err := a.DB.Begin(ctx)
	if err != nil {
		t.Fatal(err)
	}
	defer tx.Rollback(ctx)
	const lock = `select 1 from users where id = $1 for no key update`
	if _, err := tx.Exec(ctx, lock, first); err != nil {
		t.Fatal(err)
	}
	done := make(chan struct{})
	go func() {
		defer close(done)
		run()
	}()
	WaitForLock(t, a)
	if _, err := tx.Exec(ctx, lock, second); err != nil {
		t.Errorf("두 사람을 id 순서로 잠그는 요청이 실패했습니다: %v", err)
	}
	tx.Rollback(ctx)
	<-done
}

// LoseCommitReply는 a가 커밋을 DB에 보내되 답은 받지 못하게 한다. 돌려준 함수를 부르면 원래 연결로 돌아간다.
func LoseCommitReply(t *testing.T, a *core.App) (restore func()) {
	t.Helper()
	cfg := a.DB.Config()
	dial := cfg.ConnConfig.DialFunc
	cfg.ConnConfig.DialFunc = func(ctx context.Context, network, addr string) (net.Conn, error) {
		conn, err := dial(ctx, network, addr)
		return &deafConn{Conn: conn}, err
	}
	deaf, err := pgxpool.NewWithConfig(context.Background(), cfg)
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(deaf.Close)
	healthy := a.DB
	// 앞선 요청이 뒤에서 보내는 알림도 a.DB를 읽어서, 다 끝난 뒤에 바꾼다.
	swap := func(db *pgxpool.Pool) {
		a.Notifying.Wait()
		a.DB = db
	}
	swap(deaf)
	return func() { swap(healthy) }
}

// deafConn은 커밋을 보낸 뒤로는 답을 읽고도 끊긴 것으로 답하는 연결이다.
type deafConn struct {
	net.Conn
	hasCommitted atomic.Bool
}

func (c *deafConn) Write(b []byte) (int, error) {
	if bytes.Contains(b, []byte("commit\x00")) {
		c.hasCommitted.Store(true)
	}
	return c.Conn.Write(b)
}

func (c *deafConn) Read(b []byte) (int, error) {
	n, err := c.Conn.Read(b)
	if err == nil && c.hasCommitted.Load() {
		return 0, io.ErrUnexpectedEOF
	}
	return n, err
}
