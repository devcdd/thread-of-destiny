package main

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"strings"
)

// dataPortalKey는 포털이 주는 Encoding 키와 Decoding 키 중 어느 쪽을 넣어도 한 번만 인코딩되게 푼다.
func dataPortalKey(key string) string {
	if decoded, err := url.QueryUnescape(key); err == nil && strings.Contains(key, "%") {
		return decoded
	}
	return key
}

// dataPortalGet은 공공데이터포털(특일 정보, 기상청 예보)을 부르고 상태 코드와 본문을 돌려준다.
func (a *app) dataPortalGet(ctx context.Context, endpoint string, q url.Values) (int, []byte, error) {
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, endpoint+"?"+q.Encode(), nil)
	if err != nil {
		return 0, nil, err
	}
	res, err := a.httpClient.Do(req)
	if err != nil {
		return 0, nil, err
	}
	defer res.Body.Close()
	body, err := io.ReadAll(io.LimitReader(res.Body, 1<<20))
	return res.StatusCode, body, err
}

// dataPortalItems는 공공데이터포털 응답에서 오류를 가려내고 response.body.items를 꺼낸다.
func dataPortalItems(status int, body []byte) (json.RawMessage, error) {
	// 키가 틀리거나 등록 전이면 JSON으로 달라고 해도 XML 오류가 온다.
	if trimmed := bytes.TrimSpace(body); len(trimmed) > 0 && trimmed[0] == '<' {
		return nil, fmt.Errorf("오류 응답(%d): %s", status, xmlText(trimmed, "returnAuthMsg", "resultMsg"))
	}
	if status != http.StatusOK {
		return nil, fmt.Errorf("응답 %d", status)
	}
	var payload struct {
		Response struct {
			Header struct {
				ResultCode string `json:"resultCode"`
				ResultMsg  string `json:"resultMsg"`
			} `json:"header"`
			Body struct {
				Items json.RawMessage `json:"items"`
			} `json:"body"`
		} `json:"response"`
	}
	if err := json.Unmarshal(body, &payload); err != nil {
		return nil, fmt.Errorf("응답 읽기: %w", err)
	}
	if code := payload.Response.Header.ResultCode; code != "00" {
		return nil, fmt.Errorf("결과 %s %s", code, payload.Response.Header.ResultMsg)
	}
	return bytes.TrimSpace(payload.Response.Body.Items), nil
}

// xmlText는 오류 XML에서 처음 찾은 태그의 글을 꺼낸다. 못 찾으면 앞부분을 그대로 준다.
func xmlText(body []byte, tags ...string) string {
	s := string(body)
	for _, tag := range tags {
		start := strings.Index(s, "<"+tag+">")
		end := strings.Index(s, "</"+tag+">")
		if start >= 0 && end > start {
			return s[start+len(tag)+2 : end]
		}
	}
	if len(s) > 200 {
		s = s[:200]
	}
	return s
}
