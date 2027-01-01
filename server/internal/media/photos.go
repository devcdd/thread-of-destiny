package media

import (
	"bytes"
	"context"
	"errors"
	"fmt"
	"log"
	"net/http"
	"os"
	"path/filepath"
	"regexp"
	"sync"
	"time"

	"github.com/jackc/pgx/v5"

	"thread-of-destiny/server/internal/core"
	"thread-of-destiny/server/internal/httpx"
	"thread-of-destiny/server/internal/imaging"
)

type Photo struct {
	ID       string `json:"id"`
	URL      string `json:"url"`
	ThumbURL string `json:"thumbUrl"`
	Width    int    `json:"width"`
	Height   int    `json:"height"`
}

func PhotoURLs(id string) (full, thumb string) {
	return "/api/photos/" + id + ".jpg", "/api/photos/" + id + "_thumb.jpg"
}

// ThumbURLOf는 썸네일만 필요한 곳에 줄 주소다. 사진이 없으면 빈 문자열이다.
func ThumbURLOf(id *string) string {
	if id == nil {
		return ""
	}
	_, thumb := PhotoURLs(*id)
	return thumb
}

// PhotoGrade는 올린 사람의 등급에 맞는 본 사진 크기와 품질이다. 올릴 때 정해지고 등급이 바뀌어도 올려 둔 사진은 그대로다.
func PhotoGrade(u core.User) imaging.Grade {
	if u.PremiumLevel.AtLeast(core.LevelSuper) {
		return imaging.GradeSuper
	}
	return imaging.GradeFull
}

// ReceivePhoto는 본문으로 온 사진 원본을 받아 grade에 맞춘 본 사진과 썸네일 두 크기로 줄인다.
func (a *Service) ReceivePhoto(w http.ResponseWriter, r *http.Request, grade imaging.Grade) (imaging.Photo, error) {
	ctx := r.Context()
	releaseUpload, err := Acquire(ctx, a.UploadSlots)
	if err != nil {
		return imaging.Photo{}, err
	}
	defer releaseUpload()
	data, err := ReadUpload(w, r)
	if err != nil {
		return imaging.Photo{}, err
	}
	releasePhoto, err := Acquire(ctx, a.PhotoSlots)
	if err != nil {
		return imaging.Photo{}, err
	}
	// 디코더가 패닉을 내도 자리가 새지 않게 defer로 돌려준다.
	processed, err := func() (imaging.Photo, error) {
		defer releasePhoto()
		return imaging.ProcessPhoto(data, grade)
	}()
	if err != nil {
		return imaging.Photo{}, httpx.BadRequest(err)
	}
	return processed, nil
}

// Acquire는 slots에서 자리 하나를 기다려 잡는다. 기다리는 동안 요청이 끊기면 httpx.ErrGone이다. slots가 nil이면 바로 지나간다.
func Acquire(ctx context.Context, slots chan struct{}) (release func(), err error) {
	if slots == nil {
		return func() {}, nil
	}
	select {
	case slots <- struct{}{}:
	case <-ctx.Done():
		return nil, httpx.ErrGone
	}
	var once sync.Once
	return func() { once.Do(func() { <-slots }) }, nil
}

// ReadUpload는 사진 원본 본문을 읽는다. Content-Length만큼 미리 잡아서 io.ReadAll처럼 버퍼를 두 배씩 늘리지 않는다.
func ReadUpload(w http.ResponseWriter, r *http.Request) ([]byte, error) {
	var buf bytes.Buffer
	if n := r.ContentLength; n > 0 && n <= imaging.MaxBytes {
		buf.Grow(int(n) + bytes.MinRead)
	}
	_, err := buf.ReadFrom(http.MaxBytesReader(w, r.Body, imaging.MaxBytes))
	if _, ok := errors.AsType[*http.MaxBytesError](err); ok {
		return nil, httpx.Error(http.StatusRequestEntityTooLarge, fmt.Sprintf("사진은 %dMB까지 올릴 수 있어요", imaging.MaxBytes>>20))
	}
	if err != nil {
		return nil, httpx.Error(http.StatusBadRequest, "사진을 받지 못했어요. 다시 올려 주세요")
	}
	return buf.Bytes(), nil
}

func (a *Service) photoPath(name string) string { return filepath.Join(a.Cfg.PhotoDir, name) }

func (a *Service) WritePhotoFiles(id string, p imaging.Photo) error {
	for name, data := range map[string][]byte{id + ".jpg": p.Full, id + "_thumb.jpg": p.Thumb} {
		if err := WriteFile(a.photoPath(name), data); err != nil {
			a.RemovePhotoFiles(id)
			return err
		}
	}
	return nil
}

// WriteFile은 path.tmp에 다 쓴 뒤 이름을 바꿔서 쓰다 만 파일이 path로 보이지 않게 한다. 실패했을 때 남은 .tmp는 부른 쪽이 지운다.
func WriteFile(path string, data []byte) error {
	if err := os.WriteFile(path+".tmp", data, 0o644); err != nil {
		return err
	}
	return os.Rename(path+".tmp", path)
}

func (a *Service) RemovePhotoFiles(id string) {
	for _, name := range []string{id + ".jpg", id + "_thumb.jpg", id + ".jpg.tmp", id + "_thumb.jpg.tmp"} {
		_ = os.Remove(a.photoPath(name))
	}
}

const uuidPattern = `[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}`

var photoFileName = regexp.MustCompile(`^` + uuidPattern + `(_thumb)?\.jpg$`)

// 서버가 만드는 사진 파일 이름. 쓰다 만 .tmp까지 포함한다. 첫 묶음이 사진 id다.
var photoFileOnDisk = regexp.MustCompile(`^(` + uuidPattern + `)(_thumb)?\.jpg(\.tmp)?$`)

// 이보다 새 파일은 지우지 않는다. 업로드는 파일을 먼저 쓰고 DB에 커밋해서, 막 쓴 파일은 아직 DB에 없을 수 있다.
const orphanPhotoMinAge = time.Hour

// SweepPhotos는 DB에 없는 사진 파일을 지운다. 사진 행을 지운 뒤 파일 삭제가 실패하거나 그 사이 서버가 꺼지면 파일만 남는다.
func (a *Service) SweepPhotos(ctx context.Context) error {
	removed, err := SweepDir(a.Cfg.PhotoDir, photoFileOnDisk, a.Now(), a.idsIn(ctx, `select id::text from entry_photos where id = any($1::uuid[])
		union all select id::text from draft_photos where id = any($1::uuid[])
		union all select photo_id::text from food_items where photo_id = any($1::uuid[])
		union all select photo_id::text from play_items where photo_id = any($1::uuid[])
		union all select photo_id::text from bucket_items where photo_id = any($1::uuid[])
		union all select id::text from booth_sheets where id = any($1::uuid[])
		union all select id::text from booth_photos where id = any($1::uuid[])
		union all select photo_id::text from meet_photos where photo_id = any($1::uuid[])
		union all select photo_id::text from chat_messages where photo_id = any($1::uuid[])`))
	if removed > 0 {
		log.Printf("photo sweep: DB에 없는 사진 파일 %d개를 지웠습니다", removed)
	}
	return err
}

// idsIn은 SweepDir에 넘길 known을 만든다. query는 $1(uuid[])에 든 id 가운데 DB에 있는 것을 고른다.
func (a *Service) idsIn(ctx context.Context, query string) func(ids []string) (map[string]bool, error) {
	return func(ids []string) (map[string]bool, error) {
		rows, err := a.DB.Query(ctx, query, ids)
		if err != nil {
			return nil, err
		}
		found, err := pgx.CollectRows(rows, pgx.RowTo[string])
		known := make(map[string]bool, len(found))
		for _, id := range found {
			known[id] = true
		}
		return known, err
	}
}

// SweepDir는 dir에서 pattern 꼴이고 orphanPhotoMinAge보다 오래됐는데 known이 모르는 id의 파일을 지운다. pattern의 첫 묶음이 id다.
func SweepDir(dir string, pattern *regexp.Regexp, now time.Time, known func(ids []string) (map[string]bool, error)) (int, error) {
	entries, err := os.ReadDir(dir)
	if err != nil {
		return 0, err
	}
	type candidate struct{ id, name string }
	var (
		candidates []candidate
		ids        []string
		seen       = map[string]bool{}
	)
	for _, e := range entries {
		m := pattern.FindStringSubmatch(e.Name())
		if m == nil || !e.Type().IsRegular() {
			continue
		}
		info, err := e.Info()
		if err != nil || now.Sub(info.ModTime()) < orphanPhotoMinAge {
			continue
		}
		candidates = append(candidates, candidate{id: m[1], name: e.Name()})
		if !seen[m[1]] {
			seen[m[1]] = true
			ids = append(ids, m[1])
		}
	}
	if len(ids) == 0 {
		return 0, nil
	}
	exists, err := known(ids)
	if err != nil {
		return 0, err
	}
	removed := 0
	for _, c := range candidates {
		if exists[c.id] {
			continue
		}
		if err := os.Remove(filepath.Join(dir, c.name)); err == nil {
			removed++
		}
	}
	return removed, nil
}

// 한 번 만들면 바뀌지 않는 파일에 쓴다. 중간 프록시나 CDN이 남에게 내주지 않게 브라우저에만 오래 둔다.
const ImmutableCache = "private, max-age=31536000, immutable"

// ServePhoto는 볼 수 있는 사람인지 부른 쪽이 확인한 사진을 내려 준다. 사진 id를 화면에 주지 않는 기능이 쓴다.
func (a *Service) ServePhoto(w http.ResponseWriter, r *http.Request, id string, isThumb bool) {
	name := id + ".jpg"
	if isThumb {
		name = id + "_thumb.jpg"
	}
	w.Header().Set("X-Content-Type-Options", "nosniff")
	http.ServeFile(w, r, a.photoPath(name))
}

// GET /api/photos/{file} — <img>로 부르는 주소라 토큰 없이 연다. 주소에 uuid가 들어가서 짐작하기 어렵다.
// 파일은 한 번 만들면 바뀌지 않아서 오래 캐시하되, 중간 프록시나 CDN이 남에게 내주지 않게 브라우저에만 둔다.
func (a *Service) HandleGetPhoto(w http.ResponseWriter, r *http.Request) error {
	name := r.PathValue("file")
	if !photoFileName.MatchString(name) {
		http.NotFound(w, r)
		return nil
	}
	w.Header().Set("Cache-Control", ImmutableCache)
	w.Header().Set("X-Content-Type-Options", "nosniff")
	http.ServeFile(w, r, a.photoPath(name))
	return nil
}
