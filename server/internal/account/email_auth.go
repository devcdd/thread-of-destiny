package account

import (
	"crypto/pbkdf2"
	"crypto/rand"
	"crypto/sha256"
	"crypto/subtle"
	"encoding/base64"
	"errors"
	"fmt"
	"net/http"
	"strconv"
	"strings"
	"sync"

	"github.com/jackc/pgx/v5"

	"thread-of-destiny/server/internal/httpx"
)

// 이메일 로그인. 회원가입은 아직 없어서 계정은 서버 명령(-create-email-couple)으로만 만든다.

// OWASP가 PBKDF2-SHA256에 권하는 반복 수
const passwordIterations = 600_000

const (
	PasswordMinLength = 8
	PasswordMaxLength = 128
)

const emailSignInFailed = "이메일이나 비밀번호가 맞지 않아요"

func NormalizeEmail(email string) string { return strings.ToLower(strings.TrimSpace(email)) }

func ValidEmail(email string) bool {
	local, domain, ok := strings.Cut(email, "@")
	return ok && local != "" && strings.Contains(domain, ".") && !strings.ContainsAny(email, " \t\r\n") && len(email) <= 254
}

// HashPassword는 "pbkdf2-sha256$반복 수$소금$해시" 꼴로 저장할 값을 만든다. 반복 수를 함께 둬서 나중에 올려도 예전 해시를 읽는다.
func HashPassword(password string) (string, error) { return hashPassword(password, passwordIterations) }

func hashPassword(password string, iterations int) (string, error) {
	salt := make([]byte, 16)
	if _, err := rand.Read(salt); err != nil {
		return "", err
	}
	key, err := pbkdf2.Key(sha256.New, password, salt, iterations, 32)
	if err != nil {
		return "", err
	}
	enc := base64.RawStdEncoding
	return fmt.Sprintf("pbkdf2-sha256$%d$%s$%s", iterations, enc.EncodeToString(salt), enc.EncodeToString(key)), nil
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
	hash, _ := HashPassword("not-a-real-password")
	return hash
})

// POST /api/auth/email — 이메일과 비밀번호로 들어간다.
func (a *Service) HandleEmailSignIn(w http.ResponseWriter, r *http.Request) error {
	var body struct {
		Email    string `json:"email"`
		Password string `json:"password"`
	}
	if err := httpx.ReadJSON(r, &body, 1<<10); err != nil || body.Email == "" || body.Password == "" || len(body.Password) > PasswordMaxLength {
		return httpx.Error(http.StatusBadRequest, "이메일과 비밀번호를 넣어 주세요")
	}
	email := NormalizeEmail(body.Email)
	// 한 계정의 비밀번호를 계속 넣어 보는 것을 막는다. IP마다 막는 일은 nginx가 한다.
	if wait, ok := a.EmailSignInLimiter.Allow(email, a.Now()); !ok {
		return httpx.TooManyRequests(wait, "로그인을 너무 많이 시도했어요. 잠시 뒤 다시 해 주세요")
	}
	var (
		userID string
		stored string
	)
	err := a.DB.QueryRow(r.Context(), `select user_id::text, password_hash from email_accounts where email = $1`, email).Scan(&userID, &stored)
	if errors.Is(err, pgx.ErrNoRows) {
		verifyPassword(body.Password, dummyPasswordHash())
		return httpx.Error(http.StatusUnauthorized, emailSignInFailed)
	}
	if err != nil {
		return err
	}
	if !verifyPassword(body.Password, stored) {
		return httpx.Error(http.StatusUnauthorized, emailSignInFailed)
	}
	if _, err := a.DB.Exec(r.Context(), `update users set last_sign_in_at = now() where id = $1`, userID); err != nil {
		return err
	}
	u, err := a.GetUser(r.Context(), userID)
	if err != nil {
		return err
	}
	return a.respondSession(w, r, u)
}

type EmailAccountInput struct {
	Email    string
	Nickname string
	Password string
}
