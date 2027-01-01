package booth

import (
	"bytes"
	"context"
	"encoding/base64"
	"image"
	"image/jpeg"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strconv"
	"testing"
	"time"

	"github.com/jackc/pgx/v5"

	"thread-of-destiny/server/internal/core"
	"thread-of-destiny/server/internal/httpx"
	"thread-of-destiny/server/internal/ratelimit"
	"thread-of-destiny/server/internal/testutil"
)

func slotJPEG(t *testing.T) []byte {
	t.Helper()
	var buf bytes.Buffer
	if err := jpeg.Encode(&buf, image.NewRGBA(image.Rect(0, 0, 120, 90)), nil); err != nil {
		t.Fatal(err)
	}
	return buf.Bytes()
}

func callSlot(t *testing.T, h httpx.Handler, u core.User, method, jamID string, slot int, body []byte) *httptest.ResponseRecorder {
	t.Helper()
	req := httptest.NewRequest(method, "/api/booth/jams/"+jamID+"/slots/"+strconv.Itoa(slot), bytes.NewReader(body))
	req.SetPathValue("id", jamID)
	req.SetPathValue("slot", strconv.Itoa(slot))
	rec := httptest.NewRecorder()
	h.ServeHTTP(rec, req.WithContext(context.WithValue(req.Context(), core.CtxKey{}, u)))
	return rec
}

func TestJamSplitsSlotsAndClosesIntoSheet(t *testing.T) {
	a := newDBApp(t)
	a.Cfg.PhotoDir = t.TempDir()
	a.UploadLimiter = ratelimit.New(20, time.Minute)
	me, partner := newTestCouple(t, a)
	put := httpx.Handler(a.HandlePutJamSlot)

	rec := call(t, a.HandleCreateJam, me, http.MethodPost, "/api/booth/jams", []byte(`{"layout":"s4"}`), "")
	if rec.Code != http.StatusCreated {
		t.Fatalf("열어야 한다: %d %s", rec.Code, rec.Body)
	}
	jam := decode[Jam](t, rec)
	if len(jam.Slots) != 4 || jam.Slots[0].OwnerID != me.ID || jam.Slots[1].OwnerID != partner.ID || jam.Slots[2].OwnerID != me.ID {
		t.Fatalf("칸을 번갈아 나눠야 한다: %+v", jam.Slots)
	}
	if rec := callSlot(t, put, me, http.MethodPut, jam.ID, 1, slotJPEG(t)); rec.Code != http.StatusForbidden {
		t.Fatalf("상대 칸은 채울 수 없어야 한다: %d", rec.Code)
	}
	for _, step := range []struct {
		user core.User
		slot int
	}{{me, 0}, {me, 2}, {partner, 1}, {partner, 3}} {
		if rec := callSlot(t, put, step.user, http.MethodPut, jam.ID, step.slot, slotJPEG(t)); rec.Code != http.StatusOK {
			t.Fatalf("%d번 칸을 채워야 한다: %d %s", step.slot, rec.Code, rec.Body)
		}
	}
	before := decode[[]Jam](t, call(t, a.HandleListJams, me, http.MethodGet, "/api/booth/jams", nil, ""))[0].Slots[0].Photo
	full := decode[Jam](t, callSlot(t, put, me, http.MethodPut, jam.ID, 0, slotJPEG(t)))
	if !full.isFull() || full.Slots[0].Photo.ID == before.ID {
		t.Fatalf("다 차고 0번 칸은 새 사진으로 바뀌어야 한다: %+v", full.Slots)
	}
	if _, err := os.Stat(fileOf(a, before.URL)); !os.IsNotExist(err) {
		t.Fatalf("바꾼 칸의 옛 사진 파일은 지워야 한다: %v", err)
	}
	for _, s := range full.Slots {
		if _, err := os.Stat(fileOf(a, s.Photo.URL)); err != nil {
			t.Fatalf("칸 사진 파일이 있어야 한다: %v", err)
		}
	}

	listed := decode[[]Jam](t, call(t, a.HandleListJams, partner, http.MethodGet, "/api/booth/jams", nil, ""))
	if len(listed) != 1 || listed[0].Slots[0].OwnerID != me.ID || listed[0].Slots[1].OwnerID != partner.ID {
		t.Fatalf("상대도 같은 칸 나눔으로 봐야 한다: %+v", listed)
	}

	// 상대가 꾸며 보관함에 넣으면 같이 찍기는 닫히고, 칸 사진은 만든 방법이 가리키는 동안 남는다.
	cells := `{"v":1,"layout":"s4","cells":[`
	for i, s := range full.Slots {
		if i > 0 {
			cells += ","
		}
		cells += `{"photoId":"` + s.Photo.ID + `","w":120,"h":90}`
	}
	cells += `]}`
	req := httptest.NewRequest(http.MethodPost, "/api/booth/sheets", bytes.NewReader(sheetJPEG(t)))
	req.Header.Set(recipeHeaderName, base64.RawURLEncoding.EncodeToString([]byte(cells)))
	req.Header.Set(jamHeaderName, jam.ID)
	sheetRec := httptest.NewRecorder()
	httpx.Handler(a.HandleCreateSheet).ServeHTTP(sheetRec, req.WithContext(context.WithValue(req.Context(), core.CtxKey{}, partner)))
	if sheetRec.Code != http.StatusCreated {
		t.Fatalf("넣어야 한다: %d %s", sheetRec.Code, sheetRec.Body)
	}
	sheet := decode[Sheet](t, sheetRec)
	if listed := decode[[]Jam](t, call(t, a.HandleListJams, me, http.MethodGet, "/api/booth/jams", nil, "")); len(listed) != 0 {
		t.Fatalf("보관함에 넣으면 같이 찍기가 닫혀야 한다: %+v", listed)
	}

	ctx := context.Background()
	if _, err := a.DB.Exec(ctx, `update booth_photos set created_at = now() - interval '2 days'`); err != nil {
		t.Fatal(err)
	}
	if err := a.ExpireJams(ctx); err != nil {
		t.Fatal(err)
	}
	if _, err := os.Stat(fileOf(a, full.Slots[1].Photo.URL)); err != nil {
		t.Fatalf("네컷이 가리키는 사진은 남아야 한다: %v", err)
	}
	if rec := call(t, a.HandleDeleteSheet, partner, http.MethodDelete, "/api/booth/sheets/"+sheet.ID, nil, sheet.ID); rec.Code != http.StatusNoContent {
		t.Fatalf("지워야 한다: %d %s", rec.Code, rec.Body)
	}
	if err := a.ExpireJams(ctx); err != nil {
		t.Fatal(err)
	}
	if _, err := os.Stat(fileOf(a, full.Slots[1].Photo.URL)); !os.IsNotExist(err) {
		t.Fatalf("네컷을 지우면 칸 사진도 정리돼야 한다: %v", err)
	}
}

func TestJamDeleteRemovesSlotPhotos(t *testing.T) {
	a := newDBApp(t)
	a.Cfg.PhotoDir = t.TempDir()
	a.UploadLimiter = ratelimit.New(20, time.Minute)
	me, partner := newTestCouple(t, a)
	jam := decode[Jam](t, call(t, a.HandleCreateJam, me, http.MethodPost, "/api/booth/jams", []byte(`{"layout":"g6"}`), ""))
	filled := decode[Jam](t, callSlot(t, a.HandlePutJamSlot, partner, http.MethodPut, jam.ID, 1, slotJPEG(t)))
	file := fileOf(a, filled.Slots[1].Photo.URL)

	if rec := callSlot(t, a.HandleDeleteJamSlot, me, http.MethodDelete, jam.ID, 1, nil); rec.Code != http.StatusForbidden {
		t.Fatalf("상대 칸의 사진은 뺄 수 없어야 한다: %d", rec.Code)
	}
	if rec := call(t, a.HandleDeleteJam, me, http.MethodDelete, "/api/booth/jams/"+jam.ID, nil, jam.ID); rec.Code != http.StatusNoContent {
		t.Fatalf("그만둘 수 있어야 한다: %d %s", rec.Code, rec.Body)
	}
	if _, err := os.Stat(file); !os.IsNotExist(err) {
		t.Fatalf("칸 사진 파일도 지워야 한다: %v", err)
	}
	if rec := call(t, a.HandleDeleteJam, me, http.MethodDelete, "/api/booth/jams/"+jam.ID, nil, jam.ID); rec.Code != http.StatusNotFound {
		t.Fatalf("이미 그만둔 것은 404여야 한다: %d", rec.Code)
	}
	if rec := call(t, a.HandleCreateJam, me, http.MethodPost, "/api/booth/jams", []byte(`{"layout":"x"}`), ""); rec.Code != http.StatusBadRequest {
		t.Fatalf("없는 배열은 막아야 한다: %d", rec.Code)
	}
}

// 커밋은 됐는데 답만 못 받았을 때 파일을 지우면 열리지 않는 사진이 남는다.
func TestBoothPhotosSurviveLostCommitReply(t *testing.T) {
	a := newDBApp(t)
	a.Cfg.PhotoDir = t.TempDir()
	a.UploadLimiter = ratelimit.New(10, time.Minute)
	me, _ := newTestCouple(t, a)
	jam := decode[Jam](t, call(t, a.HandleCreateJam, me, http.MethodPost, "/api/booth/jams", []byte(`{"layout":"s4"}`), ""))
	for name, send := range map[string]func() *httptest.ResponseRecorder{
		"네컷": func() *httptest.ResponseRecorder {
			return call(t, a.HandleCreateSheet, me, http.MethodPost, "/", sheetJPEG(t), "")
		},
		"같이 찍기 칸": func() *httptest.ResponseRecorder {
			return callSlot(t, a.HandlePutJamSlot, me, http.MethodPut, jam.ID, 0, slotJPEG(t))
		},
		"꾸미며 더한 사진": func() *httptest.ResponseRecorder {
			return call(t, a.HandleAddJamPhoto, me, http.MethodPost, "/", slotJPEG(t), jam.ID)
		},
	} {
		restore := testutil.LoseCommitReply(t, a.App)
		rec := send()
		restore()
		if rec.Code != http.StatusInternalServerError {
			t.Fatalf("%s: 커밋의 답을 못 받았으면 실패로 답해야 한다: %d %s", name, rec.Code, rec.Body)
		}
	}
	rows, err := a.DB.Query(context.Background(), `select id::text from booth_sheets union all select id::text from booth_photos`)
	if err != nil {
		t.Fatal(err)
	}
	ids, err := pgx.CollectRows(rows, pgx.RowTo[string])
	if err != nil || len(ids) != 3 {
		t.Fatalf("셋 다 DB에 남았어야 한다: %v %v", ids, err)
	}
	for _, id := range ids {
		if _, err := os.Stat(filepath.Join(a.Cfg.PhotoDir, id+".jpg")); err != nil {
			t.Errorf("행이 남았으면 파일도 남아야 한다: %v", err)
		}
	}
}
