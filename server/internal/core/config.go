package core

import (
	"errors"
	"log"
	"os"
	"strings"
)

type Config struct {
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

	// APNs 인증 키(.p8)와 그 키 ID, 팀 ID, 앱 번들 ID. 하나라도 비면 iOS 앱으로 알림을 보내지 않는다.
	APNSKeyID  string
	APNSTeamID string
	APNSTopic  string
	APNSKey    string

	// Firebase 서비스 계정 키(JSON). 비면 Android 앱으로 알림을 보내지 않는다.
	FCMServiceAccount string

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
	// TMDB API 키. 놀도감에서 슈퍼 프리미엄이 영화를 찾고 포스터를 받는 데 쓴다. v3 API 키와 v4 읽기 토큰 모두 받고, 비우면 영화 찾기를 숨긴다.
	TMDBAPIKey string
	// OpenAI API 키. 슈퍼 프리미엄이 사진으로 일정을 등록할 때 사진을 읽는 데 쓴다. 비우면 사진으로 일정 등록을 쓸 수 없다.
	OpenAIAPIKey string
	// 사진을 읽을 모델. 비우면 schedule 패키지의 기본 모델을 쓴다.
	OpenAIModel string
}

// HS256 서명 키는 해시 출력(32바이트)보다 짧으면 무차별 대입에 약해진다.
const minJWTSecretBytes = 32

func LoadConfig() (Config, error) {
	cfg := Config{
		Addr:              envOr("ADDR", ":8080"),
		DatabaseURL:       envOr("DATABASE_URL", "postgres://tod:tod@localhost:5440/tod?sslmode=disable"),
		JWTSecret:         []byte(os.Getenv("JWT_SECRET")),
		DevLogin:          os.Getenv("DEV_LOGIN") == "true",
		AppleClientIDs:    SplitList(os.Getenv("APPLE_CLIENT_IDS")),
		KakaoRESTAPIKey:   os.Getenv("KAKAO_REST_API_KEY"),
		KakaoClientSecret: os.Getenv("KAKAO_CLIENT_SECRET"),
		KakaoRedirectURI:  os.Getenv("KAKAO_REDIRECT_URI"),
		KakaoAppID:        os.Getenv("KAKAO_APP_ID"),
		AppRedirectURLs:   SplitList(os.Getenv("APP_REDIRECT_URLS")),
		PhotoDir:          envOr("PHOTO_DIR", "data/photos"),
		PublicOrigin:      os.Getenv("PUBLIC_ORIGIN"),
		APNSKeyID:         os.Getenv("APNS_KEY_ID"),
		APNSTeamID:        os.Getenv("APNS_TEAM_ID"),
		APNSTopic:         os.Getenv("APNS_TOPIC"),
		APNSKey:           os.Getenv("APNS_KEY"),
		FCMServiceAccount: os.Getenv("FCM_SERVICE_ACCOUNT"),
		AppleTeamID:       envOr("APPLE_TEAM_ID", os.Getenv("APNS_TEAM_ID")),
		AppleSignInKeyID:  envOr("APPLE_SIGN_IN_KEY_ID", os.Getenv("APNS_KEY_ID")),
		AppleSignInKey:    envOr("APPLE_SIGN_IN_KEY", os.Getenv("APNS_KEY")),
		AdminUserIDs:      SplitList(os.Getenv("ADMIN_USER_IDS")),
		HolidayAPIKey:     os.Getenv("HOLIDAY_API_KEY"),
		WeatherAPIKey:     envOr("WEATHER_API_KEY", os.Getenv("HOLIDAY_API_KEY")),
		TMDBAPIKey:        os.Getenv("TMDB_API_KEY"),
		OpenAIAPIKey:      os.Getenv("OPENAI_API_KEY"),
		OpenAIModel:       os.Getenv("OPENAI_MODEL"),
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

func SplitList(s string) []string {
	var out []string
	for part := range strings.SplitSeq(s, ",") {
		if part = strings.TrimSpace(part); part != "" {
			out = append(out, part)
		}
	}
	return out
}
