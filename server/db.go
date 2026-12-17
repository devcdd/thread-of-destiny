package main

import (
	"context"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"
)

// 풀과 트랜잭션이 함께 만족하는 인터페이스. 같은 질의를 트랜잭션 안팎에서 쓰는 함수가 받는다.
type (
	queryer interface {
		QueryRow(ctx context.Context, sql string, args ...any) pgx.Row
	}
	rowsQueryer interface {
		Query(ctx context.Context, sql string, args ...any) (pgx.Rows, error)
	}
	reader interface {
		queryer
		rowsQueryer
	}
	execer interface {
		Exec(ctx context.Context, sql string, args ...any) (pgconn.CommandTag, error)
	}
)

// signOutEverywhere는 userID가 로그인해 둔 모든 기기와 위젯의 토큰을 지운다.
func signOutEverywhere(ctx context.Context, q execer, userID string) error {
	for _, table := range []string{"refresh_tokens", "device_tokens", "widget_tokens"} {
		if _, err := q.Exec(ctx, `delete from `+table+` where user_id::text = $1`, userID); err != nil {
			return err
		}
	}
	return nil
}
