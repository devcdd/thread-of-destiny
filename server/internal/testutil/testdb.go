package testutil

import (
	"context"
	"crypto/rand"
	"crypto/sha256"
	"encoding/hex"
	"fmt"
	"os"
	"sync"
	"testing"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"

	"thread-of-destiny/server/internal/core"
)

// 여러 패키지의 테스트 프로세스가 템플릿을 동시에 만들지 않게 잡는 advisory lock 번호
const templateLock = 7_041_118

// schema.sql을 돌리는 데 테스트 하나에 0.4초쯤 걸려서, 한 번 만든 템플릿 DB를 테스트마다 복사한다. 복사는 30ms쯤이다.
var templateOf = sync.OnceValues(func() (string, error) { return ensureTemplate(context.Background(), os.Getenv("TEST_DATABASE_URL")) })

// 테스트 DB를 만들고 지우는 연결. 프로세스가 끝나면 같이 닫힌다.
var adminOf = sync.OnceValues(func() (*pgxpool.Pool, error) {
	cfg, err := pgxpool.ParseConfig(os.Getenv("TEST_DATABASE_URL"))
	if err != nil {
		return nil, err
	}
	cfg.MaxConns = 2
	return pgxpool.NewWithConfig(context.Background(), cfg)
})

// ensureTemplate은 schema.sql 내용마다 템플릿 DB를 하나 둔다. 이름에 해시를 넣어서 스키마를 고치면 새로 만든다.
// 예전 스키마의 템플릿은 저절로 지워지지 않는다. 지우려면 is_template을 끄고 drop database 한다.
func ensureTemplate(ctx context.Context, dsn string) (string, error) {
	sum := sha256.Sum256([]byte(core.SchemaSQL))
	name := "tod_tmpl_" + hex.EncodeToString(sum[:6])
	conn, err := pgx.Connect(ctx, dsn)
	if err != nil {
		return "", err
	}
	// 연결을 닫으면 lock도 풀린다.
	defer conn.Close(ctx)
	if _, err := conn.Exec(ctx, `select pg_advisory_lock($1)`, templateLock); err != nil {
		return "", err
	}
	var exists bool
	if err := conn.QueryRow(ctx, `select exists (select 1 from pg_database where datname = $1)`, name).Scan(&exists); err != nil || exists {
		return name, err
	}
	// 다 만든 뒤에 이름을 바꿔서, 만들다 멈춘 템플릿을 복사하는 일이 없다. 멈춘 프로세스가 남긴 것은 지우고 다시 만든다.
	building := name + "_build"
	for _, sql := range []string{`drop database if exists ` + building + ` with (force)`, `create database ` + building} {
		if _, err := conn.Exec(ctx, sql); err != nil {
			return "", err
		}
	}
	cfg, err := pgx.ParseConfig(dsn)
	if err != nil {
		return "", err
	}
	cfg.Database = building
	db, err := pgx.ConnectConfig(ctx, cfg)
	if err != nil {
		return "", err
	}
	_, err = db.Exec(ctx, core.SchemaSQL)
	db.Close(ctx)
	if err != nil {
		return "", fmt.Errorf("schema: %w", err)
	}
	// 템플릿에 붙은 세션이 하나라도 있으면 복사가 막혀서 접속을 막아 둔다.
	for _, sql := range []string{`alter database ` + building + ` with is_template true allow_connections false`, `alter database ` + building + ` rename to ` + name} {
		if _, err := conn.Exec(ctx, sql); err != nil {
			return "", err
		}
	}
	return name, nil
}

// NewDBApp은 진짜 PostgreSQL에 붙은 app을 준다. 테스트마다 템플릿을 복사한 DB를 새로 써서 다른 테스트나 그 서버에 있던 데이터와 섞이지 않는다.
// 로컬에서는 TEST_DATABASE_URL=postgres://tod:tod@localhost:5440/tod?sslmode=disable 처럼 개발 DB를 가리키면 된다. DB를 만들 수 있는 계정이어야 한다.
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
	template, err := templateOf()
	if err != nil {
		t.Fatalf("템플릿 DB: %v", err)
	}
	admin, err := adminOf()
	if err != nil {
		t.Fatal(err)
	}
	raw := make([]byte, 8)
	if _, err := rand.Read(raw); err != nil {
		t.Fatal(err)
	}
	name := "tod_test_" + hex.EncodeToString(raw)
	if _, err := admin.Exec(ctx, `create database `+name+` template `+template); err != nil {
		t.Fatal(err)
	}
	var db *pgxpool.Pool
	a := &core.App{Cfg: core.Config{JWTSecret: []byte("test-secret-test-secret-test-secret")}, Now: time.Now}
	t.Cleanup(func() {
		a.Notifying.Wait()
		if db != nil {
			db.Close()
		}
		if _, err := admin.Exec(ctx, `drop database if exists `+name+` with (force)`); err != nil {
			t.Errorf("drop database: %v", err)
		}
	})
	cfg, err := pgxpool.ParseConfig(dsn)
	if err != nil {
		t.Fatal(err)
	}
	cfg.ConnConfig.Database = name
	if db, err = pgxpool.NewWithConfig(ctx, cfg); err != nil {
		t.Fatal(err)
	}
	a.DB = db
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
