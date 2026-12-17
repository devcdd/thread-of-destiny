package media

import (
	"net/http"
	"net/http/httptest"
	"os"
	"testing"

	"thread-of-destiny/server/internal/core"
	"thread-of-destiny/server/internal/httpx"
)

func TestGetVoiceServesOnlyVoiceFiles(t *testing.T) {
	photoDir := t.TempDir()
	a := &Service{App: &core.App{Cfg: core.Config{PhotoDir: photoDir}}}
	if err := os.MkdirAll(a.VoiceDir(), 0o755); err != nil {
		t.Fatal(err)
	}
	const id = "11111111-1111-4111-8111-111111111111"
	if err := os.WriteFile(a.VoicePath(id, "m4a"), []byte("voice"), 0o644); err != nil {
		t.Fatal(err)
	}
	mux := http.NewServeMux()
	mux.Handle("GET /api/voices/{file}", httpx.Handler(a.HandleGetVoice))

	rec := httptest.NewRecorder()
	req := httptest.NewRequest(http.MethodGet, "/api/voices/"+id+".m4a", nil)
	req.Header.Set("Range", "bytes=0-1")
	mux.ServeHTTP(rec, req)
	if rec.Code != http.StatusPartialContent || rec.Header().Get("Content-Type") != "audio/mp4" || rec.Body.String() != "vo" {
		t.Fatalf("Safari가 보내는 Range 요청에 답해야 한다: %d %q %q", rec.Code, rec.Header().Get("Content-Type"), rec.Body.String())
	}
	for _, name := range []string{"..%2Fsecret.m4a", id + ".mp3", "AAAAAAAA-1111-4111-8111-111111111111.m4a"} {
		rec := httptest.NewRecorder()
		mux.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/api/voices/"+name, nil))
		if rec.Code != http.StatusNotFound {
			t.Errorf("%s: got %d", name, rec.Code)
		}
	}
}
