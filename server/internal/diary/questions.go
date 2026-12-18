package diary

import (
	"context"
	_ "embed"
	"encoding/json"
	"errors"

	"github.com/jackc/pgx/v5"

	"thread-of-destiny/server/internal/core"
)

// 처음 채운 오늘의 질문. 한 번만 넣고, 그 뒤로 더하거나 고치는 것은 DB의 daily_questions에서 한다.
//
//go:embed daily_questions_seed.json
var dailyQuestionsSeed []byte

type seedQuestion struct {
	Day   string `json:"day"`
	Body  string `json:"body"`
	Topic string `json:"topic"`
	Depth string `json:"depth"`
}

type dailyQuestion struct {
	Day  string `json:"day"`
	Body string `json:"body"`
}

func (a *Service) SeedDailyQuestions(ctx context.Context) error {
	var list []seedQuestion
	if err := json.Unmarshal(dailyQuestionsSeed, &list); err != nil {
		return err
	}
	tx, err := a.DB.Begin(ctx)
	if err != nil {
		return err
	}
	defer tx.Rollback(ctx)
	tag, err := tx.Exec(ctx, `insert into data_migrations (name) values ('seed-daily-questions') on conflict do nothing`)
	if err != nil {
		return err
	}
	if tag.RowsAffected() == 0 {
		return nil
	}
	for _, q := range list {
		if _, err := tx.Exec(ctx, `insert into daily_questions (day, body, topic, depth) values ($1, $2, $3, $4) on conflict do nothing`,
			q.Day, q.Body, q.Topic, q.Depth); err != nil {
			return err
		}
	}
	return tx.Commit(ctx)
}

// questionOf는 그날 질문을 돌려준다. 질문이 없는 날이면 nil이다.
func questionOf(ctx context.Context, db core.Queryer, d core.Day) (*dailyQuestion, error) {
	q := dailyQuestion{Day: core.FormatDay(d)}
	err := db.QueryRow(ctx, `select body from daily_questions where day = $1`, d).Scan(&q.Body)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	return &q, nil
}
