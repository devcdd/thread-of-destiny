package server

import (
	"bytes"
	"context"
	"encoding/json"
	"image"
	"image/jpeg"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strings"
	"testing"
	"time"

	"thread-of-destiny/server/internal/core"
	"thread-of-destiny/server/internal/testutil"
)

const meetPhotoID = "00000000-0000-4000-8000-000000000001"

type keptPhoto struct{ ID, Venue, URL, ThumbURL string }

// albumOf는 라우트를 지나 사진첩을 쓰는 커플과, 사진 파일을 두는 임시 폴더다.
type albumOf struct {
	t          *testing.T
	a          *Service
	routes     http.Handler
	me, mate   core.User
	outsider   core.User
	photoFiles func() []string
}

func newAlbum(t *testing.T) *albumOf {
	c := testutil.NewDBApp(t)
	c.Cfg.PhotoDir = t.TempDir()
	a := newServices(c)
	me, mate := newTestCouple(t, a)
	outsider, _ := newTestCouple(t, a)
	return &albumOf{t: t, a: a, routes: a.routes(), me: me, mate: mate, outsider: outsider, photoFiles: func() []string {
		names, err := filepath.Glob(filepath.Join(c.Cfg.PhotoDir, "*.jpg"))
		if err != nil {
			t.Fatal(err)
		}
		return names
	}}
}

// as는 u로 로그인해서 보낸 요청의 응답이다. u가 nil이면 로그인하지 않는다.
func (b *albumOf) as(u *core.User, method, path string, body []byte) *httptest.ResponseRecorder {
	b.t.Helper()
	r := httptest.NewRequest(method, path, bytes.NewReader(body))
	if u != nil {
		token, err := b.a.SignServerToken("access", u.ID, time.Hour, core.ServerClaims{})
		if err != nil {
			b.t.Fatal(err)
		}
		r.Header.Set("Authorization", "Bearer "+token)
	}
	rec := httptest.NewRecorder()
	b.routes.ServeHTTP(rec, r)
	b.a.Notifying.Wait()
	return rec
}

func (b *albumOf) keep() keptPhoto {
	b.t.Helper()
	var jpg bytes.Buffer
	if err := jpeg.Encode(&jpg, image.NewRGBA(image.Rect(0, 0, 30, 40)), nil); err != nil {
		b.t.Fatal(err)
	}
	rec := b.as(&b.me, http.MethodPost, "/api/pet/meet/photos?venue=market&id="+meetPhotoID, jpg.Bytes())
	var kept keptPhoto
	if err := json.Unmarshal(rec.Body.Bytes(), &kept); err != nil || rec.Code != http.StatusCreated {
		b.t.Fatalf("남기기: %d %s", rec.Code, rec.Body)
	}
	return kept
}

func (b *albumOf) want(what string, rec *httptest.ResponseRecorder, code int) {
	b.t.Helper()
	if rec.Code != code {
		b.t.Fatalf("%s: %d이어야 하는데 %d %s", what, code, rec.Code, rec.Body)
	}
}

func TestMeetPhotosOpenOnlyForTheCouple(t *testing.T) {
	b := newAlbum(t)
	kept := b.keep()

	for _, src := range []string{kept.URL, kept.ThumbURL} {
		rec := b.as(nil, http.MethodGet, src, nil)
		b.want("받은 주소", rec, http.StatusOK)
		if _, err := jpeg.Decode(rec.Body); err != nil {
			t.Fatalf("사진이 와야 한다: %v", err)
		}
	}

	const list = "/api/pet/meet/photos"
	b.want("로그인하지 않은 목록", b.as(nil, http.MethodGet, list, nil), http.StatusUnauthorized)
	b.want("로그인하지 않고 지우기", b.as(nil, http.MethodDelete, list+"/"+kept.ID, nil), http.StatusUnauthorized)
	if rec := b.as(&b.outsider, http.MethodGet, list, nil); strings.Contains(rec.Body.String(), kept.ID) {
		t.Fatal("남의 커플의 목록에 나오면 안 된다")
	}
	b.want("남의 사진 지우기", b.as(&b.outsider, http.MethodDelete, list+"/"+kept.ID, nil), http.StatusNotFound)

	bare, query, _ := strings.Cut(kept.URL, "?")
	thumb, _, _ := strings.Cut(kept.ThumbURL, "?")
	for what, src := range map[string]string{
		"id만 아는 주소":        bare,
		"다른 사진의 서명":        list + "/00000000-0000-4000-8000-000000000002.jpg?" + query,
		"본 사진의 서명으로 썸네일":   thumb + "?" + query,
		"기한을 늘린 주소":        strings.Replace(kept.URL, "until=", "until=9", 1),
		"로그인을 보지 않는 사진 주소": "/api/photos/" + kept.ID + ".jpg",
	} {
		b.want(what, b.as(&b.outsider, http.MethodGet, src, nil), http.StatusNotFound)
	}

	var photoID string
	if err := b.a.DB.QueryRow(context.Background(), `select photo_id::text from meet_photos where id = $1`, kept.ID).Scan(&photoID); err != nil {
		t.Fatal(err)
	}
	if rec := b.as(&b.mate, http.MethodGet, list, nil); rec.Code != http.StatusOK || !strings.Contains(rec.Body.String(), kept.ID) || strings.Contains(rec.Body.String(), photoID) {
		t.Fatalf("상대에게도 보이되 파일 이름은 주지 않아야 한다: %d %s", rec.Code, rec.Body)
	}

	later := time.Now().Add(49 * time.Hour)
	b.a.Notifying.Wait()
	b.a.Now = func() time.Time { return later }
	b.want("기한이 지난 주소", b.as(nil, http.MethodGet, kept.URL, nil), http.StatusNotFound)
}

func TestMeetPhotoFilesFollowTheRows(t *testing.T) {
	ctx := context.Background()
	t.Run("DB에 있는 사진은 정리할 때 지우지 않는다", func(t *testing.T) {
		b := newAlbum(t)
		b.keep()
		hoursAgo := time.Now().Add(-2 * time.Hour)
		for _, name := range b.photoFiles() {
			if err := os.Chtimes(name, hoursAgo, hoursAgo); err != nil {
				t.Fatal(err)
			}
		}
		if err := b.a.Media.SweepPhotos(ctx); err != nil {
			t.Fatal(err)
		}
		if left := b.photoFiles(); len(left) != 2 {
			t.Fatalf("본 사진과 썸네일이 남아야 한다: %v", left)
		}
	})
	gone := func(b *albumOf, src string) {
		b.t.Helper()
		var rows int
		if err := b.a.DB.QueryRow(ctx, `select count(*) from meet_photos`).Scan(&rows); err != nil {
			b.t.Fatal(err)
		}
		if left := b.photoFiles(); rows != 0 || len(left) != 0 {
			b.t.Fatalf("행과 파일이 함께 지워져야 한다: %d개, %v", rows, left)
		}
		b.want("지운 사진의 주소", b.as(nil, http.MethodGet, src, nil), http.StatusNotFound)
	}
	t.Run("찍은 사람만 지운다", func(t *testing.T) {
		b := newAlbum(t)
		kept := b.keep()
		b.want("상대가 지우기", b.as(&b.mate, http.MethodDelete, "/api/pet/meet/photos/"+kept.ID, nil), http.StatusNotFound)
		if left := b.photoFiles(); len(left) != 2 {
			t.Fatalf("상대는 파일도 지우지 못해야 한다: %v", left)
		}
		b.want("내가 지우기", b.as(&b.me, http.MethodDelete, "/api/pet/meet/photos/"+kept.ID, nil), http.StatusNoContent)
		gone(b, kept.URL)
	})
	t.Run("연결을 끊으면 지운다", func(t *testing.T) {
		b := newAlbum(t)
		kept := b.keep()
		b.want("신청", call(b.a.Account.HandleRequestUnlink, b.me, http.MethodPost, "", "", ""), http.StatusNoContent)
		b.want("동의", call(b.a.Account.HandleAgreeUnlink, b.mate, http.MethodPost, "", "", ""), http.StatusNoContent)
		gone(b, kept.URL)
	})
	t.Run("탈퇴하면 지운다", func(t *testing.T) {
		b := newAlbum(t)
		kept := b.keep()
		if _, err := b.a.DB.Exec(ctx, `update users set deletion_requested_at = now() where id = $1`, b.mate.ID); err != nil {
			t.Fatal(err)
		}
		if purged, err := b.a.Account.PurgeUser(ctx, b.mate.ID, true); err != nil || !purged {
			t.Fatalf("PurgeUser = %v %v", purged, err)
		}
		gone(b, kept.URL)
	})
}
