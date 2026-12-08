package main

// 로그인 흐름은 payboard-server의 auth.go를 그대로 옮겼다.
// 애플은 앱이 받은 id_token을 검증하고, 카카오는 브라우저 로그인 뒤 PKCE로 code를 세션과 바꾼다.
// 키가 비어 있으면 그 로그인은 503으로 막아 두고, 화면에는 버튼만 있다.

import (
	"context"
	"crypto/rand"
	"crypto/rsa"
	"crypto/sha256"
	"encoding/base64"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"log"
	"math/big"
	"net"
	"net/http"
	"net/url"
	"slices"
	"strconv"
	"strings"
	"sync"
	"time"

	"github.com/golang-jwt/jwt/v5"
	"github.com/jackc/pgx/v5"
)

const (
	accessTokenTTL  = time.Hour
	refreshTokenTTL = 60 * 24 * time.Hour
	// 물러났거나 만료된 refresh token이 다시 들어왔을 때 거절한 이유를 로그에 적으려고 이만큼 더 남겨 둔다.
	retiredRefreshTokenTTL = 7 * 24 * time.Hour
	kakaoStateTTL          = 10 * time.Minute
	authCodeTTL            = 2 * time.Minute

	appleIssuer  = "https://appleid.apple.com"
	appleKeysURL = "https://appleid.apple.com/auth/keys"
)

// 서버가 발급하는 모든 JWT의 claims. typ으로 용도를 나눠 state를 access token으로 쓰는 식의 혼용을 막는다.
type serverClaims struct {
	Type          string `json:"typ"`
	RedirectTo    string `json:"redirect_to,omitempty"`
	CodeChallenge string `json:"cc,omitempty"`
	// ics 내려받기 주소가 일정 하나만 줄 때 그 일정 id
	ScheduleID string `json:"sid,omitempty"`
	// 카카오 웹 로그인 state가 시작한 브라우저의 쿠키 값(sha256, base64url)과 맞는지 볼 때 쓴다.
	StateBinding string `json:"sb,omitempty"`
	jwt.RegisteredClaims
}

type sessionResponse struct {
	AccessToken  string `json:"accessToken"`
	TokenType    string `json:"tokenType"`
	ExpiresIn    int    `json:"expiresIn"`
	RefreshToken string `json:"refreshToken"`
	User         user   `json:"user"`
}

func (a *app) signServerToken(typ, subject string, ttl time.Duration, extra serverClaims) (string, error) {
	now := a.now()
	extra.Type = typ
	extra.RegisteredClaims = jwt.RegisteredClaims{
		ID:        extra.ID,
		Subject:   subject,
		IssuedAt:  jwt.NewNumericDate(now),
		ExpiresAt: jwt.NewNumericDate(now.Add(ttl)),
	}
	return jwt.NewWithClaims(jwt.SigningMethodHS256, extra).SignedString(a.cfg.JWTSecret)
}

func (a *app) parseServerToken(raw, typ string) (*serverClaims, error) {
	var claims serverClaims
	_, err := jwt.ParseWithClaims(raw, &claims, func(*jwt.Token) (any, error) { return a.cfg.JWTSecret, nil },
		jwt.WithValidMethods([]string{jwt.SigningMethodHS256.Alg()}), jwt.WithExpirationRequired())
	if err != nil {
		return nil, err
	}
	if claims.Type != typ {
		return nil, errors.New("unexpected token type")
	}
	return &claims, nil
}

// prevHash는 이 세션을 내주려고 받은 refresh token의 해시다. 로그인으로 새로 시작하는 세션이면 nil이다.
func (a *app) issueSession(ctx context.Context, u user, prevHash []byte) (sessionResponse, error) {
	access, err := a.signServerToken("access", u.ID, accessTokenTTL, serverClaims{})
	if err != nil {
		return sessionResponse{}, err
	}
	raw := make([]byte, 32)
	if _, err := rand.Read(raw); err != nil {
		return sessionResponse{}, err
	}
	refresh := base64.RawURLEncoding.EncodeToString(raw)
	if _, err := a.db.Exec(ctx, `insert into refresh_tokens (token_hash, user_id, expires_at, prev_hash) values ($1, $2, $3, $4)`,
		hashToken(refresh), u.ID, a.now().Add(refreshTokenTTL), prevHash); err != nil {
		return sessionResponse{}, err
	}
	return sessionResponse{
		AccessToken:  access,
		TokenType:    "bearer",
		ExpiresIn:    int(accessTokenTTL.Seconds()),
		RefreshToken: refresh,
		User:         u,
	}, nil
}

func hashToken(token string) []byte {
	sum := sha256.Sum256([]byte(token))
	return sum[:]
}

func bearerToken(header string) (string, error) {
	scheme, token, ok := strings.Cut(header, " ")
	if !ok || !strings.EqualFold(scheme, "Bearer") || strings.TrimSpace(token) == "" {
		return "", errors.New("Authorization 헤더는 Bearer <token> 꼴이어야 합니다")
	}
	return strings.TrimSpace(token), nil
}

type ctxKey struct{}

func currentUser(r *http.Request) user { return r.Context().Value(ctxKey{}).(user) }

// requireAuth는 로그인한 사용자를 들인다. 탈퇴를 신청한 계정은 되돌리기 전까지 막는다.
func (a *app) requireAuth(next http.HandlerFunc) http.HandlerFunc {
	return a.authenticate(next, false)
}

// requireAuthLeaving은 탈퇴를 신청한 계정도 들인다. 내 정보 보기, 탈퇴 되돌리기, 기기 토큰 해제에만 쓴다.
func (a *app) requireAuthLeaving(next http.HandlerFunc) http.HandlerFunc {
	return a.authenticate(next, true)
}

func (a *app) authenticate(next http.HandlerFunc, allowLeaving bool) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		token, err := bearerToken(r.Header.Get("Authorization"))
		if err != nil {
			writeError(w, http.StatusUnauthorized, err.Error())
			return
		}
		claims, err := a.parseServerToken(token, "access")
		if err != nil {
			writeError(w, http.StatusUnauthorized, "로그인이 만료되었습니다")
			return
		}
		u, err := a.getUser(r.Context(), claims.Subject)
		if err != nil {
			writeError(w, http.StatusUnauthorized, "사용자를 찾지 못했습니다")
			return
		}
		if u.LeavingOn != nil && !allowLeaving {
			writeError(w, http.StatusForbidden, "탈퇴를 신청한 계정이에요. 되돌린 뒤에 쓸 수 있어요")
			return
		}
		a.markActive(r.Context(), u.ID)
		next(w, r.WithContext(context.WithValue(r.Context(), ctxKey{}, u)))
	}
}

// requireCouple은 상대와 연결된 사용자만 들인다. 연결 화면은 아직 없어서 더미 사용자만 지나간다.
func (a *app) requireCouple(next http.HandlerFunc) http.HandlerFunc {
	return a.requireAuth(func(w http.ResponseWriter, r *http.Request) {
		if currentUser(r).CoupleID == nil {
			writeError(w, http.StatusForbidden, "아직 상대와 연결되지 않았습니다")
			return
		}
		next(w, r)
	})
}

// GET /api/auth/providers. 화면이 어떤 로그인 버튼을 눌러 볼 수 있는지 안다.
func (a *app) handleProviders(w http.ResponseWriter, _ *http.Request) {
	writeJSON(w, http.StatusOK, map[string]bool{
		"apple": len(a.cfg.AppleClientIDs) > 0,
		"kakao": a.cfg.KakaoRESTAPIKey != "" && a.cfg.KakaoRedirectURI != "",
		// 앱의 네이티브 카카오 로그인은 앱 ID만 있으면 된다.
		"kakaoNative": a.cfg.KakaoAppID != "",
		"dev":         a.cfg.DevLogin,
		"email":       true,
	})
}

// devSoloKeys는 상대가 없는 새 사람이다. 닉네임 설정과 초대 흐름을 카카오 로그인 없이 시험하는 데 쓴다.
var devSoloKeys = map[string]bool{"solo1": true, "solo2": true}

// POST /api/auth/dev — 테스트용 남자, 여자 더미 사용자나 상대 없는 새 사람으로 들어간다. DEV_LOGIN이 꺼져 있으면 없는 경로처럼 군다.
func (a *app) handleDevSignIn(w http.ResponseWriter, r *http.Request) {
	if !a.cfg.DevLogin {
		http.NotFound(w, r)
		return
	}
	var body struct {
		Key string `json:"key"`
	}
	if err := readJSON(r, &body, 1<<10); err != nil || (body.Key != "male" && body.Key != "female" && !devSoloKeys[body.Key]) {
		writeError(w, http.StatusBadRequest, "key는 male, female, solo1, solo2 가운데 하나여야 합니다")
		return
	}
	if devSoloKeys[body.Key] {
		// 처음 들어오면 닉네임 없이 만든다. 진짜 첫 로그인과 같은 상태다.
		if _, err := a.db.Exec(r.Context(), `insert into users (dev_key) values ($1) on conflict (dev_key) do nothing`, body.Key); err != nil {
			a.internalError(w, r, err)
			return
		}
	}
	var id string
	if err := a.db.QueryRow(r.Context(), `update users set last_sign_in_at = now() where dev_key = $1 returning id::text`, body.Key).
		Scan(&id); err != nil {
		writeError(w, http.StatusNotFound, "더미 사용자가 없습니다. 서버를 -reset-seed로 다시 켜 주세요")
		return
	}
	u, err := a.getUser(r.Context(), id)
	if err != nil {
		a.internalError(w, r, err)
		return
	}
	a.respondSession(w, r, u)
}

func (a *app) respondSession(w http.ResponseWriter, r *http.Request, u user) {
	session, err := a.issueSession(r.Context(), u, nil)
	if err != nil {
		a.internalError(w, r, err)
		return
	}
	writeJSON(w, http.StatusOK, session)
}

func (a *app) handleAppleSignIn(w http.ResponseWriter, r *http.Request) {
	if len(a.cfg.AppleClientIDs) == 0 {
		writeError(w, http.StatusServiceUnavailable, "애플 로그인은 아직 준비 중입니다")
		return
	}
	var body struct {
		IDToken string `json:"idToken"`
		Nonce   string `json:"nonce"`
		// 탈퇴할 때 애플 토큰을 철회하려고 받는다. 예전 앱은 보내지 않는다.
		Code string `json:"code"`
	}
	if err := readJSON(r, &body, 1<<20); err != nil || body.IDToken == "" || body.Nonce == "" {
		writeError(w, http.StatusBadRequest, "idToken과 nonce가 필요합니다")
		return
	}
	sub, email, clientID, err := a.verifyAppleIDToken(r.Context(), body.IDToken, body.Nonce)
	if err != nil {
		writeError(w, http.StatusUnauthorized, fmt.Sprintf("애플 로그인을 확인하지 못했습니다: %v", err))
		return
	}
	u, err := a.signIn(r.Context(), "apple", sub, email)
	if err != nil {
		a.internalError(w, r, err)
		return
	}
	a.saveAppleRefreshToken(r.Context(), sub, clientID, body.Code)
	a.respondSession(w, r, u)
}

// signIn은 처음 들어온 계정이면 사용자를 만들고, 아니면 마지막 로그인 시각만 바꾼다.
func (a *app) signIn(ctx context.Context, provider, providerUserID, email string) (user, error) {
	tx, err := a.db.Begin(ctx)
	if err != nil {
		return user{}, err
	}
	defer tx.Rollback(ctx)
	var id string
	err = tx.QueryRow(ctx, `
		update users u set last_sign_in_at = now(), email = coalesce(nullif($3, ''), u.email)
		from identities i
		where i.user_id = u.id and i.provider = $1 and i.provider_user_id = $2
		returning u.id::text`, provider, providerUserID, email).Scan(&id)
	if errors.Is(err, pgx.ErrNoRows) {
		err = tx.QueryRow(ctx, `insert into users (email, last_sign_in_at) values (nullif($1, ''), now()) returning id::text`, email).Scan(&id)
		if err == nil {
			_, err = tx.Exec(ctx, `insert into identities (provider, provider_user_id, user_id) values ($1, $2, $3)`,
				provider, providerUserID, id)
		}
	}
	if err != nil {
		return user{}, err
	}
	if err := tx.Commit(ctx); err != nil {
		return user{}, err
	}
	return a.getUser(ctx, id)
}

type appleKeySet struct {
	mu        sync.Mutex
	keys      map[string]*rsa.PublicKey
	fetchedAt time.Time
}

// 키 회전에 대비해 모르는 kid가 오면 다시 받되, 위조 토큰으로 애플을 두드리지 않게 1분에 한 번만 받는다.
func (a *app) appleKey(ctx context.Context, kid string) (*rsa.PublicKey, error) {
	a.appleKeys.mu.Lock()
	defer a.appleKeys.mu.Unlock()
	if key, ok := a.appleKeys.keys[kid]; ok {
		return key, nil
	}
	if time.Since(a.appleKeys.fetchedAt) < time.Minute {
		return nil, errors.New("unknown apple key id")
	}
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, appleKeysURL, nil)
	if err != nil {
		return nil, err
	}
	res, err := a.httpClient.Do(req)
	if err != nil {
		return nil, err
	}
	defer res.Body.Close()
	var set struct {
		Keys []struct {
			Kid string `json:"kid"`
			N   string `json:"n"`
			E   string `json:"e"`
		} `json:"keys"`
	}
	if err := json.NewDecoder(res.Body).Decode(&set); err != nil {
		return nil, err
	}
	keys := make(map[string]*rsa.PublicKey, len(set.Keys))
	for _, k := range set.Keys {
		n, errN := base64.RawURLEncoding.DecodeString(k.N)
		e, errE := base64.RawURLEncoding.DecodeString(k.E)
		if errN != nil || errE != nil {
			continue
		}
		keys[k.Kid] = &rsa.PublicKey{N: new(big.Int).SetBytes(n), E: int(new(big.Int).SetBytes(e).Int64())}
	}
	a.appleKeys.keys = keys
	a.appleKeys.fetchedAt = time.Now()
	if key, ok := keys[kid]; ok {
		return key, nil
	}
	return nil, errors.New("unknown apple key id")
}

// clientID는 토큰을 발급받은 쪽(앱 번들 ID 또는 웹 Services ID)이다. 애플 토큰을 바꾸거나 철회할 때 같은 값을 써야 한다.
func (a *app) verifyAppleIDToken(ctx context.Context, idToken, rawNonce string) (sub, email, clientID string, err error) {
	var claims struct {
		Nonce string `json:"nonce"`
		Email string `json:"email"`
		jwt.RegisteredClaims
	}
	_, err = jwt.ParseWithClaims(idToken, &claims, func(t *jwt.Token) (any, error) {
		kid, _ := t.Header["kid"].(string)
		return a.appleKey(ctx, kid)
	},
		jwt.WithValidMethods([]string{jwt.SigningMethodRS256.Alg()}),
		jwt.WithIssuer(appleIssuer),
		jwt.WithExpirationRequired())
	if err != nil {
		return "", "", "", err
	}
	i := slices.IndexFunc(claims.Audience, func(aud string) bool { return slices.Contains(a.cfg.AppleClientIDs, aud) })
	if i < 0 {
		return "", "", "", errors.New("audience not allowed")
	}
	// 앱은 원문 nonce의 sha256(hex)를 애플에 넘기므로 같은 방식으로 해시해서 비교한다.
	sum := sha256.Sum256([]byte(rawNonce))
	if claims.Nonce != hex.EncodeToString(sum[:]) {
		return "", "", "", errors.New("nonce mismatch")
	}
	if claims.Subject == "" {
		return "", "", "", errors.New("missing subject")
	}
	return claims.Subject, claims.Email, claims.Audience[i], nil
}

func (a *app) kakaoReady(w http.ResponseWriter) bool {
	if a.cfg.KakaoRESTAPIKey == "" || a.cfg.KakaoRedirectURI == "" {
		writeError(w, http.StatusServiceUnavailable, "카카오 로그인은 아직 준비 중입니다")
		return false
	}
	return true
}

const kakaoStateCookie = "tod_kakao_state"

func randomToken() (string, error) {
	raw := make([]byte, 32)
	if _, err := rand.Read(raw); err != nil {
		return "", err
	}
	return base64.RawURLEncoding.EncodeToString(raw), nil
}

func stateBinding(cookie string) string {
	sum := sha256.Sum256([]byte(cookie))
	return base64.RawURLEncoding.EncodeToString(sum[:])
}

// secureRequest는 브라우저가 https로 들어왔는지 본다. TLS는 앞단 nginx가 끝내서 헤더로 판단한다.
func (a *app) secureRequest(r *http.Request) bool {
	return r.TLS != nil || strings.HasPrefix(a.cfg.PublicOrigin, "https://") || r.Header.Get("X-Forwarded-Proto") == "https"
}

// sameCookieHost는 start를 연 주소와 카카오가 돌려보낼 콜백 주소의 호스트가 같은지 본다. 쿠키는 포트를 가리지 않는다.
// 다르면 start에서 심은 쿠키가 콜백에 오지 않아서 state를 브라우저에 묶을 수 없다.
func (a *app) sameCookieHost(r *http.Request) bool {
	callback, err := url.Parse(a.cfg.KakaoRedirectURI)
	if err != nil {
		return false
	}
	host := r.Host
	if forwarded := r.Header.Get("X-Forwarded-Host"); forwarded != "" {
		host = forwarded
	}
	if h, _, err := net.SplitHostPort(host); err == nil {
		host = h
	}
	return strings.EqualFold(host, callback.Hostname())
}

// 앱이 브라우저로 여는 진입점. redirect_to와 PKCE challenge를 서명한 state에 담아 콜백까지 들고 간다.
// state를 훔쳐 다른 브라우저에서 콜백을 열지 못하게, 이 브라우저에만 무작위 쿠키를 심고 state에는 그 해시를 넣는다.
func (a *app) handleKakaoStart(w http.ResponseWriter, r *http.Request) {
	if !a.kakaoReady(w) {
		return
	}
	redirectTo := r.URL.Query().Get("redirect_to")
	challenge := r.URL.Query().Get("code_challenge")
	if !slices.Contains(a.cfg.AppRedirectURLs, redirectTo) {
		writeError(w, http.StatusBadRequest, "허용하지 않은 redirect_to입니다")
		return
	}
	if len(challenge) < 43 {
		writeError(w, http.StatusBadRequest, "code_challenge(S256)가 필요합니다")
		return
	}
	claims := serverClaims{RedirectTo: redirectTo, CodeChallenge: challenge}
	if a.sameCookieHost(r) {
		nonce, err := randomToken()
		if err != nil {
			a.internalError(w, r, err)
			return
		}
		claims.StateBinding = stateBinding(nonce)
		http.SetCookie(w, &http.Cookie{
			Name:     kakaoStateCookie,
			Value:    nonce,
			Path:     "/api/auth/kakao",
			MaxAge:   int(kakaoStateTTL.Seconds()),
			HttpOnly: true,
			Secure:   a.secureRequest(r),
			SameSite: http.SameSiteLaxMode,
		})
	} else {
		log.Printf("kakao start: 요청 호스트 %q와 KAKAO_REDIRECT_URI의 호스트가 달라 state를 브라우저에 묶지 않습니다", r.Host)
	}
	state, err := a.signServerToken("kakao_state", "", kakaoStateTTL, claims)
	if err != nil {
		a.internalError(w, r, err)
		return
	}
	q := url.Values{
		"client_id":     {a.cfg.KakaoRESTAPIKey},
		"redirect_uri":  {a.cfg.KakaoRedirectURI},
		"response_type": {"code"},
		"state":         {state},
	}
	http.Redirect(w, r, a.kakaoAuthBase+"/oauth/authorize?"+q.Encode(), http.StatusFound)
}

func (a *app) handleKakaoCallback(w http.ResponseWriter, r *http.Request) {
	if !a.kakaoReady(w) {
		return
	}
	state, err := a.parseServerToken(r.URL.Query().Get("state"), "kakao_state")
	if err != nil {
		writeError(w, http.StatusBadRequest, "invalid state")
		return
	}
	back := func(params url.Values) {
		http.Redirect(w, r, appendQuery(state.RedirectTo, params), http.StatusFound)
	}
	if state.StateBinding != "" {
		cookie, err := r.Cookie(kakaoStateCookie)
		http.SetCookie(w, &http.Cookie{Name: kakaoStateCookie, Path: "/api/auth/kakao", MaxAge: -1, HttpOnly: true, Secure: a.secureRequest(r), SameSite: http.SameSiteLaxMode})
		if err != nil || stateBinding(cookie.Value) != state.StateBinding {
			back(url.Values{"error": {"state_mismatch"}})
			return
		}
	}
	if e := r.URL.Query().Get("error"); e != "" {
		back(url.Values{"error": {e}})
		return
	}
	kakaoID, email, err := a.fetchKakaoUser(r.Context(), r.URL.Query().Get("code"))
	if err != nil {
		back(url.Values{"error": {"kakao_failed"}})
		return
	}
	u, err := a.signIn(r.Context(), "kakao", kakaoID, email)
	if err != nil {
		back(url.Values{"error": {"server_error"}})
		return
	}
	jti, err := randomToken()
	if err != nil {
		back(url.Values{"error": {"server_error"}})
		return
	}
	code, err := a.signServerToken("auth_code", u.ID, authCodeTTL, serverClaims{CodeChallenge: state.CodeChallenge, RegisteredClaims: jwt.RegisteredClaims{ID: jti}})
	if err != nil {
		back(url.Values{"error": {"server_error"}})
		return
	}
	back(url.Values{"code": {code}})
}

// 딥링크로 받은 code는 다른 앱이 가로챌 수 있어서, 처음 요청한 앱만 아는 code_verifier가 있어야 세션을 준다.
func (a *app) handleKakaoExchange(w http.ResponseWriter, r *http.Request) {
	if !a.kakaoReady(w) {
		return
	}
	var body struct {
		Code         string `json:"code"`
		CodeVerifier string `json:"codeVerifier"`
	}
	if err := readJSON(r, &body, 1<<20); err != nil || body.Code == "" || body.CodeVerifier == "" {
		writeError(w, http.StatusBadRequest, "code와 codeVerifier가 필요합니다")
		return
	}
	subject, err := a.consumeAuthCode(body.Code, body.CodeVerifier)
	if err != nil {
		writeError(w, http.StatusUnauthorized, err.Error())
		return
	}
	u, err := a.getUser(r.Context(), subject)
	if err != nil {
		writeError(w, http.StatusUnauthorized, "사용자를 찾지 못했습니다")
		return
	}
	a.respondSession(w, r, u)
}

// usedCodes는 이미 세션으로 바꾼 auth_code의 jti다. 서버 한 대에서만 돌고 code는 authCodeTTL 뒤에 만료되니 메모리면 된다.
type usedCodes struct {
	mu sync.Mutex
	m  map[string]time.Time
}

// use는 처음 쓰는 jti면 기록하고 true를 돌려준다. 만료가 지난 기록은 함께 지운다.
func (c *usedCodes) use(jti string, expiresAt, now time.Time) bool {
	c.mu.Lock()
	defer c.mu.Unlock()
	if c.m == nil {
		c.m = map[string]time.Time{}
	}
	for id, exp := range c.m {
		if now.After(exp) {
			delete(c.m, id)
		}
	}
	if _, seen := c.m[jti]; seen {
		return false
	}
	c.m[jti] = expiresAt
	return true
}

// consumeAuthCode는 code와 PKCE verifier를 확인하고 code를 다시 쓰지 못하게 표시한 뒤 사용자 id를 돌려준다.
func (a *app) consumeAuthCode(code, verifier string) (string, error) {
	claims, err := a.parseServerToken(code, "auth_code")
	if err != nil || claims.ID == "" || claims.ExpiresAt == nil {
		return "", errors.New("invalid code")
	}
	sum := sha256.Sum256([]byte(verifier))
	if base64.RawURLEncoding.EncodeToString(sum[:]) != claims.CodeChallenge {
		return "", errors.New("code_verifier mismatch")
	}
	if !a.usedAuthCodes.use(claims.ID, claims.ExpiresAt.Time, a.now()) {
		return "", errors.New("이미 쓴 code입니다")
	}
	return claims.Subject, nil
}

func (a *app) fetchKakaoUser(ctx context.Context, code string) (id, email string, err error) {
	form := url.Values{
		"grant_type":   {"authorization_code"},
		"client_id":    {a.cfg.KakaoRESTAPIKey},
		"redirect_uri": {a.cfg.KakaoRedirectURI},
		"code":         {code},
	}
	if a.cfg.KakaoClientSecret != "" {
		form.Set("client_secret", a.cfg.KakaoClientSecret)
	}
	req, err := http.NewRequestWithContext(ctx, http.MethodPost, a.kakaoAuthBase+"/oauth/token", strings.NewReader(form.Encode()))
	if err != nil {
		return "", "", err
	}
	req.Header.Set("Content-Type", "application/x-www-form-urlencoded")
	var token struct {
		AccessToken string `json:"access_token"`
	}
	if err := a.doJSON(req, &token); err != nil {
		return "", "", fmt.Errorf("token: %w", err)
	}
	return a.kakaoMe(ctx, token.AccessToken)
}

// kakaoMe는 카카오 액세스 토큰으로 회원번호와 이메일을 읽는다. 웹(REST)과 앱(네이티브 SDK)이 같이 쓴다.
func (a *app) kakaoMe(ctx context.Context, accessToken string) (id, email string, err error) {
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, a.kakaoAPIBase+"/v2/user/me", nil)
	if err != nil {
		return "", "", err
	}
	req.Header.Set("Authorization", "Bearer "+accessToken)
	var me struct {
		ID           int64 `json:"id"`
		KakaoAccount struct {
			Email string `json:"email"`
		} `json:"kakao_account"`
	}
	if err := a.doJSON(req, &me); err != nil {
		return "", "", fmt.Errorf("user: %w", err)
	}
	if me.ID == 0 {
		return "", "", errors.New("missing kakao user id")
	}
	return strconv.FormatInt(me.ID, 10), me.KakaoAccount.Email, nil
}

func (a *app) doJSON(req *http.Request, out any) error {
	res, err := a.httpClient.Do(req)
	if err != nil {
		return err
	}
	defer res.Body.Close()
	if res.StatusCode < 200 || res.StatusCode >= 300 {
		body, _ := io.ReadAll(io.LimitReader(res.Body, 4096))
		return fmt.Errorf("status=%d body=%s", res.StatusCode, strings.TrimSpace(string(body)))
	}
	return json.NewDecoder(res.Body).Decode(out)
}

// refresh token은 쓸 때마다 새것으로 바꿔 준다. 바꿔 준 토큰이 클라이언트에 닿았는지는 그 토큰이 돌아와야 알 수 있어서,
// 받은 토큰은 그때까지 살려 둔다. 응답이 가는 길에 사라져도 클라이언트는 들고 있던 토큰으로 다시 바꿀 수 있다.
func (a *app) handleRefresh(w http.ResponseWriter, r *http.Request) {
	var body struct {
		RefreshToken string `json:"refreshToken"`
	}
	if err := readJSON(r, &body, 1<<20); err != nil || body.RefreshToken == "" {
		writeError(w, http.StatusBadRequest, "refreshToken이 필요합니다")
		return
	}
	ctx := r.Context()
	hash := hashToken(body.RefreshToken)
	var (
		userID    string
		prevHash  []byte
		expiresAt time.Time
		rotatedAt *time.Time
	)
	err := a.db.QueryRow(ctx, `select user_id::text, prev_hash, expires_at, rotated_at from refresh_tokens where token_hash = $1`, hash).
		Scan(&userID, &prevHash, &expiresAt, &rotatedAt)
	now := a.now()
	switch {
	case errors.Is(err, pgx.ErrNoRows):
		rejectRefresh(w, "없는 토큰")
		return
	case err != nil:
		a.internalError(w, r, err)
		return
	case rotatedAt != nil:
		rejectRefresh(w, fmt.Sprintf("user=%s 다음 토큰이 쓰여서 %s 전에 물러난 토큰", userID, now.Sub(*rotatedAt).Round(time.Second)))
		return
	case !expiresAt.After(now):
		rejectRefresh(w, fmt.Sprintf("user=%s %s 전에 만료된 토큰", userID, now.Sub(expiresAt).Round(time.Second)))
		return
	}
	if prevHash != nil {
		// 이 토큰이 돌아왔으니 이 토큰을 내줄 때 받은 토큰과, 같은 토큰으로 내줬지만 클라이언트에 닿지 않은 토큰을 물린다.
		if _, err := a.db.Exec(ctx, `update refresh_tokens set rotated_at = now()
			where rotated_at is null and token_hash <> $1 and (token_hash = $2 or prev_hash = $2)`, hash, prevHash); err != nil {
			a.internalError(w, r, err)
			return
		}
	}
	u, err := a.getUser(ctx, userID)
	if errors.Is(err, pgx.ErrNoRows) {
		rejectRefresh(w, fmt.Sprintf("user=%s 없는 사용자", userID))
		return
	}
	if err != nil {
		a.internalError(w, r, err)
		return
	}
	session, err := a.issueSession(ctx, u, hash)
	if err != nil {
		a.internalError(w, r, err)
		return
	}
	writeJSON(w, http.StatusOK, session)
}

// 화면은 401을 받으면 세션을 지우므로, 토큰을 정말 받을 수 없을 때만 부른다. DB 오류는 500으로 답해서 세션을 남긴다.
func rejectRefresh(w http.ResponseWriter, reason string) {
	log.Printf("refresh 거절: %s", reason)
	writeError(w, http.StatusUnauthorized, "다시 로그인해 주세요")
}

// pruneRefreshTokens는 물러났거나 만료된 지 retiredRefreshTokenTTL이 지난 토큰을 지운다.
func (a *app) pruneRefreshTokens(ctx context.Context) error {
	_, err := a.db.Exec(ctx, `delete from refresh_tokens
		where rotated_at < now() - make_interval(secs => $1) or expires_at < now() - make_interval(secs => $1)`, retiredRefreshTokenTTL.Seconds())
	return err
}

func (a *app) handleSignOut(w http.ResponseWriter, r *http.Request) {
	var body struct {
		RefreshToken string `json:"refreshToken"`
	}
	if err := readJSON(r, &body, 1<<20); err != nil || body.RefreshToken == "" {
		writeError(w, http.StatusBadRequest, "refreshToken이 필요합니다")
		return
	}
	// 아직 물러나지 않은 앞뒤 토큰도 같은 세션이라 함께 지운다. 남겨 두면 로그아웃한 뒤에도 그 토큰으로 들어올 수 있다.
	if _, err := a.db.Exec(r.Context(), `with me as (select token_hash, prev_hash from refresh_tokens where token_hash = $1)
		delete from refresh_tokens t using me
		where t.token_hash = me.token_hash or t.prev_hash = me.token_hash or t.token_hash = me.prev_hash or t.prev_hash = me.prev_hash`,
		hashToken(body.RefreshToken)); err != nil {
		a.internalError(w, r, err)
		return
	}
	w.WriteHeader(http.StatusNoContent)
}

func appendQuery(rawURL string, params url.Values) string {
	sep := "?"
	if strings.Contains(rawURL, "?") {
		sep = "&"
	}
	return rawURL + sep + params.Encode()
}

// POST /api/auth/kakao/native — 앱이 카카오 SDK로 로그인해서 받은 액세스 토큰을 세션과 바꾼다.
// 토큰만 믿으면 다른 앱에서 받은 카카오 토큰으로도 들어올 수 있어서, 토큰을 발급한 앱 ID가 우리 앱인지 먼저 확인한다.
func (a *app) handleKakaoNative(w http.ResponseWriter, r *http.Request) {
	if a.cfg.KakaoAppID == "" {
		writeError(w, http.StatusServiceUnavailable, "카카오 로그인은 아직 준비 중입니다")
		return
	}
	var body struct {
		AccessToken string `json:"accessToken"`
	}
	if err := readJSON(r, &body, 1<<14); err != nil || body.AccessToken == "" {
		writeError(w, http.StatusBadRequest, "accessToken이 필요합니다")
		return
	}
	if wait, ok := a.kakaoNativeLimiter.allow("all", time.Now()); !ok {
		tooManyRequests(w, wait, "로그인 요청이 몰렸어요. 잠시 뒤에 다시 해 주세요")
		return
	}
	ctx := r.Context()
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, a.kakaoAPIBase+"/v1/user/access_token_info", nil)
	if err != nil {
		a.internalError(w, r, err)
		return
	}
	req.Header.Set("Authorization", "Bearer "+body.AccessToken)
	var info struct {
		AppID int64 `json:"app_id"`
	}
	if err := a.doJSON(req, &info); err != nil {
		writeError(w, http.StatusUnauthorized, "카카오 로그인을 확인하지 못했습니다")
		return
	}
	if strconv.FormatInt(info.AppID, 10) != a.cfg.KakaoAppID {
		writeError(w, http.StatusUnauthorized, "다른 앱에서 받은 카카오 토큰입니다")
		return
	}
	kakaoID, email, err := a.kakaoMe(ctx, body.AccessToken)
	if err != nil {
		writeError(w, http.StatusUnauthorized, "카카오 사용자 정보를 읽지 못했습니다")
		return
	}
	u, err := a.signIn(ctx, "kakao", kakaoID, email)
	if err != nil {
		a.internalError(w, r, err)
		return
	}
	a.respondSession(w, r, u)
}
