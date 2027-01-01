package pet

import (
	"crypto/hmac"
	"crypto/sha256"
	"encoding/base64"
	"errors"
	"fmt"
	"net/http"
	"net/url"
	"slices"
	"strconv"
	"strings"
	"time"

	"github.com/jackc/pgx/v5"

	"thread-of-destiny/server/internal/core"
	"thread-of-destiny/server/internal/httpx"
	"thread-of-destiny/server/internal/imaging"
)

// 사진첩. 만나기의 장면을 화면이 그림으로 만들어 올리고, 둘이 같이 본다.

const (
	meetPhotoPage  = 24
	meetPhotoMax   = 200
	meetPhotoDaily = 30
	// 사진 주소는 날이 바뀔 때만 바뀌어서 그보다 오래 두어도 쓰이지 않는다.
	meetPhotoCache = "private, max-age=86400"
)

// 웹이 이보다 작은 JPEG로 만들어 올린다. apps/web의 features/pet/meet/snapshot.ts와 맞춘다.
var meetPhotoGrade = imaging.Grade{Side: 1280, Quality: 90, KeepJPEG: true}

type meetPhoto struct {
	ID        string    `json:"id"`
	Seq       int64     `json:"seq"`
	Mine      bool      `json:"mine"`
	Venue     string    `json:"venue"`
	Width     int       `json:"width"`
	Height    int       `json:"height"`
	CreatedAt time.Time `json:"createdAt"`
	URL       string    `json:"url"`
	ThumbURL  string    `json:"thumbUrl"`
}

// meetPhotoCols의 $1은 보는 사람이다.
const meetPhotoCols = `id::text, seq, user_id = $1, venue, width, height, created_at`

func (a *Service) scanMeetPhoto(row pgx.Row) (meetPhoto, error) {
	var p meetPhoto
	if err := row.Scan(&p.ID, &p.Seq, &p.Mine, &p.Venue, &p.Width, &p.Height, &p.CreatedAt); err != nil {
		return p, err
	}
	if !p.Mine {
		p.Venue = flipVenue(p.Venue)
	}
	p.URL, p.ThumbURL = a.signMeetPhoto(p.ID+".jpg"), a.signMeetPhoto(p.ID+"_thumb.jpg")
	return p, nil
}

// signMeetPhoto는 사진을 볼 수 있는 사람에게만 주는 주소를 만든다. <img>와 앱의 사진 저장은 로그인 토큰을 싣지 못해서 주소에 서명을 싣는다.
// 그날(한국 날짜) 안에는 주소가 같아서 브라우저가 받아 둔 사진을 다시 쓰고, 다음 날이 끝나면 열리지 않는다.
func (a *Service) signMeetPhoto(file string) string {
	day := core.DayOf(a.Now())
	until := time.Date(day.Year(), day.Month(), day.Day()+2, 0, 0, 0, 0, core.KST).Unix()
	return "/api/pet/meet/photos/" + file + "?" + url.Values{"until": {strconv.FormatInt(until, 10)}, "key": {a.meetPhotoKey(file, until)}}.Encode()
}

func (a *Service) meetPhotoKey(file string, until int64) string {
	mac := hmac.New(sha256.New, a.Cfg.JWTSecret)
	fmt.Fprintf(mac, "meet-photo|%s|%d", file, until)
	return base64.RawURLEncoding.EncodeToString(mac.Sum(nil))
}

// GET /api/pet/meet/photos/{file}?until=&key= — signMeetPhoto가 만든 주소로 사진이나 썸네일을 준다.
// 지웠거나 연결이 끊긴 커플의 사진은 주소가 남아 있어도 행이 없어서 열리지 않는다.
func (a *Service) HandleGetMeetPhotoFile(w http.ResponseWriter, r *http.Request) error {
	gone := httpx.Error(http.StatusNotFound, "사진을 찾지 못했어요")
	file, query := r.PathValue("file"), r.URL.Query()
	until, err := strconv.ParseInt(query.Get("until"), 10, 64)
	if err != nil || !hmac.Equal([]byte(query.Get("key")), []byte(a.meetPhotoKey(file, until))) || a.Now().Unix() >= until {
		return gone
	}
	id, isThumb := strings.CutSuffix(strings.TrimSuffix(file, ".jpg"), "_thumb")
	var photoID string
	if err := a.DB.QueryRow(r.Context(), `select photo_id::text from meet_photos where id::text = $1`, id).Scan(&photoID); err != nil {
		return httpx.NotFound(err, "사진을 찾지 못했어요")
	}
	w.Header().Set("Cache-Control", meetPhotoCache)
	a.Media.ServePhoto(w, r, photoID, isThumb)
	return nil
}

// GET /api/pet/meet/photos?before=N — 둘이 찍은 사진을 최근 것부터 한 쪽씩 준다. before를 주면 그 차례보다 앞선 것을 준다.
func (a *Service) HandleListMeetPhotos(w http.ResponseWriter, r *http.Request) error {
	var before *int64
	if raw := r.URL.Query().Get("before"); raw != "" {
		n, err := strconv.ParseInt(raw, 10, 64)
		if err != nil || n < 1 {
			return httpx.Error(http.StatusBadRequest, "before는 1 이상의 정수여야 해요")
		}
		before = &n
	}
	ctx, u := r.Context(), core.CurrentUser(r)
	var total int
	if err := a.DB.QueryRow(ctx, `select count(*) from meet_photos where couple_id = $1`, u.CoupleID).Scan(&total); err != nil {
		return err
	}
	rows, err := a.DB.Query(ctx, `select `+meetPhotoCols+` from meet_photos where couple_id = $2 and ($3::bigint is null or seq < $3) order by seq desc limit $4`,
		u.ID, u.CoupleID, before, meetPhotoPage+1)
	if err != nil {
		return err
	}
	items, err := pgx.CollectRows(rows, func(row pgx.CollectableRow) (meetPhoto, error) { return a.scanMeetPhoto(row) })
	if err != nil {
		return err
	}
	hasMore := len(items) > meetPhotoPage
	if hasMore {
		items = items[:meetPhotoPage]
	}
	return httpx.WriteJSON(w, http.StatusOK, map[string]any{"items": items, "hasMore": hasMore, "total": total})
}

// POST /api/pet/meet/photos?id=&venue= — 찍은 사진을 남긴다. 본문은 사진 바이트 그대로다. 같은 id로 다시 보내면 남아 있는 것을 돌려준다.
// 푸시는 보내지 않고, 상대 화면은 변경 번호로 사진첩을 다시 받을 뿐이다.
func (a *Service) HandleKeepMeetPhoto(w http.ResponseWriter, r *http.Request) error {
	id, venue := r.URL.Query().Get("id"), r.URL.Query().Get("venue")
	if !meetTalkID.MatchString(id) || !slices.Contains(meetVenues, venue) {
		return httpx.Error(http.StatusBadRequest, "사진을 남기지 못했어요. 다시 해 주세요")
	}
	ctx, u, now := r.Context(), core.CurrentUser(r), a.Now()
	if wait, ok := a.MeetPhotoLimiter.Allow(u.ID, now); !ok {
		return httpx.TooManyRequests(wait, "사진을 너무 자주 남겼어요. 잠시 뒤에 다시 남겨 주세요")
	}
	processed, err := a.Media.ReceivePhoto(w, r, meetPhotoGrade)
	if err != nil {
		return err
	}
	tx, err := a.DB.Begin(ctx)
	if err != nil {
		return err
	}
	defer tx.Rollback(ctx)
	// 둘이 동시에 남겨도 차례로 세어서 한도를 넘지 않는다.
	if err := lockCouple(ctx, tx, *u.CoupleID); err != nil {
		return err
	}
	kept, err := a.scanMeetPhoto(tx.QueryRow(ctx, `select `+meetPhotoCols+` from meet_photos where id = $2 and couple_id = $3 and user_id = $1`, u.ID, id, u.CoupleID))
	if err == nil {
		return httpx.WriteJSON(w, http.StatusOK, kept)
	}
	if !errors.Is(err, pgx.ErrNoRows) {
		return err
	}
	var count int
	if err := tx.QueryRow(ctx, `select count(*) from meet_photos where couple_id = $1`, u.CoupleID).Scan(&count); err != nil {
		return err
	}
	if count >= meetPhotoMax {
		return httpx.Error(http.StatusConflict, fmt.Sprintf("사진첩이 가득 찼어요. 둘이 합쳐 %d장까지 남길 수 있으니 사진을 지우고 다시 남겨 주세요", meetPhotoMax))
	}
	day := core.DayOf(now)
	// 자정 앞에 보낸 사진이 늦게 처리되면 오늘 수로 센다.
	tag, err := tx.Exec(ctx, `insert into meet_photo_days as d (user_id, day, count) values ($1, $2, 1)
		on conflict (user_id) do update set day = greatest(d.day, excluded.day), count = case when d.day >= excluded.day then d.count + 1 else 1 end
		where d.day < excluded.day or d.count < $3`, u.ID, day, meetPhotoDaily)
	if err != nil {
		return err
	}
	if tag.RowsAffected() == 0 {
		tomorrow := time.Date(day.Year(), day.Month(), day.Day()+1, 0, 0, 0, 0, core.KST)
		return httpx.TooManyRequests(tomorrow.Sub(now), fmt.Sprintf("사진은 하루에 %d장까지 남길 수 있어요. 내일 또 찍어 주세요", meetPhotoDaily))
	}
	kept, err = a.scanMeetPhoto(tx.QueryRow(ctx, `insert into meet_photos (id, couple_id, user_id, venue, width, height, bytes, created_at) values ($2, $3, $1, $4, $5, $6, $7, $8)
		on conflict (id) do nothing returning `+meetPhotoCols, u.ID, id, u.CoupleID, venue, processed.Width, processed.Height, processed.Size(), now))
	if err != nil {
		return httpx.NoRows(err, http.StatusConflict, "사진을 남기지 못했어요. 다시 해 주세요")
	}
	var photoID string
	if err := tx.QueryRow(ctx, `select photo_id::text from meet_photos where id = $1`, id).Scan(&photoID); err != nil {
		return err
	}
	if err := a.Media.WritePhotoFiles(photoID, processed); err != nil {
		return err
	}
	if err := tx.Commit(ctx); err != nil {
		// 답만 못 받고 DB에는 남았을 수 있어서 파일을 지우지 않는다. 정말 남지 않았으면 SweepPhotos가 지운다.
		return err
	}
	return httpx.WriteJSON(w, http.StatusCreated, kept)
}

// DELETE /api/pet/meet/photos/{id} — 내가 찍은 사진을 파일까지 지운다. 상대가 찍은 사진은 404다.
func (a *Service) HandleDeleteMeetPhoto(w http.ResponseWriter, r *http.Request) error {
	u := core.CurrentUser(r)
	var photoID string
	if err := a.DB.QueryRow(r.Context(), `delete from meet_photos where id::text = $1 and couple_id = $2 and user_id = $3 returning photo_id::text`,
		r.PathValue("id"), u.CoupleID, u.ID).Scan(&photoID); err != nil {
		return httpx.NotFound(err, "지울 사진을 찾지 못했어요")
	}
	a.Media.RemovePhotoFiles(photoID)
	return httpx.NoContent(w)
}
