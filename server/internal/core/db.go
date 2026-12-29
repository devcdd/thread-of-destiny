package core

import (
	"context"
	"net/http"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"

	"thread-of-destiny/server/internal/httpx"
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

// MissingOrChanged는 조건을 단 수정이 table에서 한 줄도 못 찾았을 때 답할 오류를 준다. 줄이 남아 있으면 그사이 바뀐 것이라 409에 changed를, 없으면 404에 missing을 쓴다.
func MissingOrChanged(ctx context.Context, q Queryer, table, id string, u User, missing, changed string) error {
	var exists bool
	if err := q.QueryRow(ctx, `select exists (select 1 from `+table+` where id::text = $1 and couple_id = $2)`, id, u.CoupleID).Scan(&exists); err != nil {
		return err
	}
	if exists {
		return httpx.Error(http.StatusConflict, changed)
	}
	return httpx.Error(http.StatusNotFound, missing)
}

// SignOutEverywhere는 userID가 로그인해 둔 모든 기기와 위젯의 토큰, 채팅 API key를 지운다.
func SignOutEverywhere(ctx context.Context, q Execer, userID string) error {
	for _, table := range []string{"refresh_tokens", "device_tokens", "widget_tokens", "chat_api_keys"} {
		if _, err := q.Exec(ctx, `delete from `+table+` where user_id::text = $1`, userID); err != nil {
			return err
		}
	}
	return nil
}
