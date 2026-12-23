package core

import (
	"context"
	"crypto/ecdsa"
	"crypto/elliptic"
	"crypto/rand"
	"crypto/x509"
	"encoding/json"
	"encoding/pem"
	"errors"
	"io"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/golang-jwt/jwt/v5"
)

func testAPNSKey(t *testing.T) (*ecdsa.PrivateKey, string) {
	t.Helper()
	key, err := ecdsa.GenerateKey(elliptic.P256(), rand.Reader)
	if err != nil {
		t.Fatal(err)
	}
	der, err := x509.MarshalPKCS8PrivateKey(key)
	if err != nil {
		t.Fatal(err)
	}
	return key, string(pem.EncodeToMemory(&pem.Block{Type: "PRIVATE KEY", Bytes: der}))
}

func TestNewAPNSClient(t *testing.T) {
	if c, err := NewAPNSClient("", "TEAM", "topic", "key"); c != nil || err != nil {
		t.Fatalf("값이 비면 알림을 끈다: %v %v", c, err)
	}
	_, pemKey := testAPNSKey(t)
	// .env 한 줄에 넣은 키
	oneLine := strings.ReplaceAll(pemKey, "\n", `\n`)
	if c, err := NewAPNSClient("KEY", "TEAM", "topic", oneLine); c == nil || err != nil {
		t.Fatalf("\\n으로 적은 키를 읽어야 한다: %v", err)
	}
	if _, err := NewAPNSClient("KEY", "TEAM", "topic", "not a key"); err == nil {
		t.Fatal("PEM이 아니면 실패해야 한다")
	}
}

func TestAPNSSend(t *testing.T) {
	key, pemKey := testAPNSKey(t)
	var gotPath, gotTopic, gotAuth, gotCollapse string
	var gotBody map[string]any
	status, reason := http.StatusOK, ""
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		gotPath, gotTopic, gotAuth = r.URL.Path, r.Header.Get("apns-topic"), r.Header.Get("authorization")
		gotCollapse = r.Header.Get("apns-collapse-id")
		data, _ := io.ReadAll(r.Body)
		_ = json.Unmarshal(data, &gotBody)
		w.WriteHeader(status)
		if reason != "" {
			_, _ = w.Write([]byte(`{"reason":"` + reason + `"}`))
		}
	}))
	defer srv.Close()

	c, err := NewAPNSClient("KEY123", "TEAM456", "kr.co.cdd.threadofdestiny", pemKey)
	if err != nil {
		t.Fatal(err)
	}
	c.hosts = map[string]string{"sandbox": srv.URL}
	note := PushNote{Title: "민지", Body: "콕 찔렀어요", Path: "/", Thread: "poke"}

	if err := c.send(context.Background(), "abcd", "sandbox", note); err != nil {
		t.Fatal(err)
	}
	if gotPath != "/3/device/abcd" || gotTopic != "kr.co.cdd.threadofdestiny" {
		t.Fatalf("주소나 topic이 다르다: %s %s", gotPath, gotTopic)
	}
	token, err := jwt.Parse(strings.TrimPrefix(gotAuth, "bearer "), func(*jwt.Token) (any, error) { return &key.PublicKey, nil },
		jwt.WithValidMethods([]string{"ES256"}))
	if err != nil || token.Header["kid"] != "KEY123" {
		t.Fatalf("토큰 서명이나 kid가 맞지 않다: %v", err)
	}
	if iss, _ := token.Claims.GetIssuer(); iss != "TEAM456" {
		t.Fatalf("iss가 팀 ID여야 한다: %s", iss)
	}
	if gotBody["path"] != "/" {
		t.Fatalf("누르면 열 주소가 실려야 한다: %v", gotBody)
	}
	if gotCollapse != "" {
		t.Fatalf("따로 쌓일 알림에는 apns-collapse-id를 싣지 않는다: %q", gotCollapse)
	}
	if err := c.send(context.Background(), "abcd", "sandbox", PushNote{Body: "안녕", Replaces: "chat-1"}); err != nil || gotCollapse != "chat-1" {
		t.Fatalf("앞 알림을 바꾸려면 apns-collapse-id가 있어야 한다: %v %q", err, gotCollapse)
	}

	status, reason = http.StatusGone, "Unregistered"
	if err := c.send(context.Background(), "abcd", "sandbox", note); !errors.Is(err, ErrDeviceGone) {
		t.Fatalf("410이면 토큰을 버려야 한다: %v", err)
	}
	status, reason = http.StatusBadRequest, "BadDeviceToken"
	if err := c.send(context.Background(), "abcd", "sandbox", note); !errors.Is(err, ErrDeviceGone) {
		t.Fatalf("BadDeviceToken이면 토큰을 버려야 한다: %v", err)
	}
	status, reason = http.StatusInternalServerError, "InternalServerError"
	if err := c.send(context.Background(), "abcd", "sandbox", note); err == nil || errors.Is(err, ErrDeviceGone) {
		t.Fatalf("APNs 장애로 토큰을 버리면 안 된다: %v", err)
	}
}

func TestAPNSTokenReuse(t *testing.T) {
	_, pemKey := testAPNSKey(t)
	c, _ := NewAPNSClient("KEY", "TEAM", "topic", pemKey)
	now := time.Date(2026, 11, 30, 12, 0, 0, 0, time.UTC)
	c.now = func() time.Time { return now }
	first, _ := c.authToken()
	now = now.Add(30 * time.Minute)
	if again, _ := c.authToken(); again != first {
		t.Fatal("50분 안에는 같은 토큰을 다시 쓴다")
	}
	now = now.Add(30 * time.Minute)
	if again, _ := c.authToken(); again == first {
		t.Fatal("50분이 지나면 새 토큰을 만든다")
	}
}

func TestClip(t *testing.T) {
	if got := Clip("  여러 줄\n\n댓글  "); got != "여러 줄 댓글" {
		t.Fatalf("공백을 한 칸으로 줄인다: %q", got)
	}
	long := strings.Repeat("가", 200)
	if got := []rune(Clip(long)); len(got) != pushBodyMaxRun || got[len(got)-1] != '…' {
		t.Fatalf("길면 잘라서 말줄임표를 붙인다: %d", len(got))
	}
}

func TestValidDeviceToken(t *testing.T) {
	if !validDeviceToken(strings.Repeat("a1", 32), "production") {
		t.Fatal("64자리 16진수는 받는다")
	}
	const installationID = "dVn3-kQ_T0mXy8aZbC1dEf"
	if !validDeviceToken(installationID, "fcm") {
		t.Fatal("Firebase 설치 ID는 받는다")
	}
	if validDeviceToken(installationID, "production") || validDeviceToken(strings.Repeat("a1", 32), "windows") {
		t.Fatal("환경에 맞지 않는 토큰은 받지 않는다")
	}
	for _, bad := range []string{"", "short", "dVn3 kQ_T0mXy8aZbC1dEf", strings.Repeat("a", 65)} {
		if validDeviceToken(bad, "fcm") {
			t.Fatalf("설치 ID로 받으면 안 된다: %q", bad)
		}
	}
	for _, bad := range []string{"", "abc", strings.Repeat("z", 64), strings.Repeat("a", 201)} {
		if validDeviceToken(bad, "production") {
			t.Fatalf("받으면 안 된다: %q", bad)
		}
	}
}

func TestCleanPushKinds(t *testing.T) {
	got, err := CleanPushKinds([]string{"comment", "poke", "comment"})
	if err != nil || strings.Join(got, ",") != "poke,comment" {
		t.Fatalf("중복을 없애고 정해진 순서로 둔다: %v %v", got, err)
	}
	if got, _ := CleanPushKinds(nil); got == nil || len(got) != 0 {
		t.Fatal("비면 빈 배열이어야 DB에 null이 들어가지 않는다")
	}
	if _, err := CleanPushKinds([]string{"spam"}); err == nil {
		t.Fatal("모르는 종류는 막는다")
	}
}

func TestPokeMessage(t *testing.T) {
	if got := pokeMessage("민지", 1); got != "민지님이 콕 찔렀어요!" {
		t.Fatalf("한 번 찌른 문구가 다르다: %s", got)
	}
	if got := superPokeMessage("민지", 1600); got != "민지님이 슈퍼 찌르기로 1,600번 찔렀어요!" {
		t.Fatalf("슈퍼 찌르기 = %q", got)
	}
	if got := pokeMessage("민지", 7); got != "민지님이 7번 찔렀어요!" {
		t.Fatalf("여러 번 찌른 문구가 다르다: %s", got)
	}
}

func TestPushNoteWithoutTitle(t *testing.T) {
	var got struct {
		Aps struct {
			Alert map[string]string `json:"alert"`
		} `json:"aps"`
	}
	if err := json.Unmarshal(PushNote{Body: "민지님이 콕 찔렀어요!"}.payload(), &got); err != nil {
		t.Fatal(err)
	}
	if _, ok := got.Aps.Alert["title"]; ok || got.Aps.Alert["body"] != "민지님이 콕 찔렀어요!" {
		t.Fatalf("제목 없는 알림 모양이 다르다: %v", got.Aps.Alert)
	}
}

func TestPushNoteSilent(t *testing.T) {
	aps := func(note PushNote) map[string]any {
		t.Helper()
		var got struct {
			Aps map[string]any `json:"aps"`
		}
		if err := json.Unmarshal(note.payload(), &got); err != nil {
			t.Fatal(err)
		}
		return got.Aps
	}
	if got := aps(PushNote{Body: "안녕"}); got["sound"] != "default" || got["interruption-level"] != nil {
		t.Fatalf("보통 알림은 소리를 낸다: %v", got)
	}
	if got := aps(PushNote{Body: "안녕", Silent: true}); got["sound"] != nil || got["interruption-level"] != "passive" {
		t.Fatalf("내용만 바꾸는 알림은 소리를 내지 않는다: %v", got)
	}
}

func TestPushNotePresent(t *testing.T) {
	var got map[string]any
	if err := json.Unmarshal(PushNote{Body: "10분 뒤 · 저녁", Present: PresentBanner}.payload(), &got); err != nil {
		t.Fatal(err)
	}
	present, _ := got["present"].([]any)
	if len(present) != 3 || present[0] != "banner" {
		t.Fatalf("보고 있어도 배너로 띄울 알림은 present를 실어야 한다: %v", got)
	}
	got = nil
	if err := json.Unmarshal(PushNote{Body: "민지님이 콕 찔렀어요!"}.payload(), &got); err != nil {
		t.Fatal(err)
	}
	if _, ok := got["present"]; ok {
		t.Fatalf("다른 알림에는 present를 싣지 않는다: %v", got)
	}
}
