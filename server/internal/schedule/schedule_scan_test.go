package schedule

import (
	"context"
	"encoding/base64"
	"encoding/json"
	"io"
	"net/http"
	"net/http/httptest"
	"reflect"
	"strings"
	"testing"
	"time"

	"thread-of-destiny/server/internal/core"
	"thread-of-destiny/server/internal/httpx"
	"thread-of-destiny/server/internal/ratelimit"
)

// http.DetectContentType이 PNG로 알아보는 첫머리
var testPNG = base64.StdEncoding.EncodeToString([]byte("\x89PNG\r\n\x1a\n0000"))

func withPremiumLevel(t *testing.T, a *Service, u core.User, level core.PremiumLevel) core.User {
	t.Helper()
	if _, err := a.DB.Exec(context.Background(), `update users set premium_level = $2, premium_since = now() where id = $1`, u.ID, string(level)); err != nil {
		t.Fatal(err)
	}
	u, err := a.GetUser(context.Background(), u.ID)
	if err != nil {
		t.Fatal(err)
	}
	return u
}

// fakeOpenAI는 받은 요청을 모아 두고 reply가 정한 상태와 본문으로 답한다.
type fakeOpenAI struct {
	status int
	body   string
	// 받은 요청의 본문과 Authorization 헤더
	requests []map[string]any
	auth     string
}

func withFakeOpenAI(t *testing.T, a *Service) *fakeOpenAI {
	t.Helper()
	fake := &fakeOpenAI{status: http.StatusOK}
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Path != "/v1/responses" {
			http.NotFound(w, r)
			return
		}
		raw, _ := io.ReadAll(r.Body)
		var body map[string]any
		if err := json.Unmarshal(raw, &body); err != nil {
			t.Errorf("OpenAI에 보낸 본문이 JSON이 아니다: %v", err)
		}
		fake.requests, fake.auth = append(fake.requests, body), r.Header.Get("Authorization")
		w.WriteHeader(fake.status)
		_, _ = w.Write([]byte(fake.body))
	}))
	t.Cleanup(srv.Close)
	a.Cfg.OpenAIAPIKey, a.OpenAIBase = "sk-test", srv.URL
	return fake
}

// replyWith는 Responses API가 scanSchema대로 쓴 글을 돌려줄 때의 본문이다.
func replyWith(t *testing.T, text string) string {
	t.Helper()
	body, err := json.Marshal(map[string]any{
		"status": "completed",
		"usage":  map[string]int{"input_tokens": 10, "output_tokens": 20},
		"output": []map[string]any{
			{"type": "reasoning"},
			{"type": "message", "content": []map[string]string{{"type": "output_text", "text": text}}},
		},
	})
	if err != nil {
		t.Fatal(err)
	}
	return string(body)
}

func scanRequest(t *testing.T, a *Service, u core.User, body string) (int, scanResult, string) {
	t.Helper()
	r := httptest.NewRequest(http.MethodPost, "/api/schedules/scan", strings.NewReader(body))
	r = r.WithContext(context.WithValue(r.Context(), core.CtxKey{}, u))
	rec := httptest.NewRecorder()
	httpx.Handler(a.HandleScanSchedules).ServeHTTP(rec, r)
	var result scanResult
	var failed struct {
		Error string `json:"error"`
	}
	if rec.Code == http.StatusOK {
		if err := json.Unmarshal(rec.Body.Bytes(), &result); err != nil {
			t.Fatal(err)
		}
	} else {
		_ = json.Unmarshal(rec.Body.Bytes(), &failed)
	}
	return rec.Code, result, failed.Error
}

func TestScanResultOf(t *testing.T) {
	var reply scanReply
	if err := json.Unmarshal([]byte(`{"kind":"schedules","questions":[],"owner":"partner","message":" 휴무 2개를 읽었어요 ","schedules":[
		{"title":"수업","startsOn":"2099-01-07","endsOn":"2099-01-07","startTime":"19:00","endTime":"20:00","memo":"","repeat":{"unit":"week","weekdays":[1],"until":null}},
		{"title":"도윤 휴무","startsOn":"2099-01-02","endsOn":"2099-01-02","startTime":null,"endTime":null,"memo":"(연차)","repeat":null},
		{"title":"근무","startsOn":"2099-01-02","endsOn":"2099-01-02","startTime":"11:00","endTime":"08:00","memo":"","repeat":null},
		{"title":"`+strings.Repeat("가", 60)+`","startsOn":"2099-01-01","endsOn":"","startTime":"09:00","endTime":null,"memo":"","repeat":null},
		{"title":"날짜가 틀린 일정","startsOn":"1월 3일","endsOn":"","startTime":null,"endTime":null,"memo":"","repeat":null}
	]}`), &reply); err != nil {
		t.Fatal(err)
	}
	got := scanResultOf(reply)
	want := []scanDraft{
		{Title: strings.Repeat("가", 50), StartsOn: "2099-01-01", EndsOn: "2099-01-01", StartTime: "09:00"},
		{Title: "도윤 휴무", StartsOn: "2099-01-02", EndsOn: "2099-01-02", Memo: "(연차)"},
		// 2099-01-07은 수요일이라 첫 회차의 요일이 반복 요일에 들어간다.
		{Title: "수업", StartsOn: "2099-01-07", EndsOn: "2099-01-07", StartTime: "19:00", EndTime: "20:00", Repeat: &repeatInput{Unit: "week", Weekdays: []int{1, 3}}},
	}
	if got.Kind != scanKindDrafts || got.Owner != ownerPartner || got.Dropped != 2 || got.Message != "휴무 2개를 읽었어요" || !reflect.DeepEqual(got.Drafts, want) {
		t.Fatalf("규칙에 맞는 초안만 날짜순으로 남겨야 한다: %+v", got)
	}

	none := scanResultOf(scanReply{Kind: "schedules", Owner: "someone", Schedules: reply.Schedules[2:3]})
	if none.Kind != scanKindNone || none.Owner != ownerMine || none.Dropped != 1 || none.Message == "" || none.Drafts == nil || none.Questions == nil {
		t.Fatalf("남은 초안이 없으면 넣을 일정이 없다고 답해야 한다: %+v", none)
	}

	asked := scanResultOf(scanReply{Kind: "questions", Message: "누구인지 알려 주세요", Questions: []scanQuestion{
		{Text: " 누구의 휴무인가요? ", Options: []string{"김하늘", " 김하늘 ", "", "이바다"}},
		{Text: ""},
		{Text: "둘"}, {Text: "셋"}, {Text: "넷"},
	}})
	wantQuestions := []scanQuestion{{Text: "누구의 휴무인가요?", Options: []string{"김하늘", "이바다"}}, {Text: "둘", Options: []string{}}, {Text: "셋", Options: []string{}}}
	if asked.Kind != scanKindQuestions || !reflect.DeepEqual(asked.Questions, wantQuestions) {
		t.Fatalf("질문은 셋까지, 선택지는 겹치지 않게 다듬어야 한다: %+v", asked)
	}
}

func TestScanPrompt(t *testing.T) {
	got := scanPrompt(mustDay(t, "2026-12-30"), "도윤", "도윤", "", nil)
	if want := "오늘: 2026-12-30 (수요일), 한국 시간\n요청한 사람의 닉네임: 도윤\n상대의 닉네임: 도윤\n요청 글: (없음)\n"; got != want {
		t.Fatalf("got %q, want %q", got, want)
	}
	answers := make([]scanAnswer, scanAskUntil-1)
	for i := range answers {
		answers[i] = scanAnswer{Question: "누구인가요?", Answer: "김하늘"}
	}
	got = scanPrompt(mustDay(t, "2026-12-30"), "도윤", "", "휴무 넣어 줘", answers)
	if !strings.Contains(got, "요청 글: 휴무 넣어 줘\n") || !strings.Contains(got, "- 질문: 누구인가요?\n  답: 김하늘\n") || strings.Contains(got, "상대의 닉네임") || strings.Contains(got, "더 묻지 말고") {
		t.Fatalf("받은 답을 넣고, 질문할 차례가 남았으면 막지 않아야 한다: %q", got)
	}
	if got = scanPrompt(mustDay(t, "2026-12-30"), "도윤", "", "", append(answers, answers[0])); !strings.Contains(got, "더 묻지 말고") {
		t.Fatalf("답을 넉넉히 받은 뒤에는 더 묻지 않게 해야 한다: %q", got)
	}
}

func TestScanImageURL(t *testing.T) {
	if got, err := scanImageURL(testPNG); err != nil || got != "data:image/png;base64,"+testPNG {
		t.Fatalf("PNG는 data URL로 바꿔야 한다: %q %v", got, err)
	}
	for name, encoded := range map[string]string{
		"빈 값":          "",
		"base64가 아닌 글": "사진",
		"사진이 아닌 파일":    base64.StdEncoding.EncodeToString([]byte("<html><script>alert(1)</script>")),
		"너무 큰 사진":      base64.StdEncoding.EncodeToString(append([]byte("\x89PNG\r\n\x1a\n"), make([]byte, scanImageMaxBytes)...)),
	} {
		if _, err := scanImageURL(encoded); err == nil {
			t.Fatalf("%s: 받지 않아야 한다", name)
		}
	}
}

func TestHandleScanSchedules(t *testing.T) {
	a := newDBApp(t)
	me, partner := newTestCouple(t, a)
	if _, err := a.DB.Exec(context.Background(), `update users set nickname = '도윤' where id = $1`, partner.ID); err != nil {
		t.Fatal(err)
	}
	body := `{"image":"` + testPNG + `","script":"도윤 휴무 넣어 줘","answers":[{"question":"누구인가요?","answer":"김하늘"}]}`

	if code, _, _ := scanRequest(t, a, me, body); code != http.StatusForbidden {
		t.Fatalf("슈퍼 프리미엄이 아니면 403이어야 한다: %d", code)
	}
	me = withPremiumLevel(t, a, me, core.LevelSuper)
	if code, _, _ := scanRequest(t, a, me, body); code != http.StatusServiceUnavailable {
		t.Fatalf("키가 없으면 503이어야 한다: %d", code)
	}

	fake := withFakeOpenAI(t, a)
	fake.body = replyWith(t, `{"kind":"schedules","questions":[],"owner":"partner","message":"휴무 1개를 읽었어요","schedules":[
		{"title":"도윤 휴무","startsOn":"2099-01-02","endsOn":"2099-01-02","startTime":null,"endTime":null,"memo":"","repeat":null}]}`)
	code, got, _ := scanRequest(t, a, me, body)
	if code != http.StatusOK || got.Kind != scanKindDrafts || got.Owner != ownerPartner || len(got.Drafts) != 1 || got.Drafts[0].Title != "도윤 휴무" {
		t.Fatalf("읽어 낸 초안을 돌려줘야 한다: %d %+v", code, got)
	}
	sent := fake.requests[0]
	content := sent["input"].([]any)[0].(map[string]any)["content"].([]any)
	prompt, image := content[0].(map[string]any)["text"].(string), content[1].(map[string]any)["image_url"]
	if fake.auth != "Bearer sk-test" || sent["model"] != scanDefaultModel || sent["store"] != false || image != "data:image/png;base64,"+testPNG {
		t.Fatalf("키와 기본 모델로 사진을 보내고 보관을 꺼야 한다: %q %v %v", fake.auth, sent["model"], sent["store"])
	}
	for _, want := range []string{"요청한 사람의 닉네임: 테스트", "상대의 닉네임: 도윤", "요청 글: 도윤 휴무 넣어 줘", "답: 김하늘"} {
		if !strings.Contains(prompt, want) {
			t.Fatalf("사진과 함께 보내는 글에 %q가 있어야 한다: %q", want, prompt)
		}
	}
	var n int
	if err := a.DB.QueryRow(context.Background(), `select count(*) from schedules`).Scan(&n); err != nil || n != 0 {
		t.Fatalf("읽기만 하고 일정을 넣지 않아야 한다: %d %v", n, err)
	}

	a.Cfg.OpenAIModel = "gpt-test"
	if scanRequest(t, a, me, body); fake.requests[1]["model"] != "gpt-test" {
		t.Fatalf("OPENAI_MODEL로 정한 모델을 써야 한다: %v", fake.requests[1]["model"])
	}

	if code, _, _ := scanRequest(t, a, me, `{"image":"aGVsbG8="}`); code != http.StatusBadRequest || len(fake.requests) != 2 {
		t.Fatalf("사진이 아니면 OpenAI에 보내지 않고 400이어야 한다: %d", code)
	}

	asking := replyWith(t, `{"kind":"questions","questions":[{"text":"누구인가요?","options":["김하늘","이바다"]}],"owner":"mine","message":"","schedules":[]}`)
	fake.body = asking
	if code, got, _ := scanRequest(t, a, me, body); code != http.StatusOK || got.Kind != scanKindQuestions || len(got.Questions) != 1 {
		t.Fatalf("질문을 돌려줘야 한다: %d %+v", code, got)
	}
	many := `{"image":"` + testPNG + `","answers":[` + strings.TrimSuffix(strings.Repeat(`{"question":"누구인가요?","answer":"모름"},`, scanAnswersMax), ",") + `]}`
	if code, _, message := scanRequest(t, a, me, many); code != http.StatusUnprocessableEntity || message == "" {
		t.Fatalf("답을 넉넉히 받은 뒤에도 물으면 422로 끝내야 한다: %d %q", code, message)
	}
	tooMany := strings.Replace(many, `"answers":[`, `"answers":[{"question":"누구인가요?","answer":"모름"},`, 1)
	if code, _, _ := scanRequest(t, a, me, tooMany); code != http.StatusBadRequest {
		t.Fatalf("받을 수 있는 답보다 많으면 400이어야 한다: %d", code)
	}

	fake.body = `{"status":"completed","output":[{"type":"message","content":[{"type":"refusal","refusal":"no"}]}]}`
	if code, _, _ := scanRequest(t, a, me, body); code != http.StatusUnprocessableEntity {
		t.Fatalf("OpenAI가 거절하면 422여야 한다: %d", code)
	}
	fake.status, fake.body = http.StatusTooManyRequests, `{"error":{"message":"Rate limit reached"}}`
	if code, _, message := scanRequest(t, a, me, body); code != http.StatusBadGateway || strings.Contains(message, "Rate limit") {
		t.Fatalf("OpenAI가 실패하면 원문을 숨기고 502여야 한다: %d %q", code, message)
	}

	a.ScanLimiter = ratelimit.New(1, time.Hour)
	fake.status, fake.body = http.StatusOK, asking
	if code, _, _ := scanRequest(t, a, me, body); code != http.StatusOK {
		t.Fatalf("한도 안에서는 읽어야 한다: %d", code)
	}
	if code, _, _ := scanRequest(t, a, me, body); code != http.StatusTooManyRequests {
		t.Fatalf("한도를 넘으면 429여야 한다: %d", code)
	}
}

func batchRequest(t *testing.T, a *Service, u core.User, body string) (int, []Schedule) {
	t.Helper()
	r := httptest.NewRequest(http.MethodPost, "/api/schedules/batch", strings.NewReader(body))
	r = r.WithContext(context.WithValue(r.Context(), core.CtxKey{}, u))
	rec := httptest.NewRecorder()
	httpx.Handler(a.HandleCreateSchedules).ServeHTTP(rec, r)
	var got struct {
		Schedules []Schedule `json:"schedules"`
	}
	if rec.Code == http.StatusCreated {
		if err := json.Unmarshal(rec.Body.Bytes(), &got); err != nil {
			t.Fatal(err)
		}
	}
	return rec.Code, got.Schedules
}

func TestCreateSchedulesBatch(t *testing.T) {
	a := newDBApp(t)
	me, partner := newTestCouple(t, a)
	if _, err := a.DB.Exec(context.Background(), `update users set nickname = '도윤' where id = $1`, partner.ID); err != nil {
		t.Fatal(err)
	}
	off := func(day, more string) string {
		return `{"title":"도윤 휴무","startsOn":"` + day + `","ownerId":"` + partner.ID + `"` + more + `}`
	}
	count := func() (n int) {
		t.Helper()
		if err := a.DB.QueryRow(context.Background(), `select count(*) from schedules`).Scan(&n); err != nil {
			t.Fatal(err)
		}
		return n
	}
	three := `{"schedules":[` + off("2099-01-08", "") + `,` + off("2099-01-02", "") + `,` + off("2099-01-13", "") + `]}`

	if code, _ := batchRequest(t, a, me, three); code != http.StatusForbidden {
		t.Fatalf("슈퍼 프리미엄이 아니면 403이어야 한다: %d", code)
	}
	me = withPremiumLevel(t, a, me, core.LevelSuper)

	if code, _ := batchRequest(t, a, me, `{"schedules":[`+off("2099-01-02", "")+`,`+off("2099-01-03", `,"endTime":"10:00"`)+`]}`); code != http.StatusBadRequest || count() != 0 {
		t.Fatalf("하나라도 규칙에 맞지 않으면 아무것도 넣지 않아야 한다: %d, %d건", code, count())
	}
	if code, _ := batchRequest(t, a, me, `{"schedules":[]}`); code != http.StatusBadRequest {
		t.Fatalf("빈 목록은 400이어야 한다: %d", code)
	}
	tooMany := `{"schedules":[` + strings.TrimSuffix(strings.Repeat(off("2099-01-02", "")+",", scheduleBatchMax+1), ",") + `]}`
	if code, _ := batchRequest(t, a, me, tooMany); code != http.StatusBadRequest || count() != 0 {
		t.Fatalf("한 번에 넣을 수 있는 수를 넘으면 400이어야 한다: %d", code)
	}

	code, list := batchRequest(t, a, me, three)
	if code != http.StatusCreated || len(list) != 3 || count() != 3 {
		t.Fatalf("세 건을 모두 넣어야 한다: %d %+v", code, list)
	}
	for _, s := range list {
		if s.AuthorID != partner.ID || s.RegisteredBy == nil || *s.RegisteredBy != me.ID {
			t.Fatalf("상대의 일정으로 넣고 등록한 사람을 남겨야 한다: %+v", s)
		}
	}
	if got := scheduleNotes(t, a, partner); len(got) != 1 || got[0] != "테스트님이 도윤님의 일정 3개를 등록했어요: 1월 2일 도윤 휴무 외 2개" {
		t.Fatalf("알림은 가장 이른 일정을 앞세워 하나만 가야 한다: %v", got)
	}

	if code, _ := batchRequest(t, a, me, `{"schedules":[{"title":"데이트","startsOn":"2099-02-01","together":true}]}`); code != http.StatusCreated {
		t.Fatalf("한 건도 넣을 수 있어야 한다: %d", code)
	}
	if got := scheduleNotes(t, a, partner); len(got) != 2 || got[1] != "테스트님이 등록한 함께하는 일정: 2월 1일 데이트" {
		t.Fatalf("한 건이면 일정 하나를 등록했을 때와 같은 알림이어야 한다: %v", got)
	}
	mixed := `{"schedules":[{"title":"데이트","startsOn":"2099-03-01","together":true},{"title":"야근","startsOn":"2099-03-02"}]}`
	if code, _ := batchRequest(t, a, me, mixed); code != http.StatusCreated {
		t.Fatalf("주인이 섞여도 넣을 수 있어야 한다: %d", code)
	}
	if got := scheduleNotes(t, a, partner); len(got) != 3 || got[2] != "테스트님이 일정 2개를 등록했어요: 3월 1일 데이트 외 1개" {
		t.Fatalf("주인이 섞이면 누구의 일정인지 쓰지 않아야 한다: %v", got)
	}
}
