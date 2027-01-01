package pet

import (
	"bytes"
	"context"
	"image"
	"image/jpeg"
	"image/png"
	"net/http"
	"net/http/httptest"
	"os"
	"strings"
	"testing"
	"time"

	"thread-of-destiny/server/internal/core"
	"thread-of-destiny/server/internal/httpx"
	"thread-of-destiny/server/internal/media"
	"thread-of-destiny/server/internal/testutil"
)

type photoList struct {
	Items   []meetPhoto `json:"items"`
	HasMore bool        `json:"hasMore"`
	Total   int         `json:"total"`
}

func newPhotoApp(t *testing.T) *Service {
	a := newDBApp(t)
	a.Cfg.PhotoDir = t.TempDir()
	a.Media = &media.Service{App: a.App}
	return a
}

// snapOf는 긴 변이 side인 JPEG다. 길쭉하게 만들어서 -race로 돌려도 금방 줄인다.
func snapOf(t *testing.T, side int) []byte {
	t.Helper()
	var buf bytes.Buffer
	if err := jpeg.Encode(&buf, image.NewRGBA(image.Rect(0, 0, 24, side)), nil); err != nil {
		t.Fatal(err)
	}
	return buf.Bytes()
}

func snap(a *Service, u core.User, n int, venue string, body []byte) *httptest.ResponseRecorder {
	r := httptest.NewRequest(http.MethodPost, "/?id="+talkID(n)+"&venue="+venue, bytes.NewReader(body))
	r = r.WithContext(context.WithValue(r.Context(), core.CtxKey{}, u))
	rec := httptest.NewRecorder()
	httpx.Handler(a.HandleKeepMeetPhoto).ServeHTTP(rec, r)
	return rec
}

func listPhotos(t *testing.T, a *Service, u core.User, query string) photoList {
	t.Helper()
	return decodeOK[photoList](t, callAt(a.HandleListMeetPhotos, u, "", "", query))
}

func photoFileCount(t *testing.T, a *Service) int {
	t.Helper()
	files, err := os.ReadDir(a.Cfg.PhotoDir)
	if err != nil {
		t.Fatal(err)
	}
	return len(files)
}

func TestKeepMeetPhoto(t *testing.T) {
	a := newPhotoApp(t)
	me, mate := newTestCouple(t, a)
	body := snapOf(t, meetPhotoGrade.Side)

	for range 2 {
		if rec := snap(a, me, 1, "myHome", body); rec.Code >= 300 {
			t.Fatalf("같은 id로 다시 보내도 받아야 한다: %d %s", rec.Code, rec.Body)
		}
	}
	mine, theirs := listPhotos(t, a, me, ""), listPhotos(t, a, mate, "")
	if mine.Total != 1 || len(mine.Items) != 1 || photoFileCount(t, a) != 2 {
		t.Fatalf("한 번만 남아야 한다: %+v, 파일 %d개", mine, photoFileCount(t, a))
	}
	if got := mine.Items[0]; !got.Mine || got.Venue != "myHome" || got.Height != meetPhotoGrade.Side {
		t.Fatalf("찍은 사람에게: %+v", got)
	}
	if got := theirs.Items[0]; got.Mine || got.Venue != "partnerHome" {
		t.Fatalf("찍은 사람의 집은 상대에게 상대의 집이어야 한다: %+v", got)
	}

	if rec := snap(a, mate, 1, "myHome", body); rec.Code != http.StatusConflict || photoFileCount(t, a) != 2 {
		t.Fatalf("상대가 쓴 id로는 남길 수 없어야 한다: %d", rec.Code)
	}
}

func TestKeepMeetPhotoChecksTheUpload(t *testing.T) {
	a := newPhotoApp(t)
	me, _ := newTestCouple(t, a)
	if rec := snap(a, me, 1, "moon", snapOf(t, 40)); rec.Code != http.StatusBadRequest {
		t.Fatalf("모르는 장소: %d", rec.Code)
	}
	if rec := snap(a, me, 1, "park", []byte("<svg onload=alert(1)>")); rec.Code != http.StatusBadRequest {
		t.Fatalf("사진이 아닌 것: %d", rec.Code)
	}
	r := httptest.NewRequest(http.MethodPost, "/?id=..%2F..%2Fetc&venue=park", bytes.NewReader(snapOf(t, 40)))
	rec := httptest.NewRecorder()
	httpx.Handler(a.HandleKeepMeetPhoto).ServeHTTP(rec, r.WithContext(context.WithValue(r.Context(), core.CtxKey{}, me)))
	if rec.Code != http.StatusBadRequest {
		t.Fatalf("id 꼴이 아닌 것: %d", rec.Code)
	}
	if photoFileCount(t, a) != 0 {
		t.Fatal("거절한 사진의 파일이 남으면 안 된다")
	}

	var big bytes.Buffer
	if err := png.Encode(&big, image.NewRGBA(image.Rect(0, 0, 24, meetPhotoGrade.Side*2))); err != nil {
		t.Fatal(err)
	}
	if rec := snap(a, me, 1, "park", big.Bytes()); rec.Code != http.StatusCreated {
		t.Fatalf("큰 PNG: %d %s", rec.Code, rec.Body)
	}
	if got := listPhotos(t, a, me, "").Items[0]; got.Height != meetPhotoGrade.Side {
		t.Fatalf("긴 변을 줄여야 한다: %+v", got)
	}
}

func TestMeetPhotoLimits(t *testing.T) {
	a := newPhotoApp(t)
	me, mate := newTestCouple(t, a)
	now := time.Date(2027, 1, 1, 12, 0, 0, 0, core.KST)
	a.Now = func() time.Time { return now }
	body := snapOf(t, 40)
	ctx := context.Background()

	for n := range meetPhotoDaily {
		if rec := snap(a, me, n, "park", body); rec.Code != http.StatusCreated {
			t.Fatalf("%d번째: %d %s", n+1, rec.Code, rec.Body)
		}
	}
	if rec := callAt(a.HandleDeleteMeetPhoto, me, "id", talkID(0), ""); rec.Code != http.StatusNoContent {
		t.Fatalf("지우기: %d %s", rec.Code, rec.Body)
	}
	if rec := snap(a, me, 500, "park", body); rec.Code != http.StatusTooManyRequests || !strings.Contains(rec.Body.String(), "하루에 30장") {
		t.Fatalf("지워도 하루에 남긴 수는 줄지 않아야 한다: %d %s", rec.Code, rec.Body)
	}
	if rec := snap(a, mate, 501, "park", body); rec.Code != http.StatusCreated {
		t.Fatalf("상대는 따로 세어야 한다: %d %s", rec.Code, rec.Body)
	}

	first := listPhotos(t, a, me, "")
	if len(first.Items) != meetPhotoPage || !first.HasMore || first.Total != meetPhotoDaily || first.Items[0].ID != talkID(501) {
		t.Fatalf("첫 쪽: %d장, 더 있음 %v, 모두 %d장", len(first.Items), first.HasMore, first.Total)
	}
	a.Notifying.Wait()
	now = now.AddDate(0, 0, 1)
	if _, err := a.DB.Exec(ctx, `insert into meet_photos (id, couple_id, user_id, venue, width, height, bytes, created_at)
		select gen_random_uuid(), $1, $2, 'park', 30, 40, 1, $3 from generate_series(1, $4)`, me.CoupleID, me.ID, now, meetPhotoMax-meetPhotoDaily); err != nil {
		t.Fatal(err)
	}
	files := photoFileCount(t, a)
	if rec := snap(a, mate, 502, "park", body); rec.Code != http.StatusConflict || !strings.Contains(rec.Body.String(), "200장까지") || photoFileCount(t, a) != files {
		t.Fatalf("사진첩이 가득 차면 막아야 한다: %d %s", rec.Code, rec.Body)
	}
	if rec := callAt(a.HandleDeleteMeetPhoto, me, "id", talkID(1), ""); rec.Code != http.StatusNoContent {
		t.Fatalf("지우기: %d", rec.Code)
	}
	if rec := snap(a, me, 503, "park", body); rec.Code != http.StatusCreated {
		t.Fatalf("자리가 나고 날이 바뀌면 다시 남겨야 한다: %d %s", rec.Code, rec.Body)
	}
}

// 자정 앞에 보낸 사진이 자정 뒤에 남긴 사진보다 늦게 처리되면 오늘 수로 센다. 날짜를 되돌리면 오늘 센 수가 사라진다.
func TestLateMeetPhotoCountsForToday(t *testing.T) {
	a := newPhotoApp(t)
	me, _ := newTestCouple(t, a)
	midnight := time.Date(2027, 1, 2, 0, 0, 0, 0, core.KST)
	now := midnight.Add(-time.Millisecond)
	a.Now = func() time.Time { return now }
	if _, err := a.DB.Exec(context.Background(), `insert into meet_photo_days (user_id, day, count) values ($1, '2027-01-02', $2)`, me.ID, meetPhotoDaily-1); err != nil {
		t.Fatal(err)
	}
	body := snapOf(t, 40)
	if rec := snap(a, me, 1, "park", body); rec.Code != http.StatusCreated {
		t.Fatalf("아직 한 장 남았다: %d %s", rec.Code, rec.Body)
	}
	for _, at := range []time.Time{now, midnight} {
		now = at
		if rec := snap(a, me, 2, "park", body); rec.Code != http.StatusTooManyRequests {
			t.Fatalf("%v: 오늘 남길 수를 넘겼다: %d %s", at, rec.Code, rec.Body)
		}
	}
}

// 커밋은 됐는데 답만 못 받았을 때 파일을 지우면 사진첩에 열리지 않는 사진이 남는다.
func TestMeetPhotoSurvivesLostCommitReply(t *testing.T) {
	a := newPhotoApp(t)
	me, _ := newTestCouple(t, a)
	body := snapOf(t, 40)
	restore := testutil.LoseCommitReply(t, a.App)
	if rec := snap(a, me, 1, "park", body); rec.Code != http.StatusInternalServerError {
		t.Fatalf("커밋의 답을 못 받았으면 실패로 답해야 한다: %d %s", rec.Code, rec.Body)
	}
	restore()
	if list := listPhotos(t, a, me, ""); list.Total != 1 || photoFileCount(t, a) != 2 {
		t.Fatalf("행이 남았으면 파일도 남아야 한다: %d장, 파일 %d개", list.Total, photoFileCount(t, a))
	}
	if rec := snap(a, me, 1, "park", body); rec.Code != http.StatusOK {
		t.Fatalf("같은 id로 다시 보내면 남은 사진을 줘야 한다: %d %s", rec.Code, rec.Body)
	}
}
