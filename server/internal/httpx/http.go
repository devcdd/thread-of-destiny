package httpx

import (
	"encoding/json"
	"errors"
	"io"
	"log"
	"net/http"
	"strconv"
	"strings"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"
)

// Handler는 실패를 error로 돌려주는 핸들러다. 답으로 바꾸는 일은 ServeHTTP 한 곳에서 한다.
// 오류를 돌려줄 때는 답을 아직 쓰지 않았어야 한다.
type Handler func(w http.ResponseWriter, r *http.Request) error

func (h Handler) ServeHTTP(w http.ResponseWriter, r *http.Request) {
	if err := h(w, r); err != nil {
		RespondError(w, r, err)
	}
}

// statusError는 화면에 그대로 보여 줄 문구와 상태 코드다. 이 꼴이 아닌 오류는 모두 500으로 답하고 원문을 숨긴다.
type statusError struct {
	status  int
	message string
	// 0보다 크면 Retry-After(초)로 알린다.
	retryAfter int
}

func (e *statusError) Error() string { return e.message }

func Error(status int, message string) error {
	return &statusError{status: status, message: message}
}

// BadRequest는 입력을 다듬다 나온 오류의 문구를 400으로 보여 준다.
func BadRequest(err error) error {
	return Error(http.StatusBadRequest, err.Error())
}

func TooManyRequests(wait time.Duration, message string) error {
	return &statusError{status: http.StatusTooManyRequests, message: message, retryAfter: max(1, int((wait+time.Second-1)/time.Second))}
}

// NoRows는 찾는 줄이 없어서 난 오류를 status와 message로 바꾼다. 다른 오류는 그대로 둔다.
func NoRows(err error, status int, message string) error {
	if errors.Is(err, pgx.ErrNoRows) {
		return Error(status, message)
	}
	return err
}

// NotFound는 찾는 줄이 없어서 난 오류를 404로 바꾼다.
func NotFound(err error, message string) error {
	return NoRows(err, http.StatusNotFound, message)
}

// Affected는 Exec가 한 줄도 바꾸지 못했으면 404로 답할 오류를 준다.
func Affected(tag pgconn.CommandTag, err error, message string) error {
	if err == nil && tag.RowsAffected() == 0 {
		return Error(http.StatusNotFound, message)
	}
	return err
}

// ErrGone은 기다리는 사이 요청이 끊겨 답할 곳이 없다는 뜻이다. 답도 로그도 남기지 않는다.
var ErrGone = errors.New("요청이 끊겼습니다")

const InternalErrorMessage = "잠시 문제가 생겼어요. 잠시 후 다시 해 주세요"

// RespondError는 statusError면 그 문구로 답하고, DB 오류처럼 화면에 보여 줄 수 없는 것은 로그에만 남기고 고정 문구로 답한다.
func RespondError(w http.ResponseWriter, r *http.Request, err error) {
	if errors.Is(err, ErrGone) {
		return
	}
	if e, ok := errors.AsType[*statusError](err); ok {
		if e.retryAfter > 0 {
			w.Header().Set("Retry-After", strconv.Itoa(e.retryAfter))
		}
		WriteError(w, e.status, e.message)
		return
	}
	log.Printf("%s %s: %v", r.Method, RedactPath(r.URL.Path), err)
	WriteError(w, http.StatusInternalServerError, InternalErrorMessage)
}

// ReadJSON은 본문을 limit 바이트까지 읽는다. 읽지 못하면 400으로 답할 오류를 준다.
func ReadJSON(r *http.Request, out any, limit int64) error {
	raw, err := io.ReadAll(io.LimitReader(r.Body, limit+1))
	if err != nil || int64(len(raw)) > limit || json.Unmarshal(raw, out) != nil {
		return Error(http.StatusBadRequest, "요청을 읽지 못했어요")
	}
	return nil
}

// ReadOffset은 ?offset=을 읽는다. 없으면 0이고, 잘못됐으면 400이다.
func ReadOffset(r *http.Request) (int, error) {
	raw := r.URL.Query().Get("offset")
	if raw == "" {
		return 0, nil
	}
	n, err := strconv.Atoi(raw)
	if err != nil || n < 0 {
		return 0, Error(http.StatusBadRequest, "offset은 0 이상의 정수여야 해요")
	}
	return n, nil
}

// WriteJSON은 payload를 다 만든 뒤에 답을 쓴다. 만들다 실패하면 아무것도 쓰지 않고 오류를 돌려줘서 500으로 답하게 한다.
func WriteJSON(w http.ResponseWriter, status int, payload any) error {
	body, err := json.Marshal(payload)
	if err != nil {
		return err
	}
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(status)
	_, _ = w.Write(append(body, '\n'))
	return nil
}

func WriteError(w http.ResponseWriter, status int, message string) {
	_ = WriteJSON(w, status, map[string]string{"error": message})
}

func NoContent(w http.ResponseWriter) error {
	w.WriteHeader(http.StatusNoContent)
	return nil
}

// 로그인 없이 여는 주소라 경로 자체가 열쇠인 곳. 로그에 남으면 로그를 본 사람이 사진, 녹음, 일정을 열 수 있다.
var secretPathPrefixes = []string{"/api/photos/", "/api/voices/", "/api/feed/", "/api/ics/"}

func RedactPath(path string) string {
	for _, prefix := range secretPathPrefixes {
		if strings.HasPrefix(path, prefix) {
			return prefix + "…"
		}
	}
	return path
}

type StatusRecorder struct {
	http.ResponseWriter
	Status int
}

func (s *StatusRecorder) WriteHeader(status int) {
	if s.Status == 0 {
		s.Status = status
	}
	s.ResponseWriter.WriteHeader(status)
}

func (s *StatusRecorder) Write(b []byte) (int, error) {
	if s.Status == 0 {
		s.Status = http.StatusOK
	}
	return s.ResponseWriter.Write(b)
}

// ResponseController가 Flush 같은 원래 ResponseWriter의 기능을 찾을 수 있게 한다.
func (s *StatusRecorder) Unwrap() http.ResponseWriter { return s.ResponseWriter }

func LogMiddleware(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		started := time.Now()
		rec := &StatusRecorder{ResponseWriter: w}
		next.ServeHTTP(rec, r)
		if rec.Status == 0 {
			rec.Status = http.StatusOK
		}
		// 만나기는 걷는 동안 초당 네댓 번 자리를 올려서, 잘 된 요청까지 남기면 다른 로그가 묻힌다.
		if r.Method == http.MethodPost && r.URL.Path == "/api/pet/meet" && rec.Status < http.StatusBadRequest {
			return
		}
		log.Printf("%s %s %d %s", r.Method, RedactPath(r.URL.Path), rec.Status, time.Since(started).Round(time.Millisecond))
	})
}
