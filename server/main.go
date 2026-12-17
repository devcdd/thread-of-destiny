package main

import (
	"context"
	_ "embed"
	"flag"
	"fmt"
	"io"
	"log"
	"net/http"
	"os"
	"path/filepath"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"
)

//go:embed schema.sql
var schemaSQL string

func main() {
	if err := run(context.Background(), os.Args[1:], os.Stdin); err != nil {
		log.Fatal(err)
	}
}

func run(ctx context.Context, args []string, stdin io.Reader) error {
	flags := flag.NewFlagSet("server", flag.ContinueOnError)
	resetSeed := flags.Bool("reset-seed", false, "모든 데이터를 지우고 더미 데이터를 다시 넣는다")
	emailCouple := flags.String("create-email-couple", "", "이메일 로그인 계정 둘(쉼표로 구분)을 커플로 만들고 끝낸다. 비밀번호는 표준 입력에서 한 줄에 하나씩 읽는다")
	emailNicknames := flags.String("nicknames", "도윤,서연", "-create-email-couple로 만들 두 계정의 닉네임(쉼표로 구분)")
	if err := flags.Parse(args); err != nil {
		return err
	}

	loadDotEnv(".env", "../.env")
	cfg, err := loadConfig()
	if err != nil {
		return err
	}
	db, err := pgxpool.New(ctx, cfg.DatabaseURL)
	if err != nil {
		return err
	}
	defer db.Close()
	if _, err := db.Exec(ctx, schemaSQL); err != nil {
		return fmt.Errorf("schema: %w", err)
	}
	if err := os.MkdirAll(filepath.Join(cfg.PhotoDir, "voices"), 0o755); err != nil {
		return fmt.Errorf("photo dir: %w", err)
	}

	a := newApp(cfg, db)
	if *emailCouple != "" {
		if err := runCreateEmailCouple(ctx, a, *emailCouple, *emailNicknames, stdin); err != nil {
			return fmt.Errorf("create-email-couple: %w", err)
		}
		log.Print("이메일 로그인 계정을 만들거나 비밀번호를 바꿨습니다")
		return nil
	}
	if err := a.prepare(ctx, *resetSeed); err != nil {
		return err
	}

	for _, job := range a.jobs() {
		go job(ctx)
	}

	log.Printf("listening on %s (dev login: %v, push: %v)", cfg.Addr, cfg.DevLogin, a.apns != nil)
	srv := &http.Server{Addr: cfg.Addr, Handler: logMiddleware(a.routes()), ReadHeaderTimeout: 10 * time.Second}
	return srv.ListenAndServe()
}
