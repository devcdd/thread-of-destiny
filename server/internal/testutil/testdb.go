package testutil

import (
	"context"
	"crypto/rand"
	"encoding/hex"
	"os"
	"testing"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"

	"thread-of-destiny/server/internal/core"
)

// NewDBApp은 진짜 PostgreSQL에 붙은 app을 준다. 테스트마다 스키마를 새로 만들어서 그 DB에 있던 데이터와 섞이지 않는다.
// 로컬에서는 TEST_DATABASE_URL=postgres://tod:tod@localhost:5440/tod?sslmode=disable 처럼 개발 DB를 가리키면 된다.
func NewDBApp(t *testing.T) *core.App {
	t.Helper()
	dsn := os.Getenv("TEST_DATABASE_URL")
	if dsn == "" {
		// CI에서 조용히 건너뛰면 DB 테스트가 돌지 않는 것을 아무도 모른다.
		if os.Getenv("CI") != "" {
			t.Fatal("CI에서는 TEST_DATABASE_URL이 있어야 합니다")
		}
		t.Skip("TEST_DATABASE_URL이 없어서 건너뜁니다")
	}
	ctx := context.Background()
	raw := make([]byte, 8)
	if _, err := rand.Read(raw); err != nil {
		t.Fatal(err)
	}
	schema := "test_" + hex.EncodeToString(raw)
	cfg, err := pgxpool.ParseConfig(dsn)
	if err != nil {
		t.Fatal(err)
	}
	cfg.ConnConfig.RuntimeParams["search_path"] = schema
	db, err := pgxpool.NewWithConfig(ctx, cfg)
	if err != nil {
		t.Fatal(err)
	}
	a := &core.App{Cfg: core.Config{JWTSecret: []byte("test-secret-test-secret-test-secret")}, DB: db, Now: time.Now}
	t.Cleanup(func() {
		a.Notifying.Wait()
		if _, err := db.Exec(ctx, `drop schema if exists `+schema+` cascade`); err != nil {
			t.Errorf("drop schema: %v", err)
		}
		db.Close()
	})
	if _, err := db.Exec(ctx, `create schema `+schema); err != nil {
		t.Fatal(err)
	}
	if _, err := db.Exec(ctx, core.SchemaSQL); err != nil {
		t.Fatalf("schema: %v", err)
	}
	return a
}

func NewTestUser(t *testing.T, a *core.App) core.User {
	t.Helper()
	var id string
	if err := a.DB.QueryRow(context.Background(), `insert into users (nickname) values ('테스트') returning id::text`).Scan(&id); err != nil {
		t.Fatal(err)
	}
	u, err := a.GetUser(context.Background(), id)
	if err != nil {
		t.Fatal(err)
	}
	return u
}

// NewTestCouple은 두 사람을 한 커플로 묶어 돌려준다.
func NewTestCouple(t *testing.T, a *core.App) (core.User, core.User) {
	t.Helper()
	ctx := context.Background()
	var coupleID string
	if err := a.DB.QueryRow(ctx, `insert into couples (started_on) values (current_date) returning id::text`).Scan(&coupleID); err != nil {
		t.Fatal(err)
	}
	pair := [2]core.User{}
	for i := range pair {
		u := NewTestUser(t, a)
		if _, err := a.DB.Exec(ctx, `update users set couple_id = $1 where id = $2`, coupleID, u.ID); err != nil {
			t.Fatal(err)
		}
		u.CoupleID = &coupleID
		pair[i] = u
	}
	return pair[0], pair[1]
}
