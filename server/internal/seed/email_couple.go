package seed

import (
	"bufio"
	"context"
	"errors"
	"fmt"
	"io"
	"strings"
	"time"

	"thread-of-destiny/server/internal/account"
	"thread-of-destiny/server/internal/core"
)

// createEmailCouple은 이메일로 들어오는 두 계정을 커플로 잇고 더미 기록을 채운다. 앱 심사와 시연에 쓴다.
// 두 계정이 이미 있으면 비밀번호만 새로 바꾼다. 한쪽만 남았으면(탈퇴로 지워진 경우) 손대지 않고 알린다.
func (a *Service) createEmailCouple(ctx context.Context, accounts [2]account.EmailAccountInput) error {
	hashes := [2]string{}
	for i, acc := range accounts {
		if !account.ValidEmail(acc.Email) {
			return fmt.Errorf("이메일 형식이 아닙니다: %q", acc.Email)
		}
		if n := len([]rune(acc.Password)); n < account.PasswordMinLength || len(acc.Password) > account.PasswordMaxLength {
			return fmt.Errorf("%s의 비밀번호는 %d자 이상이어야 합니다", acc.Email, account.PasswordMinLength)
		}
		if strings.TrimSpace(acc.Nickname) == "" {
			return fmt.Errorf("%s의 닉네임이 비어 있습니다", acc.Email)
		}
		hash, err := account.HashPassword(acc.Password)
		if err != nil {
			return err
		}
		hashes[i] = hash
	}
	if accounts[0].Email == accounts[1].Email {
		return errors.New("두 계정의 이메일이 같습니다")
	}

	tx, err := a.DB.Begin(ctx)
	if err != nil {
		return err
	}
	defer tx.Rollback(ctx)
	var existing int
	if err := tx.QueryRow(ctx, `select count(*)::int from email_accounts where email = any($1)`,
		[]string{accounts[0].Email, accounts[1].Email}).Scan(&existing); err != nil {
		return err
	}
	switch existing {
	case 2:
		for i, acc := range accounts {
			if _, err := tx.Exec(ctx, `update email_accounts set password_hash = $2 where email = $1`, acc.Email, hashes[i]); err != nil {
				return err
			}
		}
		return tx.Commit(ctx)
	case 1:
		return errors.New("두 계정 중 하나만 남아 있습니다. 남은 계정을 지운 뒤 다시 만들어 주세요")
	}

	var coupleID string
	// 개발용 더미 커플처럼 사귄 지 석 달째로 둔다.
	if err := tx.QueryRow(ctx, `insert into couples (started_on) values ($1) returning id::text`, core.DayOf(a.Now()).AddDate(0, -2, 0)).Scan(&coupleID); err != nil {
		return err
	}
	// 더미 기록은 male, female 두 자리로 짜여 있어서 첫 계정을 male 자리에 둔다.
	ids := map[string]string{}
	for i, acc := range accounts {
		var id string
		if err := tx.QueryRow(ctx, `insert into users (couple_id, nickname, email) values ($1, $2, $3) returning id::text`,
			coupleID, strings.TrimSpace(acc.Nickname), acc.Email).Scan(&id); err != nil {
			return err
		}
		if _, err := tx.Exec(ctx, `insert into email_accounts (email, user_id, password_hash) values ($1, $2, $3)`, acc.Email, id, hashes[i]); err != nil {
			return err
		}
		ids[[]string{"male", "female"}[i]] = id
	}
	if err := a.seedRecords(ctx, tx, coupleID, ids); err != nil {
		return err
	}
	return tx.Commit(ctx)
}

// RunCreateEmailCouple은 -create-email-couple 명령이다. 비밀번호를 명령줄에 쓰면 셸 기록에 남아서 표준 입력으로 받는다.
func RunCreateEmailCouple(ctx context.Context, a *Service, emails, nicknames string, stdin io.Reader) error {
	emailList := strings.Split(emails, ",")
	nicknameList := strings.Split(nicknames, ",")
	if len(emailList) != 2 || len(nicknameList) != 2 {
		return errors.New("이메일과 닉네임을 쉼표로 둘씩 넣어 주세요")
	}
	scanner := bufio.NewScanner(stdin)
	var accounts [2]account.EmailAccountInput
	for i := range accounts {
		if !scanner.Scan() {
			return fmt.Errorf("표준 입력에서 비밀번호 %d개를 읽지 못했습니다", len(accounts))
		}
		accounts[i] = account.EmailAccountInput{
			Email:    account.NormalizeEmail(emailList[i]),
			Nickname: nicknameList[i],
			Password: strings.TrimRight(scanner.Text(), "\r"),
		}
	}
	ctx, cancel := context.WithTimeout(ctx, time.Minute)
	defer cancel()
	return a.createEmailCouple(ctx, accounts)
}
