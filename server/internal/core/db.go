package core

import (
	"context"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"
)

// 풀과 트랜잭션이 함께 만족하는 인터페이스. 같은 질의를 트랜잭션 안팎에서 쓰는 함수가 받는다.
type (
	Queryer interface {
		QueryRow(ctx context.Context, sql string, args ...any) pgx.Row
	}
	RowsQueryer interface {
		Query(ctx context.Context, sql string, args ...any) (pgx.Rows, error)
	}
	Reader interface {
		Queryer
		RowsQueryer
	}
	Execer interface {
		Exec(ctx context.Context, sql string, args ...any) (pgconn.CommandTag, error)
	}
)

// SignOutEverywhere는 userID가 로그인해 둔 모든 기기와 위젯의 토큰을 지운다.
func SignOutEverywhere(ctx context.Context, q Execer, userID string) error {
	for _, table := range []string{"refresh_tokens", "device_tokens", "widget_tokens"} {
		if _, err := q.Exec(ctx, `delete from `+table+` where user_id::text = $1`, userID); err != nil {
			return err
		}
	}
	return nil
}
