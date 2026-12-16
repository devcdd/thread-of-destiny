package main

import (
	"bytes"
	"context"
	"crypto/ecdsa"
	"crypto/x509"
	"encoding/json"
	"encoding/pem"
	"errors"
	"fmt"
	"io"
	"log"
	"net/http"
	"slices"
	"strings"
	"sync"
	"time"
	"unicode/utf8"

	"github.com/golang-jwt/jwt/v5"
	"github.com/jackc/pgx/v5"
)

const (
	apnsProduction = "https://api.push.apple.com"
	apnsSandbox    = "https://api.sandbox.push.apple.com"
	// 애플은 20분보다 자주 새 토큰을 만들면 막고, 60분이 지난 토큰은 받지 않는다.
	apnsTokenTTL = 50 * time.Minute
	// 화면이 연타를 모아 한 번에 보낸다. 이보다 많이 오면 잘못 보낸 것으로 본다.
	pokesPerRequestMax = 200
	// 같은 사람이 이보다 자주 찌르면 429로 막는다. 화면은 연타를 0.7초 모았다가 보낸다.
	pokeMinInterval = 3 * time.Second
	pushBodyMaxRun  = 120
)

// apnsClient는 .p8 키로 서명한 토큰을 붙여 APNs에 알림을 보낸다.
type apnsClient struct {
	keyID  string
	teamID string
	topic  string
	key    *ecdsa.PrivateKey
	http   *http.Client
	// 테스트가 가짜 APNs 주소로 바꿔 끼운다.
	hosts map[string]string
	now   func() time.Time

	mu       sync.Mutex
	token    string
	issuedAt time.Time
}

// newAPNSClient는 값이 하나라도 비어 있으면 nil을 돌려준다. 그때는 알림을 보내지 않는다.
func newAPNSClient(keyID, teamID, topic, rawKey string) (*apnsClient, error) {
	if keyID == "" || teamID == "" || topic == "" || rawKey == "" {
		return nil, nil
	}
	key, err := parseP8Key("APNS_KEY", rawKey)
	if err != nil {
		return nil, err
	}
	return &apnsClient{
		keyID:  keyID,
		teamID: teamID,
		topic:  topic,
		key:    key,
		http:   &http.Client{Timeout: 10 * time.Second},
		hosts:  map[string]string{"production": apnsProduction, "sandbox": apnsSandbox},
		now:    time.Now,
	}, nil
}

func (c *apnsClient) authToken() (string, error) {
	c.mu.Lock()
	defer c.mu.Unlock()
	now := c.now()
	if c.token != "" && now.Sub(c.issuedAt) < apnsTokenTTL {
		return c.token, nil
	}
	t := jwt.NewWithClaims(jwt.SigningMethodES256, jwt.MapClaims{"iss": c.teamID, "iat": now.Unix()})
	t.Header["kid"] = c.keyID
	signed, err := t.SignedString(c.key)
	if err != nil {
		return "", err
	}
	c.token, c.issuedAt = signed, now
	return signed, nil
}

var errDeviceGone = errors.New("더 이상 쓸 수 없는 기기 토큰입니다")

// send는 기기 하나에 알림을 보낸다. 앱을 지웠거나 환경이 맞지 않는 토큰이면 errDeviceGone을 돌려준다.
func (c *apnsClient) send(ctx context.Context, deviceToken, environment string, payload []byte) error {
	host, ok := c.hosts[environment]
	if !ok {
		return errDeviceGone
	}
	auth, err := c.authToken()
	if err != nil {
		return err
	}
	req, err := http.NewRequestWithContext(ctx, http.MethodPost, host+"/3/device/"+deviceToken, bytes.NewReader(payload))
	if err != nil {
		return err
	}
	req.Header.Set("authorization", "bearer "+auth)
	req.Header.Set("apns-topic", c.topic)
	req.Header.Set("apns-push-type", "alert")
	req.Header.Set("apns-priority", "10")
	res, err := c.http.Do(req)
	if err != nil {
		return err
	}
	defer res.Body.Close()
	if res.StatusCode == http.StatusOK {
		return nil
	}
	var reason struct {
		Reason string `json:"reason"`
	}
	_ = json.NewDecoder(io.LimitReader(res.Body, 4<<10)).Decode(&reason)
	if res.StatusCode == http.StatusGone || reason.Reason == "BadDeviceToken" || reason.Reason == "DeviceTokenNotForTopic" {
		return errDeviceGone
	}
	return fmt.Errorf("APNs %d %s", res.StatusCode, reason.Reason)
}

// 받는 사람이 설정에서 종류별로 끌 수 있다. users.push_muted에 끈 종류를 둔다.
const (
	pushPoke     = "poke"
	pushQuestion = "question"
	pushDiary    = "diary"
	pushComment  = "comment"
	pushSchedule = "schedule"
	// 정하자의 대화. 예전에는 끄적끄적 댓글(comment)과 묶여 있었다.
	pushChat = "chat"
	// 일정 알림. 일정 주인에게 정한 때에 보낸다.
	pushReminder = "reminder"
	// 정하자에 상대가 처음 답했을 때
	pushAnswer = "answer"
	// 내 끄적끄적에 상대가 하트를 보냈을 때
	pushLike = "like"
	// 상대가 포인트로 산 선물을 보냈을 때
	pushGift = "gift"
	// 내가 돌보는 상대 캐릭터의 게이지가 petAlertBelow 밑으로 떨어졌을 때
	pushPet = "pet"
	// 두 사람이 지도에서 보낸 것이 실 위에서 만났을 때. 두 사람 모두에게 간다.
	pushMap = "map"
	// 상대가 버킷리스트를 새로 넣거나 다 했다고 체크했을 때
	pushBucket = "bucket"
	// 상대가 먹도감에 음식을 새로 담거나 먹은 날을 적었을 때
	pushFood = "food"
	pushFlag = "flag"
)

// 운영자가 실타래나 이용권을 줬을 때. 드물게 오는 알림이라 설정에서 끄는 종류(pushKinds)에는 넣지 않는다.
const pushGrant = "grant"

var pushKinds = []string{pushPoke, pushQuestion, pushDiary, pushComment, pushSchedule, pushChat, pushReminder, pushAnswer, pushLike, pushGift, pushPet, pushMap, pushFlag, pushBucket, pushFood}

type pushNote struct {
	Kind  string
	Title string
	Body  string
	// 알림을 누르면 앱이 여는 웹 주소(예: /decide/<id>)
	Path string
	// 같은 종류끼리 알림 센터에서 묶는다.
	Thread string
}

func (n pushNote) payload() []byte {
	data, _ := json.Marshal(map[string]any{
		"aps": map[string]any{
			"alert":     n.alert(),
			"sound":     "default",
			"thread-id": n.Thread,
		},
		"path": n.Path,
	})
	return data
}

// 제목이 없는 알림은 문장 하나만 보이게 title을 뺀다.
func (n pushNote) alert() map[string]string {
	if n.Title == "" {
		return map[string]string{"body": n.Body}
	}
	return map[string]string{"title": n.Title, "body": n.Body}
}

// clip은 알림 한 줄에 들어갈 만큼만 남긴다.
func clip(s string) string {
	s = strings.Join(strings.Fields(s), " ")
	if utf8.RuneCountInString(s) <= pushBodyMaxRun {
		return s
	}
	return string([]rune(s)[:pushBodyMaxRun-1]) + "…"
}

// notifyPartner는 보낸 사람의 상대가 등록한 모든 기기에 알리고 상대의 종 목록에 남긴다.
// 요청을 붙잡지 않게 뒤에서 보내고, 실패는 로그만 남긴다.
// senderQuiet는 $2(보내는 사람)가 살금살금 모드를 켰는지 보는 조건이다. 상대에게 가는 푸시를 고르는 쿼리가 함께 쓴다.
const senderQuiet = `exists (select 1 from users s where s.id = $2 and s.quiet_mode)`

func (a *app) notifyPartner(from user, note pushNote) {
	if from.CoupleID == nil {
		return
	}
	a.notifying.Go(func() {
		ctx, cancel := context.WithTimeout(context.Background(), 20*time.Second)
		defer cancel()
		a.recordInbox(ctx, from, note)
		if a.apns == nil {
			return
		}
		a.pushTo(ctx, note, `select d.token, d.environment from device_tokens d join users p on p.id = d.user_id
			where p.couple_id = $1 and p.id <> $2 and not ($3 = any(p.push_muted)) and not `+senderQuiet, *from.CoupleID, from.ID, note.Kind)
	})
}

// notifyUsers는 정한 사용자들의 모든 기기에 바로 보낸다. 일정 알림처럼 요청 밖에서 보낼 때 쓴다.
func (a *app) notifyUsers(ctx context.Context, userIDs []string, note pushNote) {
	if a.apns == nil || len(userIDs) == 0 {
		return
	}
	a.pushTo(ctx, note, `select d.token, d.environment from device_tokens d join users p on p.id = d.user_id
		where p.id::text = any($1) and not ($2 = any(p.push_muted))`, userIDs, note.Kind)
}

// pushTo는 query가 고른 기기들에 보낸다. 사라진 기기 토큰은 지운다.
func (a *app) pushTo(ctx context.Context, note pushNote, query string, args ...any) {
	rows, err := a.db.Query(ctx, query, args...)
	if err != nil {
		log.Printf("push: %v", err)
		return
	}
	type device struct{ token, environment string }
	var devices []device
	for rows.Next() {
		var d device
		if err := rows.Scan(&d.token, &d.environment); err == nil {
			devices = append(devices, d)
		}
	}
	rows.Close()
	payload := note.payload()
	for _, d := range devices {
		err := a.apns.send(ctx, d.token, d.environment, payload)
		a.pushStats.record(err)
		if errors.Is(err, errDeviceGone) {
			_, _ = a.db.Exec(ctx, `delete from device_tokens where token = $1`, d.token)
			continue
		}
		if err != nil {
			log.Printf("push: %v", err)
		}
	}
}

// PUT /api/me/device-token — 앱이 받은 APNs 기기 토큰을 지금 사용자에게 묶는다.
// 같은 기기로 다른 계정에 들어오면 토큰이 새 계정으로 옮겨 간다.
func (a *app) handlePutDeviceToken(w http.ResponseWriter, r *http.Request) {
	var body struct {
		Token       string `json:"token"`
		Environment string `json:"environment"`
	}
	if err := readJSON(r, &body, 4<<10); err != nil || !validDeviceToken(body.Token) {
		writeError(w, http.StatusBadRequest, "기기 토큰이 올바르지 않습니다")
		return
	}
	if body.Environment != "production" && body.Environment != "sandbox" {
		writeError(w, http.StatusBadRequest, "environment는 production이나 sandbox여야 합니다")
		return
	}
	_, err := a.db.Exec(r.Context(), `insert into device_tokens (token, user_id, environment) values ($1, $2, $3)
		on conflict (token) do update set user_id = excluded.user_id, environment = excluded.environment, updated_at = now()`,
		body.Token, currentUser(r).ID, body.Environment)
	if err != nil {
		a.internalError(w, r, err)
		return
	}
	w.WriteHeader(http.StatusNoContent)
}

// DELETE /api/me/device-token — 로그아웃하기 전에 부른다. 이 기기로는 더 알리지 않는다.
func (a *app) handleDeleteDeviceToken(w http.ResponseWriter, r *http.Request) {
	var body struct {
		Token string `json:"token"`
	}
	if err := readJSON(r, &body, 4<<10); err != nil || body.Token == "" {
		writeError(w, http.StatusBadRequest, "기기 토큰이 필요합니다")
		return
	}
	if _, err := a.db.Exec(r.Context(), `delete from device_tokens where token = $1 and user_id = $2`, body.Token, currentUser(r).ID); err != nil {
		a.internalError(w, r, err)
		return
	}
	w.WriteHeader(http.StatusNoContent)
}

func validDeviceToken(s string) bool {
	if len(s) < 32 || len(s) > 200 {
		return false
	}
	for _, c := range s {
		if !strings.ContainsRune("0123456789abcdefABCDEF", c) {
			return false
		}
	}
	return true
}

// POST /api/couple/poke — 질문과 상관없이 상대를 count번 콕 찌른다. delivered는 상대 기기에 푸시를 보냈는지다.
// 화면이 연타를 모아 한 번에 보내서 알림도 한 번만 간다. 보내지 못해도 상대가 웹 화면을 보고 있으면 GET으로 알아챈다.
func (a *app) handleCouplePoke(w http.ResponseWriter, r *http.Request) {
	var body struct {
		Count int `json:"count"`
	}
	if err := readJSON(r, &body, 1<<10); err != nil || body.Count < 1 || body.Count > pokesPerRequestMax {
		writeError(w, http.StatusBadRequest, "찌른 횟수가 올바르지 않습니다")
		return
	}
	accepted, delivered, err := a.pokePartner(r.Context(), currentUser(r), body.Count)
	if err != nil {
		a.internalError(w, r, err)
		return
	}
	if !accepted {
		tooManyRequests(w, pokeMinInterval, "너무 자주 찔렀어요. 잠시 뒤에 다시 찔러 주세요")
		return
	}
	writeJSON(w, http.StatusOK, map[string]bool{"delivered": delivered})
}

// pokePartner는 count번 찌른 것을 남기고 상대에게 알린다. delivered는 상대 기기에 푸시를 보냈는지다.
// 마지막으로 찌른 지 pokeMinInterval이 지나지 않았으면 아무것도 바꾸지 않고 accepted가 false다. 요청마다 푸시가 나가지 않게 막는다.
func (a *app) pokePartner(ctx context.Context, u user, count int) (accepted, delivered bool, err error) {
	// 받아들인 찌르기만 통계의 누적 횟수에 더한다.
	tag, err := a.db.Exec(ctx, `with poked as (
			insert into pokes (from_user_id, count) values ($1, $2)
			on conflict (from_user_id) do update set created_at = now(), count = excluded.count
			where pokes.created_at <= now() - make_interval(secs => $3)
			returning count
		)
		insert into poke_totals (user_id, couple_id, total) select $1, $4, count from poked
		on conflict (user_id, couple_id) do update set total = poke_totals.total + excluded.total`,
		u.ID, count, pokeMinInterval.Seconds(), *u.CoupleID)
	if err != nil || tag.RowsAffected() == 0 {
		return false, false, err
	}
	var devices int
	if err := a.db.QueryRow(ctx, `select count(*) from device_tokens d join users p on p.id = d.user_id
		where p.couple_id = $1 and p.id <> $2 and not ($3 = any(p.push_muted)) and not `+senderQuiet, *u.CoupleID, u.ID, pushPoke).Scan(&devices); err != nil {
		return true, false, err
	}
	a.notifyPartner(u, pushNote{Kind: pushPoke, Body: pokeMessage(u.Nickname, count), Path: "/", Thread: "poke"})
	return true, a.apns != nil && devices > 0, nil
}

// pokeMessage는 웹 PokeWatcher 토스트와 같은 문장을 만든다.
func pokeMessage(name string, count int) string {
	if count <= 1 {
		return name + "님이 콕 찔렀어요!"
	}
	return fmt.Sprintf("%s님이 %d번 찔렀어요!", name, count)
}

// GET /api/couple/poke — 상대가 마지막으로 나를 찌른 때와 그때 찌른 횟수. 웹은 이 값을 주기적으로 보고 토스트를 띄운다.
func (a *app) handleGetPoke(w http.ResponseWriter, r *http.Request) {
	u := currentUser(r)
	var res struct {
		ReceivedAt *time.Time `json:"receivedAt"`
		Count      int        `json:"count"`
	}
	err := a.db.QueryRow(r.Context(), `select p.created_at, p.count from pokes p join users f on f.id = p.from_user_id
		where f.couple_id = $1 and f.id <> $2`, *u.CoupleID, u.ID).Scan(&res.ReceivedAt, &res.Count)
	if err != nil && !errors.Is(err, pgx.ErrNoRows) {
		a.internalError(w, r, err)
		return
	}
	writeJSON(w, http.StatusOK, res)
}

// PUT /api/me/push-muted — 받지 않을 알림 종류를 통째로 바꾼다. 웹의 콕 찌르기 토스트도 이 값을 따른다.
func (a *app) handlePutPushMuted(w http.ResponseWriter, r *http.Request) {
	var body struct {
		Muted []string `json:"muted"`
	}
	if err := readJSON(r, &body, 1<<10); err != nil {
		writeError(w, http.StatusBadRequest, "요청을 읽지 못했습니다")
		return
	}
	muted, err := cleanPushKinds(body.Muted)
	if err != nil {
		writeError(w, http.StatusBadRequest, err.Error())
		return
	}
	if _, err := a.db.Exec(r.Context(), `update users set push_muted = $2 where id = $1`, currentUser(r).ID, muted); err != nil {
		a.internalError(w, r, err)
		return
	}
	writeJSON(w, http.StatusOK, map[string][]string{"muted": muted})
}

// cleanPushKinds는 모르는 종류를 막고 중복을 없앤다. 순서는 pushKinds를 따른다.
func cleanPushKinds(in []string) ([]string, error) {
	want := map[string]bool{}
	for _, kind := range in {
		if !slices.Contains(pushKinds, kind) {
			return nil, fmt.Errorf("모르는 알림 종류입니다: %s", kind)
		}
		want[kind] = true
	}
	out := []string{}
	for _, kind := range pushKinds {
		if want[kind] {
			out = append(out, kind)
		}
	}
	return out, nil
}

// parseP8Key는 Apple Developer에서 받은 .p8 키를 읽는다. .env 한 줄에 넣으려고 줄바꿈을 \n으로 적은 키도 받는다.
func parseP8Key(name, rawKey string) (*ecdsa.PrivateKey, error) {
	block, _ := pem.Decode([]byte(strings.ReplaceAll(rawKey, `\n`, "\n")))
	if block == nil {
		return nil, fmt.Errorf("%s를 PEM으로 읽지 못했습니다", name)
	}
	parsed, err := x509.ParsePKCS8PrivateKey(block.Bytes)
	if err != nil {
		return nil, fmt.Errorf("%s: %w", name, err)
	}
	key, ok := parsed.(*ecdsa.PrivateKey)
	if !ok {
		return nil, fmt.Errorf("%s가 EC 키가 아닙니다", name)
	}
	return key, nil
}

// PUT /api/me/quiet-mode — 살금살금 모드를 켜거나 끈다. 켜 두면 내가 무엇을 해도 상대에게 푸시가 가지 않는다.
func (a *app) handlePutQuietMode(w http.ResponseWriter, r *http.Request) {
	var body struct {
		On *bool `json:"on"`
	}
	if err := readJSON(r, &body, 1<<10); err != nil || body.On == nil {
		writeError(w, http.StatusBadRequest, "요청을 읽지 못했습니다")
		return
	}
	if _, err := a.db.Exec(r.Context(), `update users set quiet_mode = $2 where id = $1`, currentUser(r).ID, *body.On); err != nil {
		a.internalError(w, r, err)
		return
	}
	writeJSON(w, http.StatusOK, map[string]bool{"on": *body.On})
}
