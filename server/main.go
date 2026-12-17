package main

import (
	"context"
	_ "embed"
	"encoding/json"
	"errors"
	"flag"
	"io"
	"log"
	"net/http"
	"os"
	"path/filepath"
	"strings"
	"sync"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"
)

//go:embed schema.sql
var schemaSQL string

type config struct {
	Addr        string
	DatabaseURL string
	JWTSecret   []byte
	// DevLogin을 켜면 POST /api/auth/dev로 더미 사용자에 바로 들어간다. 운영에서는 끈다.
	DevLogin bool

	AppleClientIDs    []string
	KakaoRESTAPIKey   string
	KakaoClientSecret string
	KakaoRedirectURI  string
	// 카카오 앱 ID(숫자). 앱이 네이티브 SDK로 받은 토큰이 우리 앱 것인지 확인하는 데 쓴다.
	KakaoAppID string
	// 카카오 로그인을 마친 뒤 돌려보낼 수 있는 앱 주소. 목록에 없는 주소로는 code를 넘기지 않는다.
	AppRedirectURLs []string
	// 줄인 사진을 두는 폴더. 배포할 때는 컨테이너 밖 볼륨으로 잇는다.
	PhotoDir string
	// 링크 카드에 넣을 공개 주소(예: https://thread-of-destiny.cdd.co.kr). 비우면 nginx가 넘긴 헤더로 만든다.
	PublicOrigin string

	// APNs 인증 키(.p8)와 그 키 ID, 팀 ID, 앱 번들 ID. 하나라도 비면 알림을 보내지 않는다.
	APNSKeyID  string
	APNSTeamID string
	APNSTopic  string
	APNSKey    string

	// Sign in with Apple을 켠 키(.p8)와 그 키 ID, 팀 ID. 비우면 APNs 키를 쓴다(한 키에 두 서비스를 함께 켤 수 있다).
	// 하나라도 비면 탈퇴할 때 애플 토큰을 철회하지 않는다.
	AppleTeamID      string
	AppleSignInKeyID string
	AppleSignInKey   string

	// 어드민 화면과 /api/admin을 쓸 수 있는 사용자 ID. DEV_LOGIN이면 비워 둬도 누구나 쓴다.
	AdminUserIDs []string

	// 공공데이터포털 한국천문연구원 특일 정보의 인증키. 비우면 캘린더에 공휴일을 보여 주지 않는다.
	HolidayAPIKey string
	// 공공데이터포털 서비스키는 계정마다 하나라서 따로 넣지 않으면 공휴일 키를 쓴다.
	WeatherAPIKey string
}

// HS256 서명 키는 해시 출력(32바이트)보다 짧으면 무차별 대입에 약해진다.
const minJWTSecretBytes = 32

func loadConfig() (config, error) {
	cfg := config{
		Addr:              envOr("ADDR", ":8080"),
		DatabaseURL:       envOr("DATABASE_URL", "postgres://tod:tod@localhost:5440/tod?sslmode=disable"),
		JWTSecret:         []byte(os.Getenv("JWT_SECRET")),
		DevLogin:          os.Getenv("DEV_LOGIN") == "true",
		AppleClientIDs:    splitList(os.Getenv("APPLE_CLIENT_IDS")),
		KakaoRESTAPIKey:   os.Getenv("KAKAO_REST_API_KEY"),
		KakaoClientSecret: os.Getenv("KAKAO_CLIENT_SECRET"),
		KakaoRedirectURI:  os.Getenv("KAKAO_REDIRECT_URI"),
		KakaoAppID:        os.Getenv("KAKAO_APP_ID"),
		AppRedirectURLs:   splitList(os.Getenv("APP_REDIRECT_URLS")),
		PhotoDir:          envOr("PHOTO_DIR", "data/photos"),
		PublicOrigin:      os.Getenv("PUBLIC_ORIGIN"),
		APNSKeyID:         os.Getenv("APNS_KEY_ID"),
		APNSTeamID:        os.Getenv("APNS_TEAM_ID"),
		APNSTopic:         os.Getenv("APNS_TOPIC"),
		APNSKey:           os.Getenv("APNS_KEY"),
		AppleTeamID:       envOr("APPLE_TEAM_ID", os.Getenv("APNS_TEAM_ID")),
		AppleSignInKeyID:  envOr("APPLE_SIGN_IN_KEY_ID", os.Getenv("APNS_KEY_ID")),
		AppleSignInKey:    envOr("APPLE_SIGN_IN_KEY", os.Getenv("APNS_KEY")),
		AdminUserIDs:      splitList(os.Getenv("ADMIN_USER_IDS")),
		HolidayAPIKey:     os.Getenv("HOLIDAY_API_KEY"),
		WeatherAPIKey:     envOr("WEATHER_API_KEY", os.Getenv("HOLIDAY_API_KEY")),
	}
	// 개발용 로그인은 아무나 더미 계정으로 들어오게 하니 https 공개 주소로 띄운 서버에서는 켜지 못하게 한다.
	if cfg.DevLogin && strings.HasPrefix(cfg.PublicOrigin, "https://") {
		return cfg, errors.New("PUBLIC_ORIGIN이 https인 서버에서는 DEV_LOGIN을 켤 수 없습니다")
	}
	if len(cfg.JWTSecret) == 0 {
		if !cfg.DevLogin {
			return cfg, errors.New("JWT_SECRET이 비어 있습니다")
		}
		log.Print("JWT_SECRET이 비어 있어서 개발용 값을 씁니다. 운영에서는 꼭 채우세요.")
		cfg.JWTSecret = []byte("dev-only-secret")
	}
	// 운영 값의 길이를 몰라서 막지는 않고 알리기만 한다.
	if !cfg.DevLogin && len(cfg.JWTSecret) < minJWTSecretBytes {
		log.Printf("JWT_SECRET이 %d바이트보다 짧습니다. openssl rand -base64 48 같은 긴 값으로 바꿔 주세요.", minJWTSecretBytes)
	}
	return cfg, nil
}

func envOr(key, fallback string) string {
	if v := os.Getenv(key); v != "" {
		return v
	}
	return fallback
}

func splitList(s string) []string {
	var out []string
	for part := range strings.SplitSeq(s, ",") {
		if part = strings.TrimSpace(part); part != "" {
			out = append(out, part)
		}
	}
	return out
}

type app struct {
	cfg        config
	db         *pgxpool.Pool
	httpClient *http.Client
	appleKeys  appleKeySet
	now        func() time.Time
	// 테스트가 가짜 카카오 API로 바꿔 끼운다.
	kakaoAuthBase  string
	kakaoAPIBase   string
	kakaoLocalBase string
	// 비우면 holidayAPIBase를 쓴다. 테스트가 가짜 API로 바꿔 끼운다.
	holidayAPIBase string
	// 비우면 weatherAPIBase를 쓴다. 테스트가 가짜 API로 바꿔 끼운다.
	weatherAPIBase string
	weather        weatherCache
	usedAuthCodes  usedCodes
	// 사진 변환을 동시에 몇 개까지 돌릴지. 서버 메모리가 1.8GB라 작게 둔다.
	photoSlots chan struct{}
	// 사진 원본(최대 20MB)을 동시에 몇 개까지 받아 둘지. 변환을 기다리는 요청마다 원본이 메모리에 쌓여서 따로 묶는다.
	uploadSlots chan struct{}
	// nil이면 알림을 보내지 않는다.
	apns *apnsClient
	// 서버를 켠 뒤 보낸 알림 수. 어드민의 서버 상태에 보인다.
	pushStats pushStats
	// 오늘 접속을 이미 적은 사용자. 요청마다 DB에 쓰지 않게 기억해 둔다.
	activeMarks activeMarks
	// 커플마다 영역별로 바뀐 횟수. 화면이 다시 받을 영역을 고르는 데 쓴다(changes.go).
	changes changeLog
	// 연달아 꽂은 깃발을 상대에게 알림 하나로 보내려고 모아 둔다(flag_push.go).
	flagPushes flagPushes
	// 위젯에서 연달아 누른 콕 찌르기를 모아 둔다(widget.go).
	pokeBursts pokeBursts
	// 요청이 끝난 뒤에 뒤에서 도는 알림. 테스트가 스키마를 지우기 전에 기다려서, 종 목록에 쓰는 것과 부딪혀 데드락이 나지 않게 한다.
	notifying sync.WaitGroup
	startedAt time.Time
	// nil이면 애플 토큰을 받아 두지도, 철회하지도 않는다.
	appleTokens *appleTokenClient
	// 카카오 로컬 API 할당량을 한 사람이 다 쓰지 않게 사람마다 센다.
	searchLimiter *rateLimiter
	// 로그인하지 않은 요청이라 사용자로 나눌 수 없어서 전체를 함께 센다. 요청마다 카카오 API를 두 번 부른다.
	kakaoNativeLimiter *rateLimiter
	// 이메일마다 로그인 시도 수를 센다.
	emailSignInLimiter *rateLimiter
}

func main() {
	resetSeed := flag.Bool("reset-seed", false, "모든 데이터를 지우고 더미 데이터를 다시 넣는다")
	emailCouple := flag.String("create-email-couple", "", "이메일 로그인 계정 둘(쉼표로 구분)을 커플로 만들고 끝낸다. 비밀번호는 표준 입력에서 한 줄에 하나씩 읽는다")
	emailNicknames := flag.String("nicknames", "도윤,서연", "-create-email-couple로 만들 두 계정의 닉네임(쉼표로 구분)")
	flag.Parse()

	loadDotEnv(".env", "../.env")
	cfg, err := loadConfig()
	if err != nil {
		log.Fatal(err)
	}
	ctx := context.Background()
	db, err := pgxpool.New(ctx, cfg.DatabaseURL)
	if err != nil {
		log.Fatal(err)
	}
	defer db.Close()
	if _, err := db.Exec(ctx, schemaSQL); err != nil {
		log.Fatalf("schema: %v", err)
	}

	if err := os.MkdirAll(filepath.Join(cfg.PhotoDir, "voices"), 0o755); err != nil {
		log.Fatalf("photo dir: %v", err)
	}
	a := &app{cfg: cfg, db: db, httpClient: &http.Client{Timeout: 10 * time.Second}, now: time.Now, startedAt: time.Now(), photoSlots: make(chan struct{}, 2), uploadSlots: make(chan struct{}, 6), searchLimiter: newRateLimiter(30, time.Minute), kakaoNativeLimiter: newRateLimiter(60, time.Minute), emailSignInLimiter: newRateLimiter(10, 10*time.Minute), kakaoAuthBase: "https://kauth.kakao.com", kakaoAPIBase: "https://kapi.kakao.com", kakaoLocalBase: "https://dapi.kakao.com"}
	if *emailCouple != "" {
		if err := runCreateEmailCouple(ctx, a, *emailCouple, *emailNicknames, os.Stdin); err != nil {
			log.Fatalf("create-email-couple: %v", err)
		}
		log.Print("이메일 로그인 계정을 만들거나 비밀번호를 바꿨습니다")
		return
	}
	if err := a.seedPatchNotes(ctx); err != nil {
		log.Fatalf("seed patch notes: %v", err)
	}
	if err := a.seedSpecialDays(ctx); err != nil {
		log.Fatalf("seed special days: %v", err)
	}
	if err := a.reencodeStoredAvatars(ctx); err != nil {
		log.Fatalf("reencode avatars: %v", err)
	}
	if a.apns, err = newAPNSClient(cfg.APNSKeyID, cfg.APNSTeamID, cfg.APNSTopic, cfg.APNSKey); err != nil {
		log.Fatal(err)
	}
	if a.appleTokens, err = newAppleTokenClient(cfg.AppleTeamID, cfg.AppleSignInKeyID, cfg.AppleSignInKey); err != nil {
		log.Fatal(err)
	}
	if cfg.DevLogin {
		if err := a.seed(ctx, *resetSeed); err != nil {
			log.Fatalf("seed: %v", err)
		}
	}
	if *resetSeed {
		log.Print("더미 데이터를 다시 넣었습니다")
	}

	go a.runScheduleReminders(ctx)
	go a.runPetAlerts(ctx)
	go a.runMapMeetings(ctx)
	go a.runTripRegionFill(ctx)
	go a.runHolidayRefresh(ctx)
	go a.runAccountPurge(ctx)
	go a.runPhotoSweep(ctx)

	log.Printf("listening on %s (dev login: %v, push: %v)", cfg.Addr, cfg.DevLogin, a.apns != nil)
	srv := &http.Server{Addr: cfg.Addr, Handler: logMiddleware(a.routes()), ReadHeaderTimeout: 10 * time.Second}
	log.Fatal(srv.ListenAndServe())
}

func (a *app) routes() http.Handler {
	mux := http.NewServeMux()
	mux.HandleFunc("GET /api/health", func(w http.ResponseWriter, _ *http.Request) {
		writeJSON(w, http.StatusOK, map[string]string{"status": "ok"})
	})

	mux.HandleFunc("POST /api/auth/apple", a.handleAppleSignIn)
	mux.HandleFunc("GET /api/auth/kakao/start", a.handleKakaoStart)
	mux.HandleFunc("GET /api/auth/kakao/callback", a.handleKakaoCallback)
	mux.HandleFunc("POST /api/auth/kakao/exchange", a.handleKakaoExchange)
	mux.HandleFunc("POST /api/auth/kakao/native", a.handleKakaoNative)
	mux.HandleFunc("POST /api/auth/refresh", a.handleRefresh)
	mux.HandleFunc("POST /api/auth/signout", a.handleSignOut)
	mux.HandleFunc("GET /api/auth/providers", a.handleProviders)
	mux.HandleFunc("POST /api/auth/dev", a.handleDevSignIn)
	mux.HandleFunc("POST /api/auth/email", a.handleEmailSignIn)

	mux.HandleFunc("POST /api/invites", a.requireAuth(a.handleCreateInvite))
	mux.HandleFunc("GET /api/invites/mine", a.requireAuth(a.handleGetMyInvite))
	mux.HandleFunc("GET /api/invites/{code}", a.handleGetInvite)
	mux.HandleFunc("POST /api/invites/{code}/accept", a.requireAuth(a.handleAcceptInvite))
	mux.HandleFunc("GET /api/og/invite", a.handleInviteCard)

	mux.HandleFunc("GET /api/me", a.requireAuthLeaving(a.handleMe))
	mux.HandleFunc("POST /api/me/restore", a.requireAuthLeaving(a.touches(a.handleRestoreMe, areaMe)))
	mux.HandleFunc("PATCH /api/me", a.requireAuth(a.touches(a.handleUpdateMe, areaMe)))
	mux.HandleFunc("DELETE /api/me", a.requireAuth(a.touches(a.handleDeleteMe, areaMe)))
	mux.HandleFunc("PUT /api/me/location", a.requireAuth(a.touches(a.handlePutLocation, areaMe, areaMap)))
	mux.HandleFunc("DELETE /api/me/location", a.requireAuth(a.touches(a.handleDeleteLocation, areaMe, areaMap)))
	mux.HandleFunc("GET /api/location/search", a.requireAuth(a.handleSearchLocation))
	mux.HandleFunc("PUT /api/me/device-token", a.requireAuth(a.handlePutDeviceToken))
	mux.HandleFunc("PUT /api/me/push-muted", a.requireAuth(a.touches(a.handlePutPushMuted, areaMe)))
	mux.HandleFunc("PUT /api/me/quiet-mode", a.requireAuth(a.touches(a.handlePutQuietMode, areaMe)))
	mux.HandleFunc("DELETE /api/me/device-token", a.requireAuthLeaving(a.handleDeleteDeviceToken))
	mux.HandleFunc("PUT /api/me/avatar", a.requireAuth(a.touches(a.handlePutAvatar, areaMe)))
	mux.HandleFunc("DELETE /api/me/avatar", a.requireAuth(a.touches(a.handleDeleteAvatar, areaMe)))
	mux.HandleFunc("GET /api/users/{id}/avatar", a.handleGetAvatar)

	mux.HandleFunc("GET /api/couple/poke", a.requireCouple(a.handleGetPoke))
	mux.HandleFunc("POST /api/couple/poke", a.requireCouple(a.touches(a.handleCouplePoke, areaPoke)))
	mux.HandleFunc("GET /api/inbox", a.requireCouple(a.handleGetInbox))
	mux.HandleFunc("POST /api/inbox/read", a.requireCouple(a.touches(a.handleReadInbox, areaInbox)))
	mux.HandleFunc("DELETE /api/inbox/{id}", a.requireCouple(a.touches(a.handleDeleteInbox, areaInbox)))
	mux.HandleFunc("PUT /api/couple/started-on", a.requireCouple(a.touches(a.handleUpdateStartedOn, areaMe, areaSchedules, areaPet)))
	mux.HandleFunc("PUT /api/couple/birthday", a.requireCouple(a.touches(a.handlePutBirthday, areaMe, areaSchedules, areaPet)))
	mux.HandleFunc("GET /api/stats", a.requireCouple(a.handleStats))
	mux.HandleFunc("GET /api/stats/photos", a.requireCouple(a.handleStatsPhotos))
	mux.HandleFunc("GET /api/stats/voices", a.requireCouple(a.handleStatsVoices))
	mux.HandleFunc("GET /api/calendar", a.requireCouple(a.handleCalendar))
	mux.HandleFunc("GET /api/days/{day}", a.requireCouple(a.handleGetDay))
	mux.HandleFunc("PUT /api/days/{day}", a.requireCouple(a.touches(a.handlePutEntry, areaDiary)))
	mux.HandleFunc("DELETE /api/days/{day}", a.requireCouple(a.touches(a.handleDeleteEntry, areaDiary)))
	mux.HandleFunc("PUT /api/days/{day}/draft", a.requireCouple(a.handlePutDraft))
	mux.HandleFunc("DELETE /api/days/{day}/draft", a.requireCouple(a.handleDeleteDraft))
	mux.HandleFunc("POST /api/days/{day}/draft/photos", a.requireCouple(a.handleAddDraftPhoto))
	mux.HandleFunc("DELETE /api/days/{day}/draft/photos/{photoId}", a.requireCouple(a.handleDeleteDraftPhoto))
	mux.HandleFunc("POST /api/entries/{id}/likes", a.requireCouple(a.touches(a.handleAddLikes, areaDiary)))
	mux.HandleFunc("POST /api/entries/{id}/comments", a.requireCouple(a.touches(a.handleAddComment, areaDiary)))
	mux.HandleFunc("POST /api/entries/{id}/comments/voice", a.requireCouple(a.touches(a.handleAddVoiceComment, areaDiary)))
	mux.HandleFunc("GET /api/voices/{file}", a.handleGetVoice)
	mux.HandleFunc("PUT /api/comments/{id}", a.requireCouple(a.touches(a.handleUpdateComment, areaDiary)))
	mux.HandleFunc("DELETE /api/comments/{id}", a.requireCouple(a.touches(a.handleDeleteComment, areaDiary)))
	mux.HandleFunc("PUT /api/comments/{id}/like", a.requireCouple(a.touches(a.handleLikeComment, areaDiary)))
	mux.HandleFunc("DELETE /api/comments/{id}/like", a.requireCouple(a.touches(a.handleUnlikeComment, areaDiary)))
	mux.HandleFunc("POST /api/entries/{id}/photos", a.requireCouple(a.touches(a.handleAddPhoto, areaDiary)))
	mux.HandleFunc("DELETE /api/entries/{id}/photos/{photoId}", a.requireCouple(a.touches(a.handleDeletePhoto, areaDiary)))
	mux.HandleFunc("GET /api/photos/{file}", a.handleGetPhoto)

	mux.HandleFunc("GET /api/schedules", a.requireCouple(a.handleListSchedules))
	mux.HandleFunc("POST /api/schedules", a.requireCouple(a.touches(a.handleCreateSchedule, areaSchedules)))
	mux.HandleFunc("PUT /api/schedules/{id}", a.requireCouple(a.touches(a.handleUpdateSchedule, areaSchedules)))
	mux.HandleFunc("DELETE /api/schedules/{id}", a.requireCouple(a.touches(a.handleDeleteSchedule, areaSchedules)))
	mux.HandleFunc("POST /api/schedules/download-link", a.requireCouple(a.handleScheduleDownloadLink))
	mux.HandleFunc("GET /api/schedules/places", a.requireCouple(a.handleListSchedulePlaces))
	mux.HandleFunc("GET /api/schedules/feed", a.requireCouple(a.handleGetFeed))
	mux.HandleFunc("POST /api/schedules/feed", a.requireCouple(a.touches(a.handleRenewFeed, areaSchedules)))
	mux.HandleFunc("DELETE /api/schedules/feed", a.requireCouple(a.touches(a.handleDeleteFeed, areaSchedules)))
	mux.HandleFunc("GET /api/ics/{token}", a.handleDownloadICS)
	mux.HandleFunc("GET /api/feed/{file}", a.handleFeed)

	mux.HandleFunc("GET /api/questions", a.requireCouple(a.handleListQuestions))
	mux.HandleFunc("POST /api/questions", a.requireCouple(a.touches(a.handleCreateQuestion, areaDecide)))
	mux.HandleFunc("GET /api/questions/{id}", a.requireCouple(a.handleGetQuestion))
	mux.HandleFunc("PUT /api/questions/{id}/answer", a.requireCouple(a.touches(a.handleAnswerQuestion, areaDecide)))
	mux.HandleFunc("POST /api/questions/{id}/options", a.requireCouple(a.touches(a.handleAddOption, areaDecide)))
	mux.HandleFunc("POST /api/questions/{id}/messages", a.requireCouple(a.touches(a.handleAddQuestionMessage, areaDecide)))
	mux.HandleFunc("POST /api/questions/{id}/poke", a.requireCouple(a.touches(a.handlePoke, areaDecide)))
	mux.HandleFunc("PUT /api/questions/{id}/pinned", a.requireCouple(a.touches(a.handlePinQuestion, areaDecide)))
	mux.HandleFunc("PUT /api/questions/{id}/archived", a.requireCouple(a.touches(a.handleArchiveQuestion, areaDecide)))

	mux.HandleFunc("GET /api/bucket", a.requireCouple(a.handleListBucket))
	mux.HandleFunc("POST /api/bucket", a.requireCouple(a.touches(a.handleCreateBucket, areaBucket, areaFood, areaMap)))
	mux.HandleFunc("PUT /api/bucket/{id}", a.requireCouple(a.touches(a.handleUpdateBucket, areaBucket, areaFood, areaMap)))
	mux.HandleFunc("PUT /api/bucket/{id}/done", a.requireCouple(a.touches(a.handleDoneBucket, areaBucket)))
	mux.HandleFunc("DELETE /api/bucket/{id}", a.requireCouple(a.touches(a.handleDeleteBucket, areaBucket, areaFood, areaMap)))

	mux.HandleFunc("GET /api/foods", a.requireCouple(a.handleListFoods))
	mux.HandleFunc("POST /api/foods", a.requireCouple(a.touches(a.handleCreateFood, areaFood)))
	mux.HandleFunc("PUT /api/foods/{id}", a.requireCouple(a.touches(a.handleUpdateFood, areaFood, areaBucket)))
	mux.HandleFunc("DELETE /api/foods/{id}", a.requireCouple(a.touches(a.handleDeleteFood, areaFood, areaBucket)))
	mux.HandleFunc("POST /api/foods/{id}/photo", a.requireCouple(a.touches(a.handlePutFoodPhoto, areaFood)))
	mux.HandleFunc("DELETE /api/foods/{id}/photo", a.requireCouple(a.touches(a.handleDeleteFoodPhoto, areaFood)))

	mux.HandleFunc("GET /api/gifts", a.requireCouple(a.handleListGifts))
	mux.HandleFunc("POST /api/gifts", a.requireCouple(a.touches(a.handleSendGift, areaGifts)))
	mux.HandleFunc("PUT /api/couple/partner-character", a.requireCouple(a.touches(a.handlePutPartnerCharacter, areaPet)))
	mux.HandleFunc("GET /api/pet", a.requireCouple(a.handleGetPet))
	mux.HandleFunc("POST /api/pet/care", a.requireCouple(a.touches(a.handlePetCare, areaPet)))
	mux.HandleFunc("POST /api/pet/dev/drain", a.requireCouple(a.touches(a.handleDevDrainPet, areaPet)))
	mux.HandleFunc("POST /api/pet/gender", a.requireCouple(a.touches(a.handlePickPetGender, areaPet)))
	mux.HandleFunc("POST /api/pet/mood", a.requireCouple(a.touches(a.handlePetMood, areaPet)))
	mux.HandleFunc("POST /api/pet/level-rewards", a.requireCouple(a.touches(a.handleClaimPetLevelReward, areaPet, areaGifts)))
	mux.HandleFunc("POST /api/pet/name", a.requireCouple(a.touches(a.handleRenamePet, areaPet, areaGifts)))
	mux.HandleFunc("POST /api/pet/gender/swap", a.requireCouple(a.touches(a.handleSwapPetGender, areaPet, areaGifts)))
	mux.HandleFunc("POST /api/pet/items", a.requireCouple(a.touches(a.handleBuyCharacterItem, areaPet, areaGifts)))
	mux.HandleFunc("PUT /api/couple/partner-home", a.requireCouple(a.touches(a.handlePutPartnerHome, areaPet)))
	mux.HandleFunc("GET /api/gifts/unseen", a.requireCouple(a.handleUnseenGifts))
	mux.HandleFunc("GET /api/gifts/received", a.requireCouple(a.handleReceivedGifts))
	mux.HandleFunc("POST /api/gifts/{id}/use", a.requireCouple(a.touches(a.handleUseGift, areaGifts, areaPet)))
	mux.HandleFunc("POST /api/passes/buy", a.requireCouple(a.touches(a.handleBuyPasses, areaMe, areaGifts)))
	mux.HandleFunc("POST /api/gifts/seen", a.requireCouple(a.touches(a.handleSeenGifts, areaGifts)))

	mux.HandleFunc("GET /api/attendance", a.requireCouple(a.handleGetAttendance))
	mux.HandleFunc("POST /api/attendance", a.requireCouple(a.touches(a.handleClaimAttendance, areaGifts)))
	mux.HandleFunc("GET /api/map", a.requireCouple(a.handleGetMap))
	mux.HandleFunc("GET /api/map/weather", a.requireCouple(a.handleGetWeather))
	mux.HandleFunc("POST /api/map/trips", a.requireCouple(a.touches(a.handleStartTrip, areaMap)))
	mux.HandleFunc("POST /api/map/trips/{id}/claim", a.requireCouple(a.touches(a.handleClaimTrip, areaMap, areaGifts)))
	mux.HandleFunc("PUT /api/map/live", a.requireCouple(a.handleShareLive))
	mux.HandleFunc("DELETE /api/map/live", a.requireCouple(a.touches(a.handleStopLive, areaMap)))
	mux.HandleFunc("POST /api/map/flags", a.requireCouple(a.touches(a.handlePlantFlag, areaMap)))
	mux.HandleFunc("PUT /api/map/flags/{id}/color", a.requireCouple(a.touches(a.handleColorFlag, areaMap)))
	mux.HandleFunc("PUT /api/map/flags/{id}/name", a.requireCouple(a.touches(a.handleRenameFlag, areaMap, areaBucket)))
	mux.HandleFunc("PUT /api/map/flags/{id}/memo", a.requireCouple(a.touches(a.handleMemoFlag, areaMap)))
	mux.HandleFunc("PUT /api/map/flags/{id}/marks", a.requireCouple(a.touches(a.handleMarkFlag, areaMap)))
	mux.HandleFunc("DELETE /api/map/flags/{id}", a.requireCouple(a.touches(a.handleRemoveFlag, areaMap, areaBucket)))
	mux.HandleFunc("PUT /api/map/flags/{id}/shown", a.requireCouple(a.touches(a.handleShowFlag, areaMap, areaBucket)))
	mux.HandleFunc("POST /api/map/pull", a.requireCouple(a.touches(a.handlePullPlace, areaMap, areaBucket, areaFood, areaSchedules)))
	mux.HandleFunc("PUT /api/foods/{id}/shown", a.requireCouple(a.touches(a.handleShowFood, areaFood)))
	mux.HandleFunc("PUT /api/schedules/{id}/shown", a.requireCouple(a.touches(a.handleShowSchedule, areaSchedules)))

	mux.HandleFunc("GET /api/changes", a.requireCouple(a.handleChanges))
	mux.HandleFunc("GET /api/changes/stream", a.requireCouple(a.handleChangesStream))

	mux.HandleFunc("POST /api/widget/token", a.requireAuth(a.handleCreateWidgetToken))
	mux.HandleFunc("DELETE /api/widget/token", a.handleDeleteWidgetToken)
	mux.HandleFunc("GET /api/widget", a.requireWidget(a.handleWidgetSummary))
	mux.HandleFunc("POST /api/widget/poke", a.requireWidget(a.handleWidgetPoke))

	mux.HandleFunc("GET /api/patch-notes", a.handleListPatchNotes)

	mux.HandleFunc("GET /api/admin/summary", a.requireAdmin(a.handleAdminSummary))
	mux.HandleFunc("GET /api/admin/trends", a.requireAdmin(a.handleAdminTrends))
	mux.HandleFunc("GET /api/admin/status", a.requireAdmin(a.handleAdminStatus))
	mux.HandleFunc("GET /api/admin/actions", a.requireAdmin(a.handleAdminActions))
	mux.HandleFunc("POST /api/admin/users/{id}/restore", a.requireAdmin(a.handleAdminRestore))
	mux.HandleFunc("POST /api/admin/users/{id}/withdraw", a.requireAdmin(a.handleAdminWithdraw))
	mux.HandleFunc("POST /api/admin/users/{id}/purge", a.requireAdmin(a.handleAdminPurge))
	mux.HandleFunc("POST /api/admin/users/{id}/sign-out", a.requireAdmin(a.handleAdminSignOutAll))
	mux.HandleFunc("POST /api/admin/couples/{id}/unlink", a.requireAdmin(a.handleAdminUnlink))
	mux.HandleFunc("PUT /api/admin/patch-notes/{day}", a.requireAdmin(a.handleAdminPutPatchNote))
	mux.HandleFunc("DELETE /api/admin/patch-notes/{day}", a.requireAdmin(a.handleAdminDeletePatchNote))
	mux.HandleFunc("GET /api/admin/special-days", a.requireAdmin(a.handleAdminListSpecialDays))
	mux.HandleFunc("POST /api/admin/special-days", a.requireAdmin(a.handleAdminCreateSpecialDay))
	mux.HandleFunc("PUT /api/admin/special-days/{id}", a.requireAdmin(a.handleAdminUpdateSpecialDay))
	mux.HandleFunc("DELETE /api/admin/special-days/{id}", a.requireAdmin(a.handleAdminDeleteSpecialDay))
	mux.HandleFunc("GET /api/admin/users", a.requireAdmin(a.handleAdminUsers))
	mux.HandleFunc("GET /api/admin/pass-grants", a.requireAdmin(a.handleAdminPassGrants))
	mux.HandleFunc("POST /api/admin/couples/{id}/passes", a.requireAdmin(a.handleAdminGrantPasses))
	mux.HandleFunc("POST /api/admin/users/{id}/points", a.requireAdmin(a.handleAdminGrantPoints))
	return mux
}

func readJSON(r *http.Request, out any, limit int64) error {
	raw, err := io.ReadAll(io.LimitReader(r.Body, limit+1))
	if err != nil {
		return err
	}
	if int64(len(raw)) > limit {
		return errors.New("요청 본문이 너무 큽니다")
	}
	return json.Unmarshal(raw, out)
}

func writeJSON(w http.ResponseWriter, status int, payload any) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(payload)
}

func writeError(w http.ResponseWriter, status int, message string) {
	writeJSON(w, status, map[string]string{"error": message})
}

const internalErrorMessage = "잠시 문제가 생겼어요. 잠시 후 다시 해 주세요"

// internalError는 DB 오류처럼 화면에 보여 줄 수 없는 원문을 로그에만 남기고 고정 문구로 답한다.
func (a *app) internalError(w http.ResponseWriter, r *http.Request, err error) {
	log.Printf("%s %s: %v", r.Method, redactPath(r.URL.Path), err)
	writeError(w, http.StatusInternalServerError, internalErrorMessage)
}

// statusError는 상태 코드를 함께 돌려주는 검사 함수의 결과를 그대로 답한다. 5xx면 원문을 숨긴다.
func (a *app) statusError(w http.ResponseWriter, r *http.Request, status int, err error) {
	if status >= http.StatusInternalServerError {
		a.internalError(w, r, err)
		return
	}
	writeError(w, status, err.Error())
}

// 로그인 없이 여는 주소라 경로 자체가 열쇠인 곳. 로그에 남으면 로그를 본 사람이 사진, 녹음, 일정을 열 수 있다.
var secretPathPrefixes = []string{"/api/photos/", "/api/voices/", "/api/feed/", "/api/ics/"}

func redactPath(path string) string {
	for _, prefix := range secretPathPrefixes {
		if strings.HasPrefix(path, prefix) {
			return prefix + "…"
		}
	}
	return path
}

type statusRecorder struct {
	http.ResponseWriter
	status int
}

func (s *statusRecorder) WriteHeader(status int) {
	if s.status == 0 {
		s.status = status
	}
	s.ResponseWriter.WriteHeader(status)
}

func (s *statusRecorder) Write(b []byte) (int, error) {
	if s.status == 0 {
		s.status = http.StatusOK
	}
	return s.ResponseWriter.Write(b)
}

// ResponseController가 Flush 같은 원래 ResponseWriter의 기능을 찾을 수 있게 한다.
func (s *statusRecorder) Unwrap() http.ResponseWriter { return s.ResponseWriter }

func logMiddleware(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		started := time.Now()
		rec := &statusRecorder{ResponseWriter: w}
		next.ServeHTTP(rec, r)
		if rec.status == 0 {
			rec.status = http.StatusOK
		}
		log.Printf("%s %s %d %s", r.Method, redactPath(r.URL.Path), rec.status, time.Since(started).Round(time.Millisecond))
	})
}
