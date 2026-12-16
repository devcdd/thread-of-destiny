package main

import (
	"context"
	"crypto/rand"
	"encoding/hex"
	"os"
	"testing"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"
)

// newDBApp은 진짜 PostgreSQL에 붙은 app을 준다. 테스트마다 스키마를 새로 만들어서 그 DB에 있던 데이터와 섞이지 않는다.
// 로컬에서는 TEST_DATABASE_URL=postgres://tod:tod@localhost:5440/tod?sslmode=disable 처럼 개발 DB를 가리키면 된다.
func newDBApp(t *testing.T) *app {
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
	a := &app{cfg: config{JWTSecret: []byte("test-secret-test-secret-test-secret")}, db: db, now: time.Now}
	t.Cleanup(func() {
		a.notifying.Wait()
		if _, err := db.Exec(ctx, `drop schema if exists `+schema+` cascade`); err != nil {
			t.Errorf("drop schema: %v", err)
		}
		db.Close()
	})
	if _, err := db.Exec(ctx, `create schema `+schema); err != nil {
		t.Fatal(err)
	}
	if _, err := db.Exec(ctx, schemaSQL); err != nil {
		t.Fatalf("schema: %v", err)
	}
	return a
}

func newTestUser(t *testing.T, a *app) user {
	t.Helper()
	var id string
	if err := a.db.QueryRow(context.Background(), `insert into users (nickname) values ('테스트') returning id::text`).Scan(&id); err != nil {
		t.Fatal(err)
	}
	u, err := a.getUser(context.Background(), id)
	if err != nil {
		t.Fatal(err)
	}
	return u
}
