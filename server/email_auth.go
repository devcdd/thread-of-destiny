package main

import (
	"bufio"
	"context"
	"crypto/pbkdf2"
	"crypto/rand"
	"crypto/sha256"
	"crypto/subtle"
	"encoding/base64"
	"errors"
	"fmt"
	"io"
	"net/http"
	"strconv"
	"strings"
	"sync"
	"time"

	"github.com/jackc/pgx/v5"
)

// 이메일 로그인. 회원가입은 아직 없어서 계정은 서버 명령(-create-email-couple)으로만 만든다.

// OWASP가 PBKDF2-SHA256에 권하는 반복 수
const passwordIterations = 600_000

const (
	passwordMinLength = 8
	passwordMaxLength = 128
)

const emailSignInFailed = "이메일이나 비밀번호가 맞지 않습니다"

func normalizeEmail(email string) string { return strings.ToLower(strings.TrimSpace(email)) }

func validEmail(email string) bool {
	local, domain, ok := strings.Cut(email, "@")
	return ok && local != "" && strings.Contains(domain, ".") && !strings.ContainsAny(email, " \t\r\n") && len(email) <= 254
}

// hashPassword는 "pbkdf2-sha256$반복 수$소금$해시" 꼴로 저장할 값을 만든다. 반복 수를 함께 둬서 나중에 올려도 예전 해시를 읽는다.
func hashPassword(password string) (string, error) {
	salt := make([]byte, 16)
	if _, err := rand.Read(salt); err != nil {
		return "", err
	}
	key, err := pbkdf2.Key(sha256.New, password, salt, passwordIterations, 32)
	if err != nil {
		return "", err
	}
	enc := base64.RawStdEncoding
	return fmt.Sprintf("pbkdf2-sha256$%d$%s$%s", passwordIterations, enc.EncodeToString(salt), enc.EncodeToString(key)), nil
}

func verifyPassword(password, stored string) bool {
	parts := strings.Split(stored, "$")
	if len(parts) != 4 || parts[0] != "pbkdf2-sha256" {
		return false
	}
	iterations, err := strconv.Atoi(parts[1])
	if err != nil || iterations < 1 {
		return false
	}
	enc := base64.RawStdEncoding
	salt, err1 := enc.DecodeString(parts[2])
	want, err2 := enc.DecodeString(parts[3])
	if err1 != nil || err2 != nil {
		return false
	}
	got, err := pbkdf2.Key(sha256.New, password, salt, iterations, len(want))
	return err == nil && subtle.ConstantTimeCompare(got, want) == 1
}

// 없는 이메일도 같은 시간을 들여 비교해서, 응답 시간으로 가입된 이메일을 알아내지 못하게 한다.
var dummyPasswordHash = sync.OnceValue(func() string {
	hash, _ := hashPassword("not-a-real-password")
	return hash
})

// POST /api/auth/email — 이메일과 비밀번호로 들어간다.
func (a *app) handleEmailSignIn(w http.ResponseWriter, r *http.Request) {
	var body struct {
		Email    string `json:"email"`
		Password string `json:"password"`
	}
	if err := readJSON(r, &body, 1<<10); err != nil || body.Email == "" || body.Password == "" || len(body.Password) > passwordMaxLength {
		writeError(w, http.StatusBadRequest, "이메일과 비밀번호를 넣어 주세요")
		return
	}
	email := normalizeEmail(body.Email)
	// 한 계정의 비밀번호를 계속 넣어 보는 것을 막는다. IP마다 막는 일은 nginx가 한다.
	if wait, ok := a.emailSignInLimiter.allow(email, a.now()); !ok {
		tooManyRequests(w, wait, "로그인을 너무 많이 시도했습니다. 잠시 뒤 다시 해 주세요")
		return
	}
	var (
		userID string
		stored string
	)
	err := a.db.QueryRow(r.Context(), `select user_id::text, password_hash from email_accounts where email = $1`, email).Scan(&userID, &stored)
	if errors.Is(err, pgx.ErrNoRows) {
		verifyPassword(body.Password, dummyPasswordHash())
		writeError(w, http.StatusUnauthorized, emailSignInFailed)
		return
	}
	if err != nil {
		a.internalError(w, r, err)
		return
	}
	if !verifyPassword(body.Password, stored) {
		writeError(w, http.StatusUnauthorized, emailSignInFailed)
		return
	}
	if _, err := a.db.Exec(r.Context(), `update users set last_sign_in_at = now() where id = $1`, userID); err != nil {
		a.internalError(w, r, err)
		return
	}
	u, err := a.getUser(r.Context(), userID)
	if err != nil {
		a.internalError(w, r, err)
		return
	}
	a.respondSession(w, r, u)
}

type emailAccountInput struct {
	email    string
	nickname string
	password string
}

// createEmailCouple은 이메일로 들어오는 두 계정을 커플로 잇고 더미 기록을 채운다. 앱 심사와 시연에 쓴다.
// 두 계정이 이미 있으면 비밀번호만 새로 바꾼다. 한쪽만 남았으면(탈퇴로 지워진 경우) 손대지 않고 알린다.
func (a *app) createEmailCouple(ctx context.Context, accounts [2]emailAccountInput) error {
	hashes := [2]string{}
	for i, acc := range accounts {
		if !validEmail(acc.email) {
			return fmt.Errorf("이메일 형식이 아닙니다: %q", acc.email)
		}
		if n := len([]rune(acc.password)); n < passwordMinLength || len(acc.password) > passwordMaxLength {
			return fmt.Errorf("%s의 비밀번호는 %d자 이상이어야 합니다", acc.email, passwordMinLength)
		}
		if strings.TrimSpace(acc.nickname) == "" {
			return fmt.Errorf("%s의 닉네임이 비어 있습니다", acc.email)
		}
		hash, err := hashPassword(acc.password)
		if err != nil {
			return err
		}
		hashes[i] = hash
	}
	if accounts[0].email == accounts[1].email {
		return errors.New("두 계정의 이메일이 같습니다")
	}

	tx, err := a.db.Begin(ctx)
	if err != nil {
		return err
	}
	defer tx.Rollback(ctx)
	var existing int
	if err := tx.QueryRow(ctx, `select count(*)::int from email_accounts where email = any($1)`,
		[]string{accounts[0].email, accounts[1].email}).Scan(&existing); err != nil {
		return err
	}
	switch existing {
	case 2:
		for i, acc := range accounts {
			if _, err := tx.Exec(ctx, `update email_accounts set password_hash = $2 where email = $1`, acc.email, hashes[i]); err != nil {
				return err
			}
		}
		return tx.Commit(ctx)
	case 1:
		return errors.New("두 계정 중 하나만 남아 있습니다. 남은 계정을 지운 뒤 다시 만들어 주세요")
	}

	var coupleID string
	// 개발용 더미 커플처럼 사귄 지 석 달째로 둔다.
	if err := tx.QueryRow(ctx, `insert into couples (started_on) values ($1) returning id::text`, dayOf(a.now()).AddDate(0, -2, 0)).Scan(&coupleID); err != nil {
		return err
	}
	// 더미 기록은 male, female 두 자리로 짜여 있어서 첫 계정을 male 자리에 둔다.
	ids := map[string]string{}
	for i, acc := range accounts {
		var id string
		if err := tx.QueryRow(ctx, `insert into users (couple_id, nickname, email) values ($1, $2, $3) returning id::text`,
			coupleID, strings.TrimSpace(acc.nickname), acc.email).Scan(&id); err != nil {
			return err
		}
		if _, err := tx.Exec(ctx, `insert into email_accounts (email, user_id, password_hash) values ($1, $2, $3)`, acc.email, id, hashes[i]); err != nil {
			return err
		}
		ids[[]string{"male", "female"}[i]] = id
	}
	if err := a.seedRecords(ctx, tx, coupleID, ids); err != nil {
		return err
	}
	return tx.Commit(ctx)
}

// runCreateEmailCouple은 -create-email-couple 명령이다. 비밀번호를 명령줄에 쓰면 셸 기록에 남아서 표준 입력으로 받는다.
func runCreateEmailCouple(ctx context.Context, a *app, emails, nicknames string, stdin io.Reader) error {
	emailList := strings.Split(emails, ",")
	nicknameList := strings.Split(nicknames, ",")
	if len(emailList) != 2 || len(nicknameList) != 2 {
		return errors.New("이메일과 닉네임을 쉼표로 둘씩 넣어 주세요")
	}
	scanner := bufio.NewScanner(stdin)
	var accounts [2]emailAccountInput
	for i := range accounts {
		if !scanner.Scan() {
			return fmt.Errorf("표준 입력에서 비밀번호 %d개를 읽지 못했습니다", len(accounts))
		}
		accounts[i] = emailAccountInput{
			email:    normalizeEmail(emailList[i]),
			nickname: nicknameList[i],
			password: strings.TrimRight(scanner.Text(), "\r"),
		}
	}
	ctx, cancel := context.WithTimeout(ctx, time.Minute)
	defer cancel()
	return a.createEmailCouple(ctx, accounts)
}
