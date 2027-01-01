package core

import (
	"net/http"
	"strings"
	"unicode/utf8"

	"thread-of-destiny/server/internal/httpx"
)

const searchMaxRunes = 100

var likeEscaper = strings.NewReplacer(`\`, `\\`, `%`, `\%`, `_`, `\_`)

// LikePattern은 q가 들어 있는 글을 찾는 ilike 패턴이다. %와 _도 글자 그대로 찾는다.
func LikePattern(q string) string { return "%" + likeEscaper.Replace(q) + "%" }

// ReadSearch는 주소의 ?q=로 받은 찾을 말이다. 비었거나 너무 길면 400으로 답할 오류를 준다.
func ReadSearch(r *http.Request) (string, error) {
	q := strings.TrimSpace(r.URL.Query().Get("q"))
	// PostgreSQL은 깨진 UTF-8과 0 바이트를 받지 않아서, 그대로 넘기면 500이 된다.
	if q == "" || utf8.RuneCountInString(q) > searchMaxRunes || !utf8.ValidString(q) || strings.ContainsRune(q, 0) {
		return "", httpx.Error(http.StatusBadRequest, "찾을 말을 100자 안으로 적어 주세요")
	}
	return q, nil
}
