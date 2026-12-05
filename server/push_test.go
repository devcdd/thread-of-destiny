package main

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
	if c, err := newAPNSClient("", "TEAM", "topic", "key"); c != nil || err != nil {
		t.Fatalf("값이 비면 알림을 끈다: %v %v", c, err)
	}
	_, pemKey := testAPNSKey(t)
	// .env 한 줄에 넣은 키
	oneLine := strings.ReplaceAll(pemKey, "\n", `\n`)
	if c, err := newAPNSClient("KEY", "TEAM", "topic", oneLine); c == nil || err != nil {
		t.Fatalf("\\n으로 적은 키를 읽어야 한다: %v", err)
	}
	if _, err := newAPNSClient("KEY", "TEAM", "topic", "not a key"); err == nil {
		t.Fatal("PEM이 아니면 실패해야 한다")
	}
}

func TestAPNSSend(t *testing.T) {
	key, pemKey := testAPNSKey(t)
	var gotPath, gotTopic, gotAuth string
	var gotBody map[string]any
	status, reason := http.StatusOK, ""
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		gotPath, gotTopic, gotAuth = r.URL.Path, r.Header.Get("apns-topic"), r.Header.Get("authorization")
		data, _ := io.ReadAll(r.Body)
		_ = json.Unmarshal(data, &gotBody)
		w.WriteHeader(status)
		if reason != "" {
			_, _ = w.Write([]byte(`{"reason":"` + reason + `"}`))
		}
	}))
	defer srv.Close()

	c, err := newAPNSClient("KEY123", "TEAM456", "kr.co.cdd.threadofdestiny", pemKey)
	if err != nil {
		t.Fatal(err)
	}
	c.hosts = map[string]string{"sandbox": srv.URL}
	note := pushNote{Title: "민지", Body: "콕 찔렀어요", Path: "/", Thread: "poke"}

	if err := c.send(context.Background(), "abcd", "sandbox", note.payload()); err != nil {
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

	status, reason = http.StatusGone, "Unregistered"
	if err := c.send(context.Background(), "abcd", "sandbox", note.payload()); !errors.Is(err, errDeviceGone) {
		t.Fatalf("410이면 토큰을 버려야 한다: %v", err)
	}
	status, reason = http.StatusBadRequest, "BadDeviceToken"
	if err := c.send(context.Background(), "abcd", "sandbox", note.payload()); !errors.Is(err, errDeviceGone) {
		t.Fatalf("BadDeviceToken이면 토큰을 버려야 한다: %v", err)
	}
	status, reason = http.StatusInternalServerError, "InternalServerError"
	if err := c.send(context.Background(), "abcd", "sandbox", note.payload()); err == nil || errors.Is(err, errDeviceGone) {
		t.Fatalf("APNs 장애로 토큰을 버리면 안 된다: %v", err)
	}
}

func TestAPNSTokenReuse(t *testing.T) {
	_, pemKey := testAPNSKey(t)
	c, _ := newAPNSClient("KEY", "TEAM", "topic", pemKey)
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
	if got := clip("  여러 줄\n\n댓글  "); got != "여러 줄 댓글" {
		t.Fatalf("공백을 한 칸으로 줄인다: %q", got)
	}
	long := strings.Repeat("가", 200)
	if got := []rune(clip(long)); len(got) != pushBodyMaxRun || got[len(got)-1] != '…' {
		t.Fatalf("길면 잘라서 말줄임표를 붙인다: %d", len(got))
	}
}

func TestValidDeviceToken(t *testing.T) {
	if !validDeviceToken(strings.Repeat("a1", 32)) {
		t.Fatal("64자리 16진수는 받는다")
	}
	for _, bad := range []string{"", "abc", strings.Repeat("z", 64), strings.Repeat("a", 201)} {
		if validDeviceToken(bad) {
			t.Fatalf("받으면 안 된다: %q", bad)
		}
	}
}

func TestEntryNoteBody(t *testing.T) {
	today := time.Date(2026, 11, 30, 0, 0, 0, 0, time.UTC)
	if got := entryNoteBody(today, today); got != "오늘의 일상 기록을 남겼어요" {
		t.Fatal(got)
	}
	if got := entryNoteBody(today.AddDate(0, 0, -3), today); got != "11월 27일 일상 기록을 남겼어요" {
		t.Fatal(got)
	}
}

func TestCleanPushKinds(t *testing.T) {
	got, err := cleanPushKinds([]string{"comment", "poke", "comment"})
	if err != nil || strings.Join(got, ",") != "poke,comment" {
		t.Fatalf("중복을 없애고 정해진 순서로 둔다: %v %v", got, err)
	}
	if got, _ := cleanPushKinds(nil); got == nil || len(got) != 0 {
		t.Fatal("비면 빈 배열이어야 DB에 null이 들어가지 않는다")
	}
	if _, err := cleanPushKinds([]string{"spam"}); err == nil {
		t.Fatal("모르는 종류는 막는다")
	}
}

func TestPokeMessage(t *testing.T) {
	if got := pokeMessage("민지", 1); got != "민지님이 콕 찔렀어요!" {
		t.Fatalf("한 번 찌른 문구가 다르다: %s", got)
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
	if err := json.Unmarshal(pushNote{Body: "민지님이 콕 찔렀어요!"}.payload(), &got); err != nil {
		t.Fatal(err)
	}
	if _, ok := got.Aps.Alert["title"]; ok || got.Aps.Alert["body"] != "민지님이 콕 찔렀어요!" {
		t.Fatalf("제목 없는 알림 모양이 다르다: %v", got.Aps.Alert)
	}
}

func TestAnswerNoteBody(t *testing.T) {
	strp := func(s string) *string { return &s }
	each := questionDetail{questionSummary: questionSummary{Mode: "each"}}
	if got := answerNoteBody(each, nil, strp("비밀 답")); got != "답했어요. 나도 답하면 서로의 답이 열려요" {
		t.Fatalf("각자 답하기는 답을 숨긴다: %s", got)
	}
	each.PartnerAnswered = true
	if got := answerNoteBody(each, nil, strp("비밀 답")); got != "답했어요. 이제 서로의 답이 열렸어요" {
		t.Fatalf("상대가 이미 답했으면 열렸다고 알린다: %s", got)
	}
	together := questionDetail{questionSummary: questionSummary{Mode: "together"}, Options: []questionOption{{ID: "o1", Label: "파스타"}, {ID: "o2", Label: "초밥"}}}
	if got := answerNoteBody(together, strp("o2"), nil); got != "초밥" {
		t.Fatalf("같이 정하기는 고른 선택지를 넣는다: %s", got)
	}
	if got := answerNoteBody(together, nil, strp("  주말에\n바다  ")); got != "주말에 바다" {
		t.Fatalf("서술 답은 한 줄로 줄인다: %s", got)
	}
}

func TestLikeAndDiaryPush(t *testing.T) {
	if got := likeMessage("민지", 12); got != "민지님이 하트를 12개 보냈어요" {
		t.Fatalf("하트 문구: %s", got)
	}
	d, _ := parseDay("2026-12-01")
	if got := diaryPath(d, "partner"); got != "/?day=2026-12-01&side=partner" {
		t.Fatalf("일상 기록 주소: %s", got)
	}
	if got := commentPath(d, "mine", "c1"); got != "/?day=2026-12-01&side=mine&comment=c1" {
		t.Fatalf("댓글 알림 주소: %s", got)
	}
	if _, err := cleanPushKinds([]string{"answer", "like"}); err != nil {
		t.Fatalf("새 알림 종류를 끌 수 있어야 한다: %v", err)
	}
}

func TestCommentSide(t *testing.T) {
	if got := commentSide("partner-id", "me"); got != "mine" {
		t.Fatalf("상대 글에 단 댓글은 받는 사람(글 주인)에게 mine이다: %s", got)
	}
	if got := commentSide("me", "me"); got != "partner" {
		t.Fatalf("내 글에 단 댓글은 받는 사람에게 partner다: %s", got)
	}
}
