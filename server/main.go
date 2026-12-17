package main

import (
	"context"
	_ "embed"
	"errors"
	"flag"
	"fmt"
	"io"
	"log"
	"net/http"
	"os"
	"os/signal"
	"path/filepath"
	"sync"
	"syscall"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"

	"thread-of-destiny/server/internal/dotenv"
)

//go:embed schema.sql
var schemaSQL string

// docker stop은 SIGTERM을 보내고 10초 뒤에 죽인다. 그 안에 하던 요청과 알림을 마치고 끝낸다.
const shutdownTimeout = 8 * time.Second

func main() {
	ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer stop()
	if err := run(ctx, os.Args[1:], os.Stdin); err != nil {
		log.Fatal(err)
	}
}

// run은 ctx가 끝날 때까지 서버를 돌린다. 끝나면 새 요청을 받지 않고 하던 일을 마친 뒤 돌아온다.
func run(ctx context.Context, args []string, stdin io.Reader) error {
	flags := flag.NewFlagSet("server", flag.ContinueOnError)
	resetSeed := flags.Bool("reset-seed", false, "모든 데이터를 지우고 더미 데이터를 다시 넣는다")
	emailCouple := flags.String("create-email-couple", "", "이메일 로그인 계정 둘(쉼표로 구분)을 커플로 만들고 끝낸다. 비밀번호는 표준 입력에서 한 줄에 하나씩 읽는다")
	emailNicknames := flags.String("nicknames", "도윤,서연", "-create-email-couple로 만들 두 계정의 닉네임(쉼표로 구분)")
	if err := flags.Parse(args); err != nil {
		return err
	}

	dotenv.Load(".env", "../.env")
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

	var jobs sync.WaitGroup
	for _, job := range a.jobs() {
		jobs.Go(func() { job.run(ctx) })
	}

	log.Printf("listening on %s (dev login: %v, push: %v)", cfg.Addr, cfg.DevLogin, a.apns != nil)
	srv := &http.Server{Addr: cfg.Addr, Handler: logMiddleware(a.routes()), ReadHeaderTimeout: 10 * time.Second}
	// Shutdown은 열려 있는 연결이 끝나기를 기다려서, 끝나지 않는 SSE를 먼저 닫아 준다.
	srv.RegisterOnShutdown(func() { close(a.stopping) })
	failed := make(chan error, 1)
	go func() { failed <- srv.ListenAndServe() }()
	select {
	case err := <-failed:
		return err
	case <-ctx.Done():
	}

	log.Print("끄는 신호를 받아 하던 요청을 마칩니다")
	grace, cancel := context.WithTimeout(context.Background(), shutdownTimeout)
	defer cancel()
	err = srv.Shutdown(grace)
	if !waitUntil(grace, &jobs, &a.notifying) {
		err = errors.Join(err, errors.New("뒤에서 돌던 작업이 제때 끝나지 않았습니다"))
	}
	return err
}

// waitUntil은 groups가 모두 끝나면 true를, 그 전에 ctx가 끝나면 false를 돌려준다.
func waitUntil(ctx context.Context, groups ...*sync.WaitGroup) bool {
	done := make(chan struct{})
	go func() {
		for _, g := range groups {
			g.Wait()
		}
		close(done)
	}()
	select {
	case <-done:
		return true
	case <-ctx.Done():
		return false
	}
}
