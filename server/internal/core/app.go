package core

import (
	"net/http"
	"strings"
	"sync"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"
)

// App은 여러 기능이 같이 쓰는 의존성이다. 기능 패키지의 Service가 끼워 넣어서 a.DB, a.NotifyPartner처럼 바로 쓴다.
// 기능 하나만 쓰는 상태는 여기에 두지 않고 그 기능의 Service에 둔다.
type App struct {
	Cfg        Config
	DB         *pgxpool.Pool
	HTTPClient *http.Client
	Now        func() time.Time
	// 사진 변환을 동시에 몇 개까지 돌릴지. 서버 메모리가 1.8GB라 작게 둔다.
	PhotoSlots chan struct{}
	// 사진 원본(최대 20MB)을 동시에 몇 개까지 받아 둘지. 변환을 기다리는 요청마다 원본이 메모리에 쌓여서 따로 묶는다.
	UploadSlots chan struct{}
	// nil이면 iOS 앱으로 알림을 보내지 않는다.
	APNS *apnsClient
	// nil이면 Android 앱으로 알림을 보내지 않는다.
	FCM *fcmClient
	// 서버를 켠 뒤 보낸 알림 수. 어드민의 서버 상태에 보인다.
	PushStats PushStats
	// 오늘 접속을 이미 적은 사용자. 요청마다 DB에 쓰지 않게 기억해 둔다.
	activeMarks activeMarks
	// 커플마다 영역별로 바뀐 횟수. 화면이 다시 받을 영역을 고르는 데 쓴다(changes.go).
	Changes changeLog
	// 요청이 끝난 뒤에 뒤에서 도는 알림. 테스트가 스키마를 지우기 전에 기다려서, 종 목록에 쓰는 것과 부딪혀 데드락이 나지 않게 한다.
	Notifying sync.WaitGroup
	StartedAt time.Time
	// 서버를 끄기 시작하면 닫힌다. SSE처럼 스스로 끝나지 않는 연결이 보고 물러난다. nil이면 닫히지 않는다.
	Stopping chan struct{}
}

// PublicOrigin은 링크 카드에 넣을 절대 주소다. PUBLIC_ORIGIN이 없으면 앞단 nginx가 넘겨준 헤더로 만든다.
func (a *App) PublicOrigin(r *http.Request) string {
	if a.Cfg.PublicOrigin != "" {
		return strings.TrimRight(a.Cfg.PublicOrigin, "/")
	}
	scheme := r.Header.Get("X-Forwarded-Proto")
	if scheme == "" {
		scheme = "http"
	}
	host := r.Header.Get("X-Forwarded-Host")
	if host == "" {
		host = r.Host
	}
	return scheme + "://" + host
}
