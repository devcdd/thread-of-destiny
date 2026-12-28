package core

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
	"regexp"
	"slices"
	"strings"
	"sync"
	"time"
	"unicode/utf8"

	"github.com/golang-jwt/jwt/v5"
	"github.com/jackc/pgx/v5"

	"thread-of-destiny/server/internal/httpx"
)

const (
	apnsProduction = "https://api.push.apple.com"
	apnsSandbox    = "https://api.sandbox.push.apple.com"
	// 애플은 20분보다 자주 새 토큰을 만들면 막고, 60분이 지난 토큰은 받지 않는다.
	apnsTokenTTL = 50 * time.Minute
	// 화면이 연타를 모아 한 번에 보낸다. 이보다 많이 오면 잘못 보낸 것으로 본다.
	PokesPerRequestMax = 200
	// 같은 사람이 이보다 자주 찌르면 429로 막는다. 화면은 연타를 0.7초 모았다가 보낸다.
	PokeMinInterval = 3 * time.Second
	pushBodyMaxRun  = 120
	// 밤에는 조용히 받기를 켠 사람에게 푸시를 보내지 않는 시간은 한국 시간 0시부터 이 시각 전까지다. 연인 키우기에서 캐릭터가 자는 시간과 같다.
	nightQuietEndHour = 8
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

// NewAPNSClient는 값이 하나라도 비어 있으면 nil을 돌려준다. 그때는 알림을 보내지 않는다.
func NewAPNSClient(keyID, teamID, topic, rawKey string) (*apnsClient, error) {
	if keyID == "" || teamID == "" || topic == "" || rawKey == "" {
		return nil, nil
	}
	key, err := ParseP8Key("APNS_KEY", rawKey)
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

var ErrDeviceGone = errors.New("더 이상 쓸 수 없는 기기 토큰입니다")

// send는 기기 하나에 알림을 보낸다. 앱을 지웠거나 환경이 맞지 않는 토큰이면 ErrDeviceGone을 돌려준다.
func (c *apnsClient) send(ctx context.Context, deviceToken, environment string, note PushNote) error {
	host, ok := c.hosts[environment]
	if !ok {
		return ErrDeviceGone
	}
	auth, err := c.authToken()
	if err != nil {
		return err
	}
	req, err := http.NewRequestWithContext(ctx, http.MethodPost, host+"/3/device/"+deviceToken, bytes.NewReader(note.payload()))
	if err != nil {
		return err
	}
	req.Header.Set("authorization", "bearer "+auth)
	req.Header.Set("apns-topic", c.topic)
	req.Header.Set("apns-push-type", "alert")
	req.Header.Set("apns-priority", "10")
	if note.Replaces != "" {
		req.Header.Set("apns-collapse-id", note.Replaces)
	}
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
		return ErrDeviceGone
	}
	return fmt.Errorf("APNs %d %s", res.StatusCode, reason.Reason)
}

// 받는 사람이 설정에서 종류별로 끌 수 있다. users.push_muted에 끈 종류를 둔다.
const (
	PushPoke     = "poke"
	PushQuestion = "question"
	PushDiary    = "diary"
	PushComment  = "comment"
	PushSchedule = "schedule"
	// 소곤소곤 채팅. 예전에는 끄적끄적 댓글(comment)과 묶여 있었다.
	PushChat = "chat"
	// 일정 알림. 일정 주인에게 정한 때에 보낸다.
	PushReminder = "reminder"
	// 기념일과 생일 알림. 일주일 전, 전날, 당일 아침에 보낸다.
	PushAnniversary = "anniversary"
	// 정하자에서 상대가 답했거나, 답이나 결론을 바꿨거나, 이따 답한다고 했거나, 내가 답한 질문에 선택지를 더했을 때
	PushAnswer = "answer"
	// 내 끄적끄적에 상대가 하트를 보냈을 때
	PushLike = "like"
	// 상대가 포인트로 산 선물을 보냈을 때
	PushGift = "gift"
	// 연인 키우기 소식. 내가 돌보는 캐릭터의 게이지가 petAlertBelow 밑으로 떨어졌을 때, 상대가 나를 부르거나 내 캐릭터를 꾸며 줬을 때, 상태를 고르거나 답했을 때
	PushPet = "pet"
	// 찾아가기 소식. 출발하면 상대에게, 실 위에서 만나면 둘 다에게, 도착하면 보낸 사람에게 간다.
	PushMap = "map"
	// 상대가 버킷리스트를 새로 넣거나 다 했다고 체크하거나, 고치거나 체크를 풀거나 지웠을 때
	PushBucket = "bucket"
	// 상대가 먹도감에 음식을 새로 담거나 먹은 날을 적거나, 고치거나 체크를 풀거나 지웠을 때
	PushFood = "food"
	// 상대가 놀도감에 새로 남기거나 봤다고 체크하거나, 고치거나 체크를 풀거나 지웠을 때
	PushPlay = "play"
	// 상대가 지도에 깃발을 꽂거나, 이름이나 메모를 고치거나, 뽑았을 때
	PushFlag = "flag"
	// 상대가 네컷을 보관함에 넣었을 때와 같이 찍기를 청하거나 칸을 채웠을 때
	PushBooth = "booth"
)

// 운영자가 실타래나 이용권을 줬을 때. 드물게 오는 알림이라 설정에서 끄는 종류(pushKinds)에는 넣지 않는다.
const PushGrant = "grant"

// 초대를 받아 이어졌거나 상대가 탈퇴를 신청했을 때처럼 둘의 연결이 바뀌는 소식. 드물고 꼭 알아야 해서 grant처럼 끄는 종류에 넣지 않는다.
const PushCouple = "couple"

// 선물을 받은 사람이 "고마워요"를 눌렀을 때. 푸시 없이 종 목록에만 남겨서 설정에서 끄는 종류에는 넣지 않는다. 토스트는 웹이 gift를 껐는지로 가린다.
const PushThanks = "thanks"

var PushKinds = []string{PushPoke, PushQuestion, PushDiary, PushComment, PushSchedule, PushChat, PushReminder, PushAnniversary, PushAnswer, PushLike, PushGift, PushPet, PushMap, PushFlag, PushBucket, PushFood, PushPlay, PushBooth}

type PushNote struct {
	Kind  string
	Title string
	Body  string
	// 알림을 누르면 앱이 여는 웹 주소(예: /decide/<id>)
	Path string
	// 같은 종류끼리 알림 센터에서 묶는다.
	Thread string
	// 앱을 보고 있을 때 띄우는 방식(banner, sound, list, badge). 비면 앱이 정한 대로 알림 센터에만 남긴다.
	// 웹은 PresentBanner로 보내는 종류를 inboxToast.ts의 BANNER_KINDS에 맞춰 두고 토스트를 겹쳐 띄우지 않는다.
	Present []string
	// 종 목록에서 잇달아 온 같은 소식과 한 줄로 모으는 방법. nil이면 늘 새 줄로 남긴다.
	Merge *InboxMerge
	// 같은 값으로 먼저 보낸 알림이 알림 센터에 남아 있으면 새로 쌓지 않고 바꾼다. APNs가 64바이트까지 받는다. 비면 따로 쌓인다.
	Replaces string
	// 소리 없이, 화면도 켜지 않고 보낸다. 먼저 보낸 알림의 내용만 바꿀 때 쓴다. iOS에만 듣는다. Android는 앱이 만든 채널의 중요도가 소리를 정한다.
	Silent bool
}

// PresentBanner는 앱을 보고 있어도 배너와 소리로 알리는 방식이다. 일정 알림처럼 정한 시각을 놓치면 안 되는 알림에 쓴다.
var PresentBanner = []string{"banner", "sound", "list"}

func (n PushNote) payload() []byte {
	aps := map[string]any{"alert": n.alert(), "thread-id": n.Thread}
	if n.Silent {
		aps["interruption-level"] = "passive"
	} else {
		aps["sound"] = "default"
	}
	body := map[string]any{"aps": aps, "path": n.Path}
	if len(n.Present) > 0 {
		body["present"] = n.Present
	}
	data, _ := json.Marshal(body)
	return data
}

// 제목이 없는 알림은 문장 하나만 보이게 title을 뺀다.
func (n PushNote) alert() map[string]string {
	if n.Title == "" {
		return map[string]string{"body": n.Body}
	}
	return map[string]string{"title": n.Title, "body": n.Body}
}

// Clip은 알림 한 줄에 들어갈 만큼만 남긴다.
func Clip(s string) string {
	s = strings.Join(strings.Fields(s), " ")
	if utf8.RuneCountInString(s) <= pushBodyMaxRun {
		return s
	}
	return string([]rune(s)[:pushBodyMaxRun-1]) + "…"
}

// senderQuiet는 $2(보내는 사람)가 살금살금 모드를 켰는지 보는 조건이다. 상대에게 가는 푸시를 고르는 쿼리가 함께 쓴다.
const senderQuiet = `exists (select 1 from users s where s.id = $2 and s.quiet_mode)`

// partnerDevices는 지금 푸시를 보낼 상대의 기기다. $1은 커플, $2는 보내는 사람, $3은 알림 종류, $4는 PushEnvironments, $5는 heldAtNight, $6은 WorkingUsers다.
const partnerDevices = `from device_tokens d join users p on p.id = d.user_id
	where p.couple_id = $1 and p.id <> $2 and not ($3 = any(p.push_muted)) and d.environment = any($4) and not (p.night_quiet and $5) and not (p.id::text = any($6)) and not ` + senderQuiet

// IsQuiet는 u가 지금 살금살금 모드인지다. 모았다가 보내는 알림은 모으는 사이에 모드를 끌 수 있어서, 보낼 때가 아니라 일을 한 때에 본다.
// 읽지 못하면 몰래 한 일이 알려지지 않게 true를 돌려준다.
func (a *App) IsQuiet(ctx context.Context, u User) bool {
	var quiet bool
	if err := a.DB.QueryRow(ctx, `select quiet_mode from users where id = $1`, u.ID).Scan(&quiet); err != nil {
		log.Printf("quiet mode: %v", err)
		return true
	}
	return quiet
}

// heldAtNight는 밤에는 조용히 받기를 켠 사람에게 지금 kind를 푸시로 보내면 안 되는지다. 일정 알림은 정한 시각에 와야 해서 밤에도 보낸다.
func (a *App) heldAtNight(kind string) bool {
	return kind != PushReminder && a.Now().In(KST).Hour() < nightQuietEndHour
}

// ReachesPartner는 지금 kind를 보내면 상대 기기에 푸시가 가는지다.
func (a *App) ReachesPartner(ctx context.Context, q Queryer, from User, kind string) (bool, error) {
	var reaches bool
	err := q.QueryRow(ctx, `select exists (select 1 `+partnerDevices+`)`, *from.CoupleID, from.ID, kind, a.PushEnvironments(), a.heldAtNight(kind), a.Changes.WorkingUsers()).Scan(&reaches)
	return reaches, err
}

// NotifyPartner는 보낸 사람의 상대가 등록한 모든 기기에 알리고 상대의 종 목록에 남긴다.
// 요청을 붙잡지 않게 뒤에서 보내고, 실패는 로그만 남긴다.
func (a *App) NotifyPartner(from User, note PushNote) {
	if from.CoupleID == nil {
		return
	}
	a.Notifying.Go(func() {
		ctx, cancel := context.WithTimeout(context.Background(), 20*time.Second)
		defer cancel()
		a.recordInbox(ctx, from, note)
		a.pushTo(ctx, note, `select d.token, d.environment `+partnerDevices, *from.CoupleID, from.ID, note.Kind, a.PushEnvironments(), a.heldAtNight(note.Kind), a.Changes.WorkingUsers())
	})
}

// NotifyUsers는 정한 사용자들의 모든 기기에 바로 보낸다. 종 목록에는 남기지 않는다. 밤이거나 업무모드라 푸시를 받지 않는 사람에게만 종 목록에 남겨서 나중에 볼 수 있게 한다.
// 연결이 끊긴 사람에게는 밤에도 남기지 않는다. 새 상대와 이어진 뒤에 예전 상대의 소식이 보인다.
func (a *App) NotifyUsers(ctx context.Context, userIDs []string, note PushNote) {
	if night, working := a.heldAtNight(note.Kind), a.Changes.WorkingUsers(); night || len(working) > 0 {
		rows, _ := a.DB.Query(ctx, `select id::text from users where id::text = any($1) and couple_id is not null and (night_quiet and $3 or id::text = any($4)) and not ($2 = any(push_muted))`, userIDs, note.Kind, night, working)
		held, err := pgx.CollectRows(rows, pgx.RowTo[string])
		if err != nil {
			log.Printf("push: %v", err)
		}
		a.leaveInbox(ctx, held, note)
	}
	a.pushUsers(ctx, userIDs, note)
}

func (a *App) pushUsers(ctx context.Context, userIDs []string, note PushNote) {
	if len(userIDs) == 0 {
		return
	}
	a.pushTo(ctx, note, `select d.token, d.environment from device_tokens d join users p on p.id = d.user_id
		where p.id::text = any($1) and not ($2 = any(p.push_muted)) and d.environment = any($3) and not (p.night_quiet and $4) and not (p.id::text = any($5))`, userIDs, note.Kind, a.PushEnvironments(), a.heldAtNight(note.Kind), a.Changes.WorkingUsers())
}

// PushEnvironments는 키가 설정돼 있어서 알림을 보낼 수 있는 device_tokens.environment 값들이다. 하나도 없으면 비어 있다.
func (a *App) PushEnvironments() []string {
	environments := []string{}
	if a.APNS != nil {
		environments = append(environments, "production", "sandbox")
	}
	if a.FCM != nil {
		environments = append(environments, fcmEnvironment)
	}
	return environments
}

// pushTo는 query가 고른 기기들에 보낸다. 사라진 기기 토큰은 지운다. query는 PushEnvironments에 든 기기만 골라야 한다.
func (a *App) pushTo(ctx context.Context, note PushNote, query string, args ...any) {
	if len(a.PushEnvironments()) == 0 {
		return
	}
	rows, err := a.DB.Query(ctx, query, args...)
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
	for _, d := range devices {
		var err error
		if d.environment == fcmEnvironment {
			err = a.FCM.send(ctx, d.token, note)
		} else {
			err = a.APNS.send(ctx, d.token, d.environment, note)
		}
		a.PushStats.Record(err)
		if errors.Is(err, ErrDeviceGone) {
			_, _ = a.DB.Exec(ctx, `delete from device_tokens where token = $1`, d.token)
			continue
		}
		if err != nil {
			log.Printf("push: %v", err)
		}
	}
}

// PUT /api/me/device-token — 앱이 받은 기기 토큰을 지금 사용자에게 묶는다. iOS는 APNs 토큰, Android는 Firebase 설치 ID다.
// 같은 기기로 다른 계정에 들어오면 토큰이 새 계정으로 옮겨 간다.
func (a *App) HandlePutDeviceToken(w http.ResponseWriter, r *http.Request) error {
	var body struct {
		Token       string `json:"token"`
		Environment string `json:"environment"`
	}
	if err := httpx.ReadJSON(r, &body, 4<<10); err != nil || !validDeviceToken(body.Token, body.Environment) {
		return httpx.Error(http.StatusBadRequest, "기기 토큰이 올바르지 않아요")
	}
	_, err := a.DB.Exec(r.Context(), `insert into device_tokens (token, user_id, environment) values ($1, $2, $3)
		on conflict (token) do update set user_id = excluded.user_id, environment = excluded.environment, updated_at = now()`,
		body.Token, CurrentUser(r).ID, body.Environment)
	if err != nil {
		return err
	}
	return httpx.NoContent(w)
}

// DELETE /api/me/device-token — 로그아웃하기 전에 부른다. 이 기기로는 더 알리지 않는다.
func (a *App) HandleDeleteDeviceToken(w http.ResponseWriter, r *http.Request) error {
	var body struct {
		Token string `json:"token"`
	}
	if err := httpx.ReadJSON(r, &body, 4<<10); err != nil || body.Token == "" {
		return httpx.Error(http.StatusBadRequest, "기기 토큰이 필요해요")
	}
	if _, err := a.DB.Exec(r.Context(), `delete from device_tokens where token = $1 and user_id = $2`, body.Token, CurrentUser(r).ID); err != nil {
		return err
	}
	return httpx.NoContent(w)
}

var (
	apnsTokenPattern      = regexp.MustCompile(`^[0-9a-fA-F]{32,200}$`)
	installationIDPattern = regexp.MustCompile(`^[0-9A-Za-z_-]{16,64}$`)
)

func validDeviceToken(token, environment string) bool {
	switch environment {
	case "production", "sandbox":
		return apnsTokenPattern.MatchString(token)
	case fcmEnvironment:
		return installationIDPattern.MatchString(token)
	}
	return false
}

// POST /api/couple/poke — 질문과 상관없이 상대를 count번 콕 찌른다. delivered는 상대 기기에 푸시를 보냈는지다.
// 화면이 연타를 모아 한 번에 보내서 알림도 한 번만 간다. 보내지 못해도 상대가 웹 화면을 보고 있으면 GET으로 알아챈다.
func (a *App) HandleCouplePoke(w http.ResponseWriter, r *http.Request) error {
	var body struct {
		Count int `json:"count"`
	}
	if err := httpx.ReadJSON(r, &body, 1<<10); err != nil || body.Count < 1 || body.Count > PokesPerRequestMax {
		return httpx.Error(http.StatusBadRequest, "찌른 횟수가 올바르지 않아요")
	}
	accepted, delivered, err := a.PokePartner(r.Context(), CurrentUser(r), body.Count)
	if err != nil {
		return err
	}
	if !accepted {
		return httpx.TooManyRequests(PokeMinInterval, "너무 자주 찔렀어요. 잠시 뒤에 다시 찔러 주세요")
	}
	return httpx.WriteJSON(w, http.StatusOK, map[string]bool{"delivered": delivered})
}

// PokePartner는 count번 찌른 것을 남기고 상대에게 알린다. delivered는 상대 기기에 푸시를 보냈는지다.
// 마지막으로 찌른 지 PokeMinInterval이 지나지 않았으면 아무것도 바꾸지 않고 accepted가 false다. 요청마다 푸시가 나가지 않게 막는다.
func (a *App) PokePartner(ctx context.Context, u User, count int) (accepted, delivered bool, err error) {
	// 받아들인 찌르기만 통계의 누적 횟수에 더한다.
	tag, err := a.DB.Exec(ctx, `with poked as (
			insert into pokes (from_user_id, count, quiet) select id, $2, quiet_mode from users where id = $1
			on conflict (from_user_id) do update set created_at = now(), count = excluded.count, quiet = excluded.quiet
			where pokes.created_at <= now() - make_interval(secs => $3)
			returning count
		)
		insert into poke_totals (user_id, couple_id, total) select $1, $4, count from poked
		on conflict (user_id, couple_id) do update set total = poke_totals.total + excluded.total`,
		u.ID, count, PokeMinInterval.Seconds(), *u.CoupleID)
	if err != nil || tag.RowsAffected() == 0 {
		return false, false, err
	}
	if delivered, err = a.ReachesPartner(ctx, a.DB, u, PushPoke); err != nil {
		return true, false, err
	}
	a.NotifyPartner(u, PushNote{Kind: PushPoke, Body: pokeMessage(u.Nickname, count), Path: "/", Thread: "poke",
		Merge: &InboxMerge{Key: "poke", Count: count, Body: func(total int) string { return pokeMessage(u.Nickname, total) }}})
	return true, delivered, nil
}

// pokeMessage는 웹 PokeWatcher 토스트와 같은 문장을 만든다.
func pokeMessage(name string, count int) string {
	if count <= 1 {
		return name + "님이 콕 찔렀어요!"
	}
	return fmt.Sprintf("%s님이 %s번 찔렀어요!", name, GroupDigits(count))
}

// GET /api/couple/poke — 상대가 마지막으로 나를 찌른 때와 그때 찌른 횟수. 웹은 이 값을 보고 토스트를 띄우고 화면을 흔들어서, 살금살금 모드로 찌른 것은 주지 않는다.
func (a *App) HandleGetPoke(w http.ResponseWriter, r *http.Request) error {
	u := CurrentUser(r)
	var res struct {
		ReceivedAt *time.Time `json:"receivedAt"`
		Count      int        `json:"count"`
	}
	err := a.DB.QueryRow(r.Context(), `select p.created_at, p.count from pokes p join users f on f.id = p.from_user_id
		where f.couple_id = $1 and f.id <> $2 and not p.quiet`, *u.CoupleID, u.ID).Scan(&res.ReceivedAt, &res.Count)
	if err != nil && !errors.Is(err, pgx.ErrNoRows) {
		return err
	}
	return httpx.WriteJSON(w, http.StatusOK, res)
}

// PUT /api/me/push-muted — 받지 않을 알림 종류를 통째로 바꾼다. 웹의 콕 찌르기 토스트도 이 값을 따른다.
func (a *App) HandlePutPushMuted(w http.ResponseWriter, r *http.Request) error {
	var body struct {
		Muted []string `json:"muted"`
	}
	if err := httpx.ReadJSON(r, &body, 1<<10); err != nil {
		return err
	}
	muted, err := CleanPushKinds(body.Muted)
	if err != nil {
		return httpx.BadRequest(err)
	}
	if _, err := a.DB.Exec(r.Context(), `update users set push_muted = $2 where id = $1`, CurrentUser(r).ID, muted); err != nil {
		return err
	}
	return httpx.WriteJSON(w, http.StatusOK, map[string][]string{"muted": muted})
}

// CleanPushKinds는 모르는 종류를 막고 중복을 없앤다. 순서는 pushKinds를 따른다.
func CleanPushKinds(in []string) ([]string, error) {
	want := map[string]bool{}
	for _, kind := range in {
		if !slices.Contains(PushKinds, kind) {
			return nil, fmt.Errorf("모르는 알림 종류입니다: %s", kind)
		}
		want[kind] = true
	}
	out := []string{}
	for _, kind := range PushKinds {
		if want[kind] {
			out = append(out, kind)
		}
	}
	return out, nil
}

// ParseP8Key는 Apple Developer에서 받은 .p8 키를 읽는다. .env 한 줄에 넣으려고 줄바꿈을 \n으로 적은 키도 받는다.
func ParseP8Key(name, rawKey string) (*ecdsa.PrivateKey, error) {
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
func (a *App) HandlePutQuietMode(w http.ResponseWriter, r *http.Request) error {
	return a.putSwitch(w, r, "quiet_mode")
}

// PUT /api/me/night-quiet — 밤에는 조용히 받기를 켜거나 끈다. 켜 두면 nightQuietEndHour까지는 온 것을 푸시 없이 종 목록에만 남긴다.
func (a *App) HandlePutNightQuiet(w http.ResponseWriter, r *http.Request) error {
	return a.putSwitch(w, r, "night_quiet")
}

// putSwitch는 users의 boolean 열 하나를 본문의 on으로 바꾼다.
func (a *App) putSwitch(w http.ResponseWriter, r *http.Request, column string) error {
	var body struct {
		On *bool `json:"on"`
	}
	if err := httpx.ReadJSON(r, &body, 1<<10); err != nil || body.On == nil {
		return httpx.Error(http.StatusBadRequest, "요청을 읽지 못했어요")
	}
	if _, err := a.DB.Exec(r.Context(), `update users set `+column+` = $2 where id = $1`, CurrentUser(r).ID, *body.On); err != nil {
		return err
	}
	return httpx.WriteJSON(w, http.StatusOK, map[string]bool{"on": *body.On})
}
