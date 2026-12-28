package booth

import (
	"context"
	"encoding/json"
	"net/http"
	"os"
	"testing"
	"time"

	"thread-of-destiny/server/internal/media"
	"thread-of-destiny/server/internal/ratelimit"
)

func draftBody(t *testing.T, photo media.Photo, tone int, base *time.Time, force bool) []byte {
	t.Helper()
	body, err := json.Marshal(map[string]any{
		"state": map[string]any{"v": 1, "tone": tone, "photos": []map[string]any{{"photoId": photo.ID, "w": photo.Width, "h": photo.Height}}},
		"base":  base, "force": force,
	})
	if err != nil {
		t.Fatal(err)
	}
	return body
}

func TestJamDraftIsShared(t *testing.T) {
	a := newDBApp(t)
	a.Cfg.PhotoDir = t.TempDir()
	a.UploadLimiter = ratelimit.New(20, time.Minute)
	me, partner := newTestCouple(t, a)
	stranger, _ := newTestCouple(t, a)
	jam := decode[Jam](t, call(t, a.HandleCreateJam, me, http.MethodPost, "/api/booth/jams", []byte(`{"layout":"s4"}`), ""))
	target := "/api/booth/jams/" + jam.ID

	add := func() media.Photo {
		rec := call(t, a.HandleAddJamPhoto, me, http.MethodPost, target+"/photos", slotJPEG(t), jam.ID)
		if rec.Code != http.StatusCreated {
			t.Fatalf("더 담은 사진을 올려야 한다: %d %s", rec.Code, rec.Body)
		}
		return decode[media.Photo](t, rec)
	}
	kept, unused := add(), add()
	if rec := call(t, a.HandlePutJamDraft, stranger, http.MethodPut, target+"/draft", draftBody(t, kept, 1, nil, false), jam.ID); rec.Code != http.StatusNotFound {
		t.Fatalf("다른 커플은 저장할 수 없어야 한다: %d", rec.Code)
	}
	if rec := call(t, a.HandlePutJamDraft, me, http.MethodPut, target+"/draft", []byte(`{"state":{"photos":[{"photoId":"../x","w":1,"h":1}]}}`), jam.ID); rec.Code != http.StatusBadRequest {
		t.Fatalf("잘못된 사진은 막아야 한다: %d", rec.Code)
	}
	if rec := call(t, a.HandlePutJamDraft, me, http.MethodPut, target+"/draft", draftBody(t, kept, 1, nil, false), jam.ID); rec.Code != http.StatusOK {
		t.Fatalf("저장해야 한다: %d %s", rec.Code, rec.Body)
	}

	seen := decode[[]Jam](t, call(t, a.HandleListJams, partner, http.MethodGet, "/api/booth/jams", nil, ""))[0]
	if seen.Draft == nil || seen.Draft.SavedBy != me.ID || len(seen.Draft.Photos) != 1 || seen.Draft.Photos[0].URL != kept.URL {
		t.Fatalf("상대에게도 임시 저장이 보여야 한다: %+v", seen.Draft)
	}
	for _, s := range seen.Slots {
		if s.Photo != nil {
			t.Fatalf("더 담은 사진은 칸에 들어가면 안 된다: %+v", s)
		}
	}
	if rec := call(t, a.HandlePutJamDraft, partner, http.MethodPut, target+"/draft", draftBody(t, kept, 2, &seen.Draft.SavedAt, false), jam.ID); rec.Code != http.StatusOK {
		t.Fatalf("이어서 꾸민 것을 저장해야 한다: %d %s", rec.Code, rec.Body)
	}
	if rec := call(t, a.HandlePutJamDraft, me, http.MethodPut, target+"/draft", draftBody(t, kept, 3, &seen.Draft.SavedAt, false), jam.ID); rec.Code != http.StatusConflict {
		t.Fatalf("그사이 저장한 것이 있으면 알려야 한다: %d", rec.Code)
	}
	if rec := call(t, a.HandlePutJamDraft, me, http.MethodPut, target+"/draft", draftBody(t, kept, 3, nil, true), jam.ID); rec.Code != http.StatusOK {
		t.Fatalf("알고도 바꾸겠다면 바꿔야 한다: %d", rec.Code)
	}

	ctx := context.Background()
	if _, err := a.DB.Exec(ctx, `update booth_photos set created_at = now() - interval '2 days'`); err != nil {
		t.Fatal(err)
	}
	if err := a.ExpireJams(ctx); err != nil {
		t.Fatal(err)
	}
	if _, err := os.Stat(fileOf(a, kept.URL)); err != nil {
		t.Fatalf("임시 저장에 든 사진은 남아야 한다: %v", err)
	}
	if _, err := os.Stat(fileOf(a, unused.URL)); !os.IsNotExist(err) {
		t.Fatalf("임시 저장에 없는 사진은 지워야 한다: %v", err)
	}
	if rec := call(t, a.HandleDeleteJam, partner, http.MethodDelete, target, nil, jam.ID); rec.Code != http.StatusNoContent {
		t.Fatalf("그만둘 수 있어야 한다: %d", rec.Code)
	}
	if _, err := os.Stat(fileOf(a, kept.URL)); !os.IsNotExist(err) {
		t.Fatalf("그만두면 더 담은 사진도 지워야 한다: %v", err)
	}
}
