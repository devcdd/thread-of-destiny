package schedule

import (
	"bytes"
	"context"
	"encoding/base64"
	"encoding/json"
	"errors"
	"fmt"
	"log"
	"net/http"
	"slices"
	"sort"
	"strings"
	"time"
	"unicode/utf8"

	"github.com/jackc/pgx/v5"

	"thread-of-destiny/server/internal/core"
	"thread-of-destiny/server/internal/httpx"
)

// 사진으로 일정 등록. 슈퍼 프리미엄이 올린 사진과 요청 글을 OpenAI에 보내 일정 초안을 받는다.
// 사진, 요청 글, 초안은 저장하지도 로그에 남기지도 않는다. 확실하지 않은 것은 AI가 선택지를 붙여 되묻고,
// 서버는 묻고 답한 것을 기억하지 않아서 화면이 사진과 함께 매번 다시 보낸다.

const (
	openAIBase = "https://api.openai.com"
	// 여덟 명짜리 근무표로 재 보니 luna 계열은 가끔 옆 열이나 옆 줄을 읽어 와서 기본값으로 쓰지 않는다.
	scanDefaultModel = "gpt-6.2-sol"
	// iOS 웹뷰는 답이 60초 동안 오지 않으면 요청을 끊어서 그 전에 실패로 답한다.
	scanTimeout = 50 * time.Second
	// 초안 100개와 표를 읽는 추론이 들어갈 만큼만 둔다.
	scanMaxOutputTokens = 16000

	scanImageMaxBytes = 6 << 20
	// base64는 원본의 4/3이고 요청 글과 답이 더 붙는다.
	scanBodyMaxBytes   = scanImageMaxBytes/3*4 + 64<<10
	scanScriptMaxRunes = 500
	scanTextMaxRunes   = 200
	// 한 번에 묻는 질문의 수
	scanQuestionsMax = 3
	scanOptionsMax   = 10
	// 답을 이만큼 받았으면 더 묻지 않게 한다. 그래도 물으면 요청 글을 고쳐 다시 하게 한다.
	scanAskUntil = 5
	// 마지막으로 물을 수 있을 때 질문을 가득 받으면 답이 이만큼 온다.
	scanAnswersMax      = scanAskUntil - 1 + scanQuestionsMax
	scanDraftsMax       = 100
	scanMessageMaxRunes = 300

	// 화면에 보내는 scanResult.Kind
	scanKindQuestions = "questions"
	scanKindDrafts    = "drafts"
	scanKindNone      = "none"

	ownerMine     = "mine"
	ownerPartner  = "partner"
	ownerTogether = "together"
)

var (
	errSuperOnly   = httpx.Error(http.StatusForbidden, "슈퍼 프리미엄에서만 쓸 수 있어요")
	errScanRefused = errors.New("openai refused")
	// a.HTTPClient는 10초에 끊어서 따로 둔다. 시간은 요청의 컨텍스트로 잰다.
	scanHTTPClient = &http.Client{}
)

const scanInstructions = `너는 커플 캘린더 앱 "운명의 실"에서 사진을 읽어 캘린더에 넣을 일정을 뽑아 주는 도우미다. 사용자가 올린 사진(근무표, 시간표, 공지, 예매 내역, 손으로 쓴 메모 등)과 요청 글을 보고 일정을 만든다.

답은 셋 가운데 하나다.
- kind "questions": 일정을 정하는 데 꼭 필요한데 사진과 요청 글, 앞서 받은 답으로는 알 수 없는 것이 있을 때. questions를 채우고 schedules는 비운다.
- kind "schedules": 넣을 일정이 정해졌을 때. schedules를 채우고 questions는 비운다.
- kind "none": 사진에 일정으로 넣을 것이 없을 때. 둘 다 비우고 message에 이유를 쓴다.

물어야 할 때
- 추측으로 메우지 않는다. 표에 여러 사람이 있는데 요청 글에 나온 이름이나 별명이 그 가운데 누구인지 사진으로 알 수 없으면 반드시 묻는다. 닉네임이 표의 이름과 글자가 그대로 같을 때만 같은 사람으로 본다.
- 몇 년 몇 월인지는 묻기 전에 사진의 제목, 날짜와 요일의 짝에서 스스로 찾는다. 사진에 없으면 오늘과 가장 가까운 앞날로 정하고, 그래도 둘 이상으로 갈릴 때만 묻는다.
- 요청 글이 없거나 모자라서 무엇을 넣을지(표의 누구 것인지, 근무인지 휴무인지 등)가 하나로 정해지지 않으면 묻는다. 예매 내역이나 초대장처럼 사진이 가리키는 일정이 뚜렷하면 묻지 않고 만든다.
- 한 번에 3개까지만, 서로 겹치지 않게 묻는다. 질문마다 options에 사진에서 읽은 선택지를 2개에서 10개까지 넣는다. 표의 사람을 묻는다면 표에 있는 사람을 빠짐없이 넣는다. 화면이 직접 적는 칸을 따로 두니 "기타" 같은 선택지는 넣지 않는다.
- 이미 답을 받은 것은 다시 묻지 않는다.

일정을 만드는 규칙
- title: 50자까지. 요청 글이 이름을 정했으면 그대로 쓴다. 아니면 사진의 내용으로 짧게 짓는다.
- startsOn, endsOn: YYYY-MM-DD. 하루짜리는 둘이 같다.
- startTime, endTime: 24시간제 HH:MM. 시각이 없거나 종일이면 둘 다 null이다. endTime만 있을 수는 없다. 같은 날이면 endTime이 startTime보다 늦어야 하고, 자정을 넘기면 endsOn을 다음 날로 둔다.
- 근무표의 "11-8", "9-6", "10-7" 같은 근무 시간은 앞은 오전, 뒤는 오후로 읽는다(11-8은 11:00부터 20:00까지). "11:30-20:30"처럼 적힌 것은 그대로 읽는다.
- 표에 날마다 따로 적힌 것은 하루짜리 일정으로 하나씩 만든다. 날이 이어져도 사용자가 묶어 달라고 하지 않았으면 묶지 않는다.
- 표의 칸은 그 줄의 날짜와 그 열의 사람을 정확히 따라가서 읽는다. 사람을 정했으면 그 열만 첫날부터 마지막 날까지 한 줄씩 차례로 확인하고, 옆 열이나 윗줄 아랫줄의 값을 가져오지 않는다. 글자색이 달라도 같은 글자면 같은 뜻으로 읽는다.
- "(연차)", "(반차)", "교육"처럼 칸에 붙은 표시는 요청한 것에 드는지 따져서 넣고, 넣었으면 memo에 그 표시를 적는다. 드는지 애매하면 묻는다.
- repeat: 매주 같은 요일의 수업처럼 규칙이 있는 반복에만 쓴다. unit은 day, week, month, year 가운데 하나다. week면 weekdays에 요일을 넣는다(0이 일요일, 6이 토요일). 다른 unit이면 weekdays는 빈 배열이다. startsOn은 실제로 일정이 있는 첫날이어야 하고, week면 weekdays에 든 요일이어야 한다. until은 반복이 끝나는 날이고 끝이 없으면 null이다. 날짜가 규칙 없이 흩어져 있으면 반복으로 묶지 말고 하나씩 만든다.
- memo: 사진에 있는 덧붙일 내용(장소, 준비물, 칸의 표시)만 짧게 쓴다. 없으면 빈 문자열이다.
- schedules는 날짜순으로 100개까지다.
- owner: 누구의 일정인지다. 요청한 사람의 것이면 "mine", 상대의 것이면 "partner", 둘이 함께하는 것이면 "together"다. 알 수 없으면 "mine"으로 둔다.

message는 사용자에게 보여 줄 한두 문장이고 해요체로 쓴다. schedules일 때는 무엇을 읽어 몇 개를 만들었는지 쓰고, 스스로 정한 것(연도와 달, 애매하게 읽힌 칸)이 있으면 같이 적는다. questions일 때는 왜 묻는지 짧게 쓴다.`

// OpenAI의 strict 스키마는 모든 키를 required에 넣고, 없을 수 있는 값은 type에 null을 같이 적는다.
const scanSchema = `{
  "type": "object",
  "additionalProperties": false,
  "required": ["kind", "questions", "owner", "schedules", "message"],
  "properties": {
    "kind": {"type": "string", "enum": ["questions", "schedules", "none"]},
    "questions": {
      "type": "array",
      "items": {
        "type": "object",
        "additionalProperties": false,
        "required": ["text", "options"],
        "properties": {"text": {"type": "string"}, "options": {"type": "array", "items": {"type": "string"}}}
      }
    },
    "owner": {"type": "string", "enum": ["mine", "partner", "together"]},
    "schedules": {
      "type": "array",
      "items": {
        "type": "object",
        "additionalProperties": false,
        "required": ["title", "startsOn", "endsOn", "startTime", "endTime", "memo", "repeat"],
        "properties": {
          "title": {"type": "string"},
          "startsOn": {"type": "string"},
          "endsOn": {"type": "string"},
          "startTime": {"type": ["string", "null"]},
          "endTime": {"type": ["string", "null"]},
          "memo": {"type": "string"},
          "repeat": {
            "anyOf": [
              {"type": "null"},
              {
                "type": "object",
                "additionalProperties": false,
                "required": ["unit", "weekdays", "until"],
                "properties": {
                  "unit": {"type": "string", "enum": ["day", "week", "month", "year"]},
                  "weekdays": {"type": "array", "items": {"type": "integer"}},
                  "until": {"type": ["string", "null"]}
                }
              }
            ]
          }
        }
      }
    },
    "message": {"type": "string"}
  }
}`

type scanInput struct {
	// base64로 적은 JPEG, PNG, WebP 한 장
	Image string `json:"image"`
	// 무엇을 어떻게 넣을지 적은 글. 비워도 된다.
	Script string `json:"script"`
	// 앞서 받은 질문과 고른 답
	Answers []scanAnswer `json:"answers"`
}

type scanAnswer struct {
	Question string `json:"question"`
	Answer   string `json:"answer"`
}

type scanQuestion struct {
	Text string `json:"text"`
	// 사진에서 읽은 선택지. 화면은 여기에 직접 적는 칸을 더한다.
	Options []string `json:"options"`
}

// scanDraft는 사진에서 읽은 일정 하나다. 화면이 미리 보여 주고, 고른 것만 POST /api/schedules/batch나 휴대폰 캘린더로 보낸다.
type scanDraft struct {
	Title    string `json:"title"`
	StartsOn string `json:"startsOn"`
	EndsOn   string `json:"endsOn"`
	// 종일이면 둘 다 빈 글자다.
	StartTime string       `json:"startTime"`
	EndTime   string       `json:"endTime"`
	Memo      string       `json:"memo"`
	Repeat    *repeatInput `json:"repeat"`
}

type scanResult struct {
	// questions면 답을 받아 다시 보내야 하고, drafts면 미리 보여 줄 초안이 있고, none이면 넣을 일정이 없다.
	Kind      string         `json:"kind"`
	Message   string         `json:"message"`
	Questions []scanQuestion `json:"questions"`
	// AI가 짐작한 주인. mine, partner, together 가운데 하나이고 화면이 캘린더를 미리 골라 두는 데 쓴다.
	Owner  string      `json:"owner"`
	Drafts []scanDraft `json:"drafts"`
	// 날짜나 시각이 일정 규칙에 맞지 않아 뺀 초안의 수
	Dropped int `json:"dropped"`
}

// scanReply는 scanSchema대로 받은 AI의 답이다.
type scanReply struct {
	Kind      string         `json:"kind"`
	Questions []scanQuestion `json:"questions"`
	Owner     string         `json:"owner"`
	Schedules []struct {
		Title     string       `json:"title"`
		StartsOn  string       `json:"startsOn"`
		EndsOn    string       `json:"endsOn"`
		StartTime *string      `json:"startTime"`
		EndTime   *string      `json:"endTime"`
		Memo      string       `json:"memo"`
		Repeat    *repeatInput `json:"repeat"`
	} `json:"schedules"`
	Message string `json:"message"`
}

func requireSuper(r *http.Request) error {
	if !core.CurrentUser(r).PremiumLevel.AtLeast(core.LevelSuper) {
		return errSuperOnly
	}
	return nil
}

// clipRunes는 AI가 길이를 넘겨 쓴 글을 잘라 낸다. 사람이 쓴 글은 자르지 않고 limitRunes로 돌려보낸다.
func clipRunes(s string, maxRunes int) string {
	s = strings.TrimSpace(stripControl(s))
	if utf8.RuneCountInString(s) <= maxRunes {
		return s
	}
	return strings.TrimSpace(string([]rune(s)[:maxRunes]))
}

// scanImageURL은 사진이 받을 수 있는 형식과 크기인지 보고 OpenAI에 넘길 data URL로 바꾼다.
func scanImageURL(encoded string) (string, error) {
	raw, err := base64.StdEncoding.DecodeString(encoded)
	if err != nil || len(raw) == 0 {
		return "", errors.New("사진을 골라 주세요")
	}
	if len(raw) > scanImageMaxBytes {
		return "", errors.New("사진이 너무 커요. 더 작은 사진으로 해 주세요")
	}
	mime := http.DetectContentType(raw)
	if !slices.Contains([]string{"image/jpeg", "image/png", "image/webp"}, mime) {
		return "", errors.New("JPEG, PNG, WebP 사진만 읽을 수 있어요")
	}
	return "data:" + mime + ";base64," + encoded, nil
}

func cleanScanAnswers(in []scanAnswer) ([]scanAnswer, error) {
	if len(in) > scanAnswersMax {
		return nil, errors.New("답이 너무 많아요. 처음부터 다시 해 주세요")
	}
	answers := make([]scanAnswer, 0, len(in))
	for _, each := range in {
		question, answer := clipRunes(each.Question, scanTextMaxRunes), clipRunes(each.Answer, scanTextMaxRunes)
		if question == "" || answer == "" {
			return nil, errors.New("질문마다 답을 골라 주세요")
		}
		answers = append(answers, scanAnswer{Question: question, Answer: answer})
	}
	return answers, nil
}

// scanPrompt는 사진과 함께 보내는 글이다. 몇 월인지와 누구의 일정인지를 AI가 스스로 정할 수 있게 오늘 날짜와 두 사람의 닉네임을 넣는다.
func scanPrompt(today core.Day, nickname, partnerName, script string, answers []scanAnswer) string {
	var b strings.Builder
	fmt.Fprintf(&b, "오늘: %s (%s요일), 한국 시간\n", core.FormatDay(today), weekdayNames[today.Weekday()])
	fmt.Fprintf(&b, "요청한 사람의 닉네임: %s\n", nickname)
	if partnerName != "" {
		fmt.Fprintf(&b, "상대의 닉네임: %s\n", partnerName)
	}
	if script == "" {
		script = "(없음)"
	}
	fmt.Fprintf(&b, "요청 글: %s\n", script)
	if len(answers) > 0 {
		b.WriteString("\n앞서 묻고 받은 답:\n")
		for _, each := range answers {
			fmt.Fprintf(&b, "- 질문: %s\n  답: %s\n", each.Question, each.Answer)
		}
	}
	if len(answers) >= scanAskUntil {
		b.WriteString("\n이제 더 묻지 말고 지금까지 아는 것으로 schedules나 none으로 답한다. 스스로 정한 것은 message에 적는다.\n")
	}
	return b.String()
}

type openAIResponse struct {
	Error *struct {
		Message string `json:"message"`
	} `json:"error"`
	Status string `json:"status"`
	Usage  struct {
		InputTokens  int `json:"input_tokens"`
		OutputTokens int `json:"output_tokens"`
	} `json:"usage"`
	Output []struct {
		Content []struct {
			Type    string `json:"type"`
			Text    string `json:"text"`
			Refusal string `json:"refusal"`
		} `json:"content"`
	} `json:"output"`
}

// askScan은 사진과 글을 OpenAI Responses API에 보내고 scanSchema대로 받은 답을 푼다.
func (a *Service) askScan(ctx context.Context, prompt, imageURL string) (scanReply, error) {
	var reply scanReply
	model := a.Cfg.OpenAIModel
	if model == "" {
		model = scanDefaultModel
	}
	body, err := json.Marshal(map[string]any{
		"model":        model,
		"instructions": scanInstructions,
		"input": []map[string]any{{"role": "user", "content": []map[string]any{
			{"type": "input_text", "text": prompt},
			{"type": "input_image", "image_url": imageURL, "detail": "high"},
		}}},
		"text": map[string]any{"format": map[string]any{"type": "json_schema", "name": "schedule_scan", "strict": true, "schema": json.RawMessage(scanSchema)}},
		// OpenAI가 사진과 답을 보관해 두지 않게 한다.
		"store":             false,
		"max_output_tokens": scanMaxOutputTokens,
	})
	if err != nil {
		return reply, err
	}
	base := a.OpenAIBase
	if base == "" {
		base = openAIBase
	}
	req, err := http.NewRequestWithContext(ctx, http.MethodPost, base+"/v1/responses", bytes.NewReader(body))
	if err != nil {
		return reply, err
	}
	req.Header.Set("Authorization", "Bearer "+a.Cfg.OpenAIAPIKey)
	req.Header.Set("Content-Type", "application/json")
	started := time.Now()
	res, err := scanHTTPClient.Do(req)
	if err != nil {
		return reply, err
	}
	defer res.Body.Close()
	var out openAIResponse
	if err := json.NewDecoder(res.Body).Decode(&out); err != nil {
		return reply, fmt.Errorf("openai: %d %w", res.StatusCode, err)
	}
	if res.StatusCode != http.StatusOK {
		message := ""
		if out.Error != nil {
			message = out.Error.Message
		}
		return reply, fmt.Errorf("openai: %d %s", res.StatusCode, message)
	}
	var text string
	for _, item := range out.Output {
		for _, part := range item.Content {
			switch part.Type {
			case "refusal":
				return reply, errScanRefused
			case "output_text":
				text = part.Text
			}
		}
	}
	// 쓴 토큰만 남긴다. 사진과 글, 읽어 낸 일정은 남기지 않는다.
	log.Printf("schedule scan: model=%s status=%s in=%d out=%d took=%s", model, out.Status, out.Usage.InputTokens, out.Usage.OutputTokens, time.Since(started).Round(100*time.Millisecond))
	if out.Status != "completed" || text == "" {
		return reply, fmt.Errorf("openai: %s 상태로 끝났습니다", out.Status)
	}
	if err := json.Unmarshal([]byte(text), &reply); err != nil {
		return reply, fmt.Errorf("openai: %w", err)
	}
	return reply, nil
}

func cleanScanQuestions(in []scanQuestion) []scanQuestion {
	questions := []scanQuestion{}
	for _, each := range in {
		text := clipRunes(each.Text, scanTextMaxRunes)
		if text == "" || len(questions) == scanQuestionsMax {
			continue
		}
		options := []string{}
		for _, option := range each.Options {
			option = clipRunes(option, scanTextMaxRunes)
			if option != "" && !slices.Contains(options, option) && len(options) < scanOptionsMax {
				options = append(options, option)
			}
		}
		questions = append(questions, scanQuestion{Text: text, Options: options})
	}
	return questions
}

// scanResultOf는 AI의 답을 화면에 보낼 꼴로 다듬는다. 초안은 사람이 넣은 일정과 같은 규칙(cleanSchedule)으로 보고, 맞지 않는 것은 뺀다.
func scanResultOf(reply scanReply) scanResult {
	result := scanResult{Kind: scanKindNone, Message: clipRunes(reply.Message, scanMessageMaxRunes), Questions: []scanQuestion{}, Owner: ownerMine, Drafts: []scanDraft{}}
	if slices.Contains([]string{ownerPartner, ownerTogether}, reply.Owner) {
		result.Owner = reply.Owner
	}
	if reply.Kind == "questions" {
		if result.Questions = cleanScanQuestions(reply.Questions); len(result.Questions) > 0 {
			result.Kind = scanKindQuestions
			return result
		}
	}
	type timed struct {
		draft scanDraft
		start core.Day
	}
	var kept []timed
	for _, each := range reply.Schedules {
		in := scheduleInput{Title: clipRunes(each.Title, scheduleTitleMaxRunes), StartsOn: each.StartsOn, EndsOn: each.EndsOn, Memo: clipRunes(each.Memo, scheduleMemoMaxRunes), Repeat: each.Repeat}
		if each.StartTime != nil {
			in.StartTime = *each.StartTime
		}
		if each.EndTime != nil {
			in.EndTime = *each.EndTime
		}
		f, err := cleanSchedule(in)
		if err != nil || len(kept) == scanDraftsMax {
			result.Dropped++
			continue
		}
		draft := scanDraft{Title: f.Title, StartsOn: core.FormatDay(f.StartsOn), EndsOn: core.FormatDay(f.EndsOn), Memo: f.Memo}
		if f.StartTime != nil {
			draft.StartTime = *f.StartTime
		}
		if f.EndTime != nil {
			draft.EndTime = *f.EndTime
		}
		if f.Repeat != nil {
			draft.Repeat = &repeatInput{Unit: f.Repeat.Unit, Weekdays: []int{}}
			for _, w := range f.Repeat.Weekdays {
				draft.Repeat.Weekdays = append(draft.Repeat.Weekdays, int(w))
			}
			if f.Repeat.Until != nil {
				draft.Repeat.Until = new(core.FormatDay(*f.Repeat.Until))
			}
		}
		kept = append(kept, timed{draft, f.StartsOn})
	}
	sort.SliceStable(kept, func(i, j int) bool {
		if !kept[i].start.Equal(kept[j].start) {
			return kept[i].start.Before(kept[j].start)
		}
		return kept[i].draft.StartTime < kept[j].draft.StartTime
	})
	for _, each := range kept {
		result.Drafts = append(result.Drafts, each.draft)
	}
	switch {
	case len(result.Drafts) > 0:
		result.Kind = scanKindDrafts
	case result.Dropped > 0:
		result.Message = "읽어 낸 일정의 날짜나 시각이 맞지 않아서 넣을 수 없어요. 요청 글을 고쳐서 다시 해 주세요"
	case result.Message == "":
		result.Message = "사진에서 넣을 일정을 찾지 못했어요"
	}
	return result
}

// POST /api/schedules/scan — 슈퍼 프리미엄이 올린 사진과 요청 글에서 일정 초안을 읽어 낸다. 아무것도 저장하지 않는다.
func (a *Service) HandleScanSchedules(w http.ResponseWriter, r *http.Request) error {
	if err := requireSuper(r); err != nil {
		return err
	}
	if a.Cfg.OpenAIAPIKey == "" {
		return httpx.Error(http.StatusServiceUnavailable, "지금은 사진으로 일정을 등록할 수 없어요")
	}
	var in scanInput
	if err := httpx.ReadJSON(r, &in, scanBodyMaxBytes); err != nil {
		return err
	}
	imageURL, err := scanImageURL(in.Image)
	if err != nil {
		return httpx.BadRequest(err)
	}
	script, err := limitRunes(in.Script, scanScriptMaxRunes, "요청 글은")
	if err != nil {
		return httpx.BadRequest(err)
	}
	answers, err := cleanScanAnswers(in.Answers)
	if err != nil {
		return httpx.BadRequest(err)
	}
	u := core.CurrentUser(r)
	if wait, ok := a.ScanLimiter.Allow(u.ID, time.Now()); !ok {
		return httpx.TooManyRequests(wait, "사진을 너무 자주 읽었어요. 잠시 뒤에 다시 해 주세요")
	}
	partner, err := a.PartnerOf(r.Context(), u)
	if err != nil && !errors.Is(err, pgx.ErrNoRows) {
		return err
	}
	ctx, cancel := context.WithTimeout(r.Context(), scanTimeout)
	defer cancel()
	reply, err := a.askScan(ctx, scanPrompt(core.DayOf(a.Now()), u.Nickname, partner.Nickname, script, answers), imageURL)
	switch {
	case r.Context().Err() != nil:
		return httpx.ErrGone
	case errors.Is(err, errScanRefused):
		return httpx.Error(http.StatusUnprocessableEntity, "이 사진은 읽을 수 없어요. 다른 사진으로 해 주세요")
	case errors.Is(err, context.DeadlineExceeded):
		return httpx.Error(http.StatusGatewayTimeout, "사진을 읽는 데 너무 오래 걸렸어요. 다시 해 주세요")
	case err != nil:
		log.Printf("schedule scan: %v", err)
		return httpx.Error(http.StatusBadGateway, "지금은 사진을 읽지 못했어요. 잠시 뒤에 다시 해 주세요")
	}
	result := scanResultOf(reply)
	if result.Kind == scanKindQuestions && len(answers) >= scanAskUntil {
		return httpx.Error(http.StatusUnprocessableEntity, "사진과 답만으로는 일정을 정하지 못했어요. 요청 글을 더 자세히 적어서 다시 해 주세요")
	}
	return httpx.WriteJSON(w, http.StatusOK, result)
}

const (
	scheduleBatchMax = scanDraftsMax
	// 메모를 가득 채운 일정 100개가 들어간다.
	scheduleBatchBodyMaxBytes = 512 << 10
)

// batchNoteTitle은 일정 여러 건을 한꺼번에 등록했을 때의 알림 제목이다. 주인이 섞여 있으면 owner가 nil이다.
func batchNoteTitle(u core.User, owner *core.User, together bool, count int) string {
	switch {
	case together:
		return fmt.Sprintf("%s님이 함께하는 일정 %d개를 등록했어요", u.Nickname, count)
	case owner == nil:
		return fmt.Sprintf("%s님이 일정 %d개를 등록했어요", u.Nickname, count)
	case owner.ID != u.ID:
		return fmt.Sprintf("%s님이 %s님의 일정 %d개를 등록했어요", u.Nickname, owner.Nickname, count)
	}
	return fmt.Sprintf("%s님의 새 일정 %d개", u.Nickname, count)
}

// POST /api/schedules/batch — 사진에서 읽은 일정들을 한꺼번에 넣는다. 하나라도 규칙에 맞지 않으면 아무것도 넣지 않는다.
// 건마다 알리면 근무표 한 장에 알림이 수십 개 가서 상대에게는 알림 하나로 알린다.
func (a *Service) HandleCreateSchedules(w http.ResponseWriter, r *http.Request) error {
	if err := requireSuper(r); err != nil {
		return err
	}
	var body struct {
		Schedules []scheduleInput `json:"schedules"`
	}
	if err := httpx.ReadJSON(r, &body, scheduleBatchBodyMaxBytes); err != nil {
		return err
	}
	if len(body.Schedules) == 0 {
		return httpx.Error(http.StatusBadRequest, "등록할 일정을 골라 주세요")
	}
	if len(body.Schedules) > scheduleBatchMax {
		return httpx.Error(http.StatusBadRequest, fmt.Sprintf("일정은 한 번에 %d개까지 등록할 수 있어요", scheduleBatchMax))
	}
	ctx := r.Context()
	u := core.CurrentUser(r)
	fields := make([]scheduleFields, len(body.Schedules))
	owners := make([]core.User, len(body.Schedules))
	for i, in := range body.Schedules {
		f, err := cleanSchedule(in)
		if err != nil {
			return httpx.Error(http.StatusBadRequest, fmt.Sprintf("%d번째 일정을 넣지 못했어요. %s", i+1, err.Error()))
		}
		// 놀도감 작품은 일정 폼에서만 잇는다.
		f.PlayID = nil
		if owners[i], err = a.scheduleOwner(ctx, u, f.OwnerID); err != nil {
			return err
		}
		fields[i] = f
	}
	tx, err := a.DB.Begin(ctx)
	if err != nil {
		return err
	}
	defer tx.Rollback(ctx)
	list := make([]Schedule, len(fields))
	for i, f := range fields {
		if list[i], err = insertSchedule(ctx, tx, u, owners[i], f, a.Now()); err != nil {
			return err
		}
	}
	if err := tx.Commit(ctx); err != nil {
		return err
	}
	a.NotifyPartner(u, scheduleBatchNote(u, owners, fields, list))
	return httpx.WriteJSON(w, http.StatusCreated, map[string]any{"schedules": list})
}

// scheduleBatchNote는 가장 이른 일정을 앞세워 "1월 1일 도윤 휴무 외 10개"처럼 쓰고, 누르면 그 일정으로 간다.
func scheduleBatchNote(u core.User, owners []core.User, fields []scheduleFields, list []Schedule) core.PushNote {
	first := 0
	for i, f := range fields {
		if f.StartsOn.Before(fields[first].StartsOn) {
			first = i
		}
	}
	note := core.PushNote{Kind: core.PushSchedule, Path: schedulePath(list[first].StartsOn, list[first].ID), Thread: "calendar"}
	f, owner := fields[first], owners[first]
	if len(fields) == 1 {
		note.Title, note.Body = newScheduleNoteTitle(u, owner, f.Together), core.Clip(scheduleNoteBody(f))
		return note
	}
	isSame := true
	for i := range fields {
		isSame = isSame && fields[i].Together == f.Together && (f.Together || owners[i].ID == owner.ID)
	}
	if isSame {
		note.Title = batchNoteTitle(u, &owner, f.Together, len(fields))
	} else {
		note.Title = batchNoteTitle(u, nil, false, len(fields))
	}
	note.Body = core.Clip(fmt.Sprintf("%s 외 %d개", scheduleNoteBody(f), len(fields)-1))
	return note
}
