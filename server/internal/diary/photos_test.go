package diary

import (
	"bytes"
	"context"
	"encoding/json"
	"image"
	"image/jpeg"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"thread-of-destiny/server/internal/core"
	"thread-of-destiny/server/internal/httpx"
	"thread-of-destiny/server/internal/imaging"
	"thread-of-destiny/server/internal/media"
)

func TestPhotoLimitAndGradeFollowTier(t *testing.T) {
	a := newDBApp(t)
	a.Cfg.PhotoDir = t.TempDir()
	me, partner := newTestCouple(t, a)
	ctx := context.Background()
	today := core.DayOf(a.Now())
	day := core.FormatDay(today)
	if _, err := a.DB.Exec(ctx, `update couples set started_on = $2 where id = $1`, *me.CoupleID, today.AddDate(0, 0, -10)); err != nil {
		t.Fatal(err)
	}
	if _, err := a.DB.Exec(ctx, `update users set premium_level = $2, premium_since = now() where id = $1`, partner.ID, string(core.LevelSuper)); err != nil {
		t.Fatal(err)
	}
	partner, err := a.GetUser(ctx, partner.ID)
	if err != nil {
		t.Fatal(err)
	}

	// 긴 변만 넘기면 돼서 길쭉한 사진을 사람마다 한 장만 올리고 나머지는 작은 사진으로 채운다.
	var large, small bytes.Buffer
	if err := jpeg.Encode(&large, image.NewRGBA(image.Rect(0, 0, 2700, 90)), nil); err != nil {
		t.Fatal(err)
	}
	if err := jpeg.Encode(&small, image.NewRGBA(image.Rect(0, 0, 60, 40)), nil); err != nil {
		t.Fatal(err)
	}
	serve := func(h httpx.Handler, u core.User, method string, body []byte) *httptest.ResponseRecorder {
		t.Helper()
		req := httptest.NewRequest(method, "/api/days/"+day, bytes.NewReader(body))
		req.SetPathValue("day", day)
		rec := httptest.NewRecorder()
		h.ServeHTTP(rec, req.WithContext(context.WithValue(req.Context(), core.CtxKey{}, u)))
		return rec
	}
	// upload는 limit장까지 올려 두고, 한 장 더 올리면 막히는지 본다.
	upload := func(u core.User, limit, side int) []string {
		t.Helper()
		ids := []string{}
		for i := range limit {
			original := small.Bytes()
			if i == 0 {
				original = large.Bytes()
			}
			rec := serve(a.HandleAddDraftPhoto, u, http.MethodPost, original)
			var p media.Photo
			if err := json.Unmarshal(rec.Body.Bytes(), &p); err != nil || rec.Code != http.StatusOK {
				t.Fatalf("%d번째 사진: %d %s", i+1, rec.Code, rec.Body)
			}
			if i == 0 && p.Width != side {
				t.Fatalf("긴 변이 %d이어야 한다: %dx%d", side, p.Width, p.Height)
			}
			ids = append(ids, p.ID)
		}
		if rec := serve(a.HandleAddDraftPhoto, u, http.MethodPost, small.Bytes()); rec.Code != http.StatusConflict {
			t.Fatalf("%d장을 넘기면 막아야 한다: %d %s", limit, rec.Code, rec.Body)
		}
		return ids
	}
	save := func(u core.User, ids []string) (int, entry) {
		t.Helper()
		body, _ := json.Marshal(map[string]any{"body": "사진 올린 날", "create": true, "clientToday": day, "draftPhotoIds": ids})
		rec := serve(a.HandlePutEntry, u, http.MethodPut, body)
		var e entry
		if rec.Code == http.StatusOK {
			if err := json.Unmarshal(rec.Body.Bytes(), &e); err != nil {
				t.Fatal(err)
			}
		}
		return rec.Code, e
	}

	mine := upload(me, PhotosPerEntry, imaging.FullSide)
	theirs := upload(partner, SuperPhotosPerEntry, imaging.SuperFullSide)

	if code, _ := save(me, strings.Split("a,b,c", ",")); code != http.StatusUnprocessableEntity {
		t.Fatalf("슈퍼 프리미엄이 아니면 세 장을 붙이지 못해야 한다: %d", code)
	}
	if code, e := save(me, mine); code != http.StatusOK || len(e.Photos) != PhotosPerEntry {
		t.Fatalf("두 장을 붙여야 한다: %d %d장", code, len(e.Photos))
	}
	if code, e := save(partner, theirs); code != http.StatusOK || len(e.Photos) != SuperPhotosPerEntry {
		t.Fatalf("슈퍼 프리미엄은 열 장을 붙여야 한다: %d %d장", code, len(e.Photos))
	}
}

func TestPhotoOrder(t *testing.T) {
	a := newDBApp(t)
	me, _ := newTestCouple(t, a)
	ctx := context.Background()
	day := core.FormatDay(core.DayOf(a.Now()))
	addDraft := func() string {
		t.Helper()
		var id string
		if err := a.DB.QueryRow(ctx, `insert into draft_photos (user_id, day, width, height, bytes, created_at) values ($1, $2, 60, 40, 1, clock_timestamp()) returning id::text`, me.ID, day).Scan(&id); err != nil {
			t.Fatal(err)
		}
		return id
	}
	var saved entry
	save := func(fields map[string]any) []string {
		t.Helper()
		fields["body"] = "사진 순서"
		body, _ := json.Marshal(fields)
		req := httptest.NewRequest(http.MethodPut, "/api/days/"+day, bytes.NewReader(body))
		req.SetPathValue("day", day)
		rec := httptest.NewRecorder()
		httpx.Handler(a.HandlePutEntry).ServeHTTP(rec, req.WithContext(context.WithValue(req.Context(), core.CtxKey{}, me)))
		saved = entry{}
		if err := json.Unmarshal(rec.Body.Bytes(), &saved); err != nil || rec.Code != http.StatusOK {
			t.Fatalf("저장: %d %s", rec.Code, rec.Body)
		}
		ids := []string{}
		for _, p := range saved.Photos {
			ids = append(ids, p.ID)
		}
		return ids
	}
	check := func(name string, got []string, want ...string) {
		t.Helper()
		if strings.Join(got, ",") != strings.Join(want, ",") {
			t.Errorf("%s = %v, want %v", name, got, want)
		}
	}

	first, second := addDraft(), addDraft()
	check("새 글", save(map[string]any{"create": true, "clientToday": day, "draftPhotoIds": []string{first, second}, "photoOrder": []string{second, first}}), second, first)
	check("순서를 보내지 않는 예전 웹", save(map[string]any{}), second, first)
	third := addDraft()
	check("빼고 더하며 고치기", save(map[string]any{"removePhotoIds": []string{second}, "draftPhotoIds": []string{third}, "photoOrder": []string{third, first}}), third, first)
	fourth := addDraft()
	check("순서 없이 더한 사진은 뒤로", save(map[string]any{"removePhotoIds": []string{third}, "draftPhotoIds": []string{fourth}}), first, fourth)
}
