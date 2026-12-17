package core

import (
	"context"
	"crypto/rand"
	"crypto/sha256"
	"encoding/base64"
	"errors"
	"net/http"
	"strings"
	"time"

	"github.com/golang-jwt/jwt/v5"

	"thread-of-destiny/server/internal/httpx"
)

// 서버가 발급하는 모든 JWT의 claims. typ으로 용도를 나눠 state를 access token으로 쓰는 식의 혼용을 막는다.
type ServerClaims struct {
	Type          string `json:"typ"`
	RedirectTo    string `json:"redirect_to,omitempty"`
	CodeChallenge string `json:"cc,omitempty"`
	// ics 내려받기 주소가 일정 하나만 줄 때 그 일정 id
	ScheduleID string `json:"sid,omitempty"`
	// 카카오 웹 로그인 state가 시작한 브라우저의 쿠키 값(sha256, base64url)과 맞는지 볼 때 쓴다.
	StateBinding string `json:"sb,omitempty"`
	jwt.RegisteredClaims
}

func (a *App) SignServerToken(typ, subject string, ttl time.Duration, extra ServerClaims) (string, error) {
	now := a.Now()
	extra.Type = typ
	extra.RegisteredClaims = jwt.RegisteredClaims{
		ID:        extra.ID,
		Subject:   subject,
		IssuedAt:  jwt.NewNumericDate(now),
		ExpiresAt: jwt.NewNumericDate(now.Add(ttl)),
	}
	return jwt.NewWithClaims(jwt.SigningMethodHS256, extra).SignedString(a.Cfg.JWTSecret)
}

func (a *App) ParseServerToken(raw, typ string) (*ServerClaims, error) {
	var claims ServerClaims
	_, err := jwt.ParseWithClaims(raw, &claims, func(*jwt.Token) (any, error) { return a.Cfg.JWTSecret, nil },
		jwt.WithValidMethods([]string{jwt.SigningMethodHS256.Alg()}), jwt.WithExpirationRequired())
	if err != nil {
		return nil, err
	}
	if claims.Type != typ {
		return nil, errors.New("unexpected token type")
	}
	return &claims, nil
}

func HashToken(token string) []byte {
	sum := sha256.Sum256([]byte(token))
	return sum[:]
}

func BearerToken(header string) (string, error) {
	scheme, token, ok := strings.Cut(header, " ")
	if !ok || !strings.EqualFold(scheme, "Bearer") || strings.TrimSpace(token) == "" {
		return "", errors.New("Authorization 헤더는 Bearer <token> 꼴이어야 합니다")
	}
	return strings.TrimSpace(token), nil
}

type CtxKey struct{}

func CurrentUser(r *http.Request) User { return r.Context().Value(CtxKey{}).(User) }

// RequireAuth는 로그인한 사용자를 들인다. 탈퇴를 신청한 계정은 되돌리기 전까지 막는다.
func (a *App) RequireAuth(next httpx.Handler) httpx.Handler {
	return a.authenticate(next, false)
}

// RequireAuthLeaving은 탈퇴를 신청한 계정도 들인다. 내 정보 보기, 탈퇴 되돌리기, 기기 토큰 해제에만 쓴다.
func (a *App) RequireAuthLeaving(next httpx.Handler) httpx.Handler {
	return a.authenticate(next, true)
}

func (a *App) authenticate(next httpx.Handler, allowLeaving bool) httpx.Handler {
	return func(w http.ResponseWriter, r *http.Request) error {
		token, err := BearerToken(r.Header.Get("Authorization"))
		if err != nil {
			return httpx.Error(http.StatusUnauthorized, err.Error())
		}
		claims, err := a.ParseServerToken(token, "access")
		if err != nil {
			return httpx.Error(http.StatusUnauthorized, "로그인이 만료되었습니다")
		}
		u, err := a.GetUser(r.Context(), claims.Subject)
		if err != nil {
			return httpx.Error(http.StatusUnauthorized, "사용자를 찾지 못했습니다")
		}
		if u.LeavingOn != nil && !allowLeaving {
			return httpx.Error(http.StatusForbidden, "탈퇴를 신청한 계정이에요. 되돌린 뒤에 쓸 수 있어요")
		}
		a.markActive(r.Context(), u.ID)
		return next(w, r.WithContext(context.WithValue(r.Context(), CtxKey{}, u)))
	}
}

var ErrNoPartner = httpx.Error(http.StatusForbidden, "아직 상대와 연결되지 않았습니다")

// RequireCouple은 상대와 연결된 사용자만 들인다. 연결 화면은 아직 없어서 더미 사용자만 지나간다.
func (a *App) RequireCouple(next httpx.Handler) httpx.Handler {
	return a.RequireAuth(func(w http.ResponseWriter, r *http.Request) error {
		if CurrentUser(r).CoupleID == nil {
			return ErrNoPartner
		}
		return next(w, r)
	})
}

// RandomToken은 n바이트짜리 무작위 값을 base64url로 적는다.
func RandomToken(n int) string {
	raw := make([]byte, n)
	_, _ = rand.Read(raw) // 실패하면 오류를 돌려주지 않고 프로그램이 죽는다
	return base64.RawURLEncoding.EncodeToString(raw)
}

// S256은 PKCE의 S256처럼 sha256을 base64url로 적는다. 카카오 웹 로그인 state를 쿠키에 묶을 때도 쓴다.
func S256(s string) string {
	sum := sha256.Sum256([]byte(s))
	return base64.RawURLEncoding.EncodeToString(sum[:])
}
