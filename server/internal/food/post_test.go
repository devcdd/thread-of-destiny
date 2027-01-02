package food

import (
	"bytes"
	"context"
	"encoding/json"
	"io"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strconv"
	"strings"
	"testing"

	"thread-of-destiny/server/internal/core"
	"thread-of-destiny/server/internal/httpx"
)

// callFood는 h를 부르고 답을 out에 담는다. values는 경로 변수의 이름과 값을 번갈아 적은 것이다.
func callFood(t *testing.T, h httpx.Handler, u core.User, target string, body io.Reader, out any, values ...string) int {
	t.Helper()
	r := httptest.NewRequest(http.MethodPost, target, body)
	for i := 0; i < len(values); i += 2 {
		r.SetPathValue(values[i], values[i+1])
	}
	rec := httptest.NewRecorder()
	h.ServeHTTP(rec, r.WithContext(context.WithValue(r.Context(), core.CtxKey{}, u)))
	if out != nil && rec.Code < 300 {
		if err := json.Unmarshal(rec.Body.Bytes(), out); err != nil {
			t.Fatal(err)
		}
	}
	return rec.Code
}

func photoIDsOf(f FoodItem) string {
	ids := make([]string, len(f.Photos))
	for i, p := range f.Photos {
		ids[i] = p.ID
	}
	return strings.Join(ids, ",")
}

func TestFoodPhotosKeepCover(t *testing.T) {
	a := newDBApp(t)
	a.Cfg.PhotoDir = t.TempDir()
	me, partner := newTestCouple(t, a)
	stranger, _ := newTestCouple(t, a)
	ctx := context.Background()
	var food, wish FoodItem
	callFood(t, a.HandleCreateFood, me, "/", strings.NewReader(`{"name":"마라탕","memo":"","eatenDays":["2026-05-05"]}`), &food)
	callFood(t, a.HandleCreateFood, me, "/", strings.NewReader(`{"name":"초밥","memo":""}`), &wish)
	add := func(u core.User, id string) int {
		return callFood(t, a.HandleAddFoodPhoto, u, "/", bytes.NewReader(testJPEG(t)), &food, "id", id)
	}
	isOnDisk := func(id string) bool {
		_, err := os.Stat(filepath.Join(a.Cfg.PhotoDir, id+".jpg"))
		return err == nil
	}
	wantCover := func(what string) {
		t.Helper()
		var cover *string
		if err := a.DB.QueryRow(ctx, `select photo_id::text from food_items where id::text = $1`, food.ID).Scan(&cover); err != nil {
			t.Fatal(err)
		}
		if (cover == nil) != (food.Photo == nil) || cover != nil && (*cover != food.Photo.ID || *cover != food.Photos[0].ID) {
			t.Fatalf("%s: 대표 사진이 첫 사진과 다릅니다: %v %+v", what, cover, food.Photos)
		}
	}
	if code := add(me, wish.ID); code != http.StatusBadRequest {
		t.Fatalf("안 먹은 음식에는 사진을 넣지 못해야 합니다: %d", code)
	}
	if code := add(stranger, food.ID); code != http.StatusNotFound {
		t.Fatalf("다른 커플은 사진을 넣지 못해야 합니다: %d", code)
	}
	for range 3 {
		if code := add(partner, food.ID); code != http.StatusCreated {
			t.Fatalf("사진 추가 = %d", code)
		}
	}
	first, second, third := food.Photos[0].ID, food.Photos[1].ID, food.Photos[2].ID
	wantCover("추가")

	callFood(t, a.HandleOrderFoodPhotos, me, "/", strings.NewReader(`{"photoIds":["`+third+`","`+first+`"]}`), &food, "id", food.ID)
	if got := photoIDsOf(food); got != third+","+first+","+second {
		t.Fatalf("보내지 않은 사진은 뒤에 남아야 합니다: %s", got)
	}
	wantCover("순서")
	if code := callFood(t, a.HandleRemoveFoodPhoto, me, "/", nil, &food, "id", food.ID, "photoId", third); code != http.StatusOK || photoIDsOf(food) != first+","+second || isOnDisk(third) {
		t.Fatalf("한 장만 빠지고 파일도 지워져야 합니다: %d %s", code, photoIDsOf(food))
	}
	wantCover("빼기")
	if code := callFood(t, a.HandleRemoveFoodPhoto, me, "/", nil, nil, "id", food.ID, "photoId", third); code != http.StatusNotFound {
		t.Fatalf("없는 사진을 빼면 404여야 합니다: %d", code)
	}

	callFood(t, a.HandlePutFoodPhoto, me, "/", bytes.NewReader(testJPEG(t)), &food, "id", food.ID)
	if len(food.Photos) != 2 || food.Photos[1].ID != second || food.Photos[0].ID == first || isOnDisk(first) {
		t.Fatalf("예전 화면은 대표 사진만 바꿔야 합니다: %s", photoIDsOf(food))
	}
	wantCover("예전 화면의 바꾸기")
	callFood(t, a.HandleDeleteFoodPhoto, me, "/", nil, &food, "id", food.ID)
	if photoIDsOf(food) != second {
		t.Fatalf("예전 화면은 대표 사진만 빼야 합니다: %s", photoIDsOf(food))
	}
	for len(food.Photos) < foodPhotosMax {
		if code := add(me, food.ID); code != http.StatusCreated {
			t.Fatalf("사진 추가 = %d", code)
		}
	}
	if code := add(me, food.ID); code != http.StatusBadRequest {
		t.Fatalf("정한 수를 넘기면 막아야 합니다: %d", code)
	}
	files, _ := filepath.Glob(filepath.Join(a.Cfg.PhotoDir, "*.jpg"))
	if len(files) != 2*foodPhotosMax {
		t.Fatalf("막힌 사진의 파일이 남았습니다: %d", len(files))
	}
	if code := callFood(t, a.HandleDeleteFood, me, "/", nil, nil, "id", food.ID); code != http.StatusNoContent {
		t.Fatalf("지우기 = %d", code)
	}
	if files, _ := filepath.Glob(filepath.Join(a.Cfg.PhotoDir, "*.jpg")); len(files) != 0 {
		t.Fatalf("음식을 지우면 사진 파일도 모두 지워야 합니다: %v", files)
	}
}

// 사진을 한 장만 아는 버전이 food_items만 고쳐 둔 DB를 다시 열어도 사진이 맞아야 한다.
func TestFoodPhotosFollowOldVersion(t *testing.T) {
	a := newDBApp(t)
	me, _ := newTestCouple(t, a)
	ctx := context.Background()
	schema, err := os.ReadFile("../core/schema.sql")
	if err != nil {
		t.Fatal(err)
	}
	exec := func(sql string, args ...any) {
		t.Helper()
		if _, err := a.DB.Exec(ctx, sql, args...); err != nil {
			t.Fatal(err)
		}
	}
	const old, swapped, kept = "11111111-1111-4111-8111-111111111111", "22222222-2222-4222-8222-222222222222", "33333333-3333-4333-8333-333333333333"
	exec(`insert into food_items (couple_id, author_id, name, no, photo_id, photo_width, photo_height, photo_bytes) values ($1, $2, '마라탕', 1, $3, 20, 30, 5)`, me.CoupleID, me.ID, old)
	want := func(what, ids, cover string) {
		t.Helper()
		exec(string(schema))
		var got, gotCover string
		if err := a.DB.QueryRow(ctx, `select coalesce((select string_agg(id::text, ',' order by position, id) from food_photos), ''), coalesce(photo_id::text, '') from food_items`).Scan(&got, &gotCover); err != nil {
			t.Fatal(err)
		}
		if got != ids || gotCover != cover {
			t.Fatalf("%s: 사진 %q, 대표 %q", what, got, gotCover)
		}
	}
	want("한 장만 넣던 때의 사진", old, old)
	want("다시 시작", old, old)
	exec(`insert into food_photos (id, food_id, position, width, height, bytes) select $1, id, 1, 20, 30, 5 from food_items`, kept)
	exec(`update food_items set photo_id = $1`, swapped)
	want("예전 버전이 바꾼 대표 사진", swapped+","+kept, swapped)
	exec(`update food_items set photo_id = null, photo_width = null, photo_height = null, photo_bytes = null`)
	want("예전 버전이 뺀 대표 사진", kept, kept)
}

// 0.5점 단위만 받던 제약이 남은 DB를 다시 열어도 0.1점 단위가 들어가야 한다.
func TestFoodRatingByTenth(t *testing.T) {
	a := newDBApp(t)
	me, _ := newTestCouple(t, a)
	ctx := context.Background()
	schema, err := os.ReadFile("../core/schema.sql")
	if err != nil {
		t.Fatal(err)
	}
	for _, sql := range []string{
		`alter table food_comments drop constraint food_comments_rating_check`,
		`alter table food_comments add constraint food_comments_rating_check check (rating between 0.5 and 5 and rating * 2 = trunc(rating * 2))`,
		string(schema), string(schema),
	} {
		if _, err := a.DB.Exec(ctx, sql); err != nil {
			t.Fatal(err)
		}
	}
	var food FoodItem
	callFood(t, a.HandleCreateFood, me, "/", strings.NewReader(`{"name":"마라탕","memo":"","eatenDays":["2026-05-05"]}`), &food)
	for tenth := 1; tenth <= 50; tenth++ {
		rating := strconv.FormatFloat(float64(tenth)/10, 'f', -1, 64)
		var c, same foodComment
		if code := callFood(t, a.HandleAddFoodComment, me, "/", strings.NewReader(`{"body":"","rating":`+rating+`}`), &c, "id", food.ID); code != http.StatusCreated || ratingText(*c.Rating) != rating+"점" {
			t.Fatalf("%s점 = %d %+v", rating, code, c)
		}
		callFood(t, a.HandleUpdateFoodComment, me, "/", strings.NewReader(`{"body":"","rating":`+rating+`}`), &same, "id", c.ID)
		if same.EditedAt != nil {
			t.Fatalf("%s점을 그대로 저장했는데 수정됨이 붙었습니다", rating)
		}
	}
}

func TestFoodCommentsStayLockedUntilMine(t *testing.T) {
	a := newDBApp(t)
	me, partner := newTestCouple(t, a)
	var food FoodItem
	callFood(t, a.HandleCreateFood, me, "/", strings.NewReader(`{"name":"마라탕","memo":"","eatenDays":["2026-05-05"]}`), &food)
	add := func(u core.User, body string) (c foodComment) {
		t.Helper()
		if code := callFood(t, a.HandleAddFoodComment, u, "/", strings.NewReader(body), &c, "id", food.ID); code != http.StatusCreated {
			t.Fatalf("댓글 = %d", code)
		}
		return c
	}
	look := func(u core.User) (comments []foodComment, rating *float64) {
		t.Helper()
		var got struct {
			Comments []foodComment `json:"comments"`
		}
		var list struct {
			Items []FoodItem `json:"items"`
		}
		callFood(t, a.HandleListFoodComments, u, "/", nil, &got, "id", food.ID)
		callFood(t, a.HandleListFoods, u, "/", nil, &list)
		var eaten FoodItem
		callFood(t, a.HandleUpdateFood, u, "/", strings.NewReader(`{"name":"마라탕","memo":"","eatenDays":["2026-05-05"]}`), &eaten, "id", food.ID)
		if (eaten.Rating == nil) != (list.Items[0].Rating == nil) {
			t.Fatalf("목록과 고친 답의 별점이 다릅니다: %v %v", list.Items[0].Rating, eaten.Rating)
		}
		if item := list.Items[0]; item.RatingLocked != (item.Rating == nil) || eaten.RatingLocked != item.RatingLocked {
			t.Fatalf("매긴 별점을 가렸을 때만 RatingLocked여야 합니다: %+v", item)
		}
		return got.Comments, list.Items[0].Rating
	}
	theirs := add(partner, `{"body":"별로였다","rating":1.5}`)
	comments, rating := look(me)
	if len(comments) != 1 || !comments[0].Locked || comments[0].Body != "" || comments[0].Rating != nil || comments[0].ID != theirs.ID || rating != nil {
		t.Fatalf("내 댓글을 남기기 전에는 상대 댓글과 별점이 가려져야 합니다: %+v %v", comments, rating)
	}
	if comments, rating := look(partner); comments[0].Locked || comments[0].Body != "별로였다" || rating == nil || *rating != 1.5 {
		t.Fatalf("자기 댓글은 보여야 합니다: %+v %v", comments, rating)
	}
	mine := add(me, `{"body":"맛있었다","rating":4.5}`)
	if comments, rating := look(me); len(comments) != 2 || comments[0].Locked || comments[0].Body != "별로였다" || rating == nil || *rating != 3 {
		t.Fatalf("내 댓글을 남기면 열려야 합니다: %+v %v", comments, rating)
	}
	a.Notifying.Wait()
	callFood(t, a.HandleDeleteFoodComment, me, "/", nil, nil, "id", mine.ID)
	if comments, rating := look(me); !comments[0].Locked || rating != nil {
		t.Fatalf("내 댓글을 모두 지우면 다시 가려져야 합니다: %+v %v", comments, rating)
	}
}

func TestFoodComments(t *testing.T) {
	a := newDBApp(t)
	a.Cfg.PhotoDir = t.TempDir()
	if err := os.MkdirAll(a.Media.VoiceDir(), 0o755); err != nil {
		t.Fatal(err)
	}
	me, partner := newTestCouple(t, a)
	stranger, _ := newTestCouple(t, a)
	ctx := context.Background()
	var food, wish FoodItem
	callFood(t, a.HandleCreateFood, me, "/", strings.NewReader(`{"name":"마라탕","memo":"","eatenDays":["2026-05-05"]}`), &food)
	callFood(t, a.HandleCreateFood, me, "/", strings.NewReader(`{"name":"초밥","memo":""}`), &wish)
	add := func(u core.User, id, body string, out *foodComment) int {
		t.Helper()
		return callFood(t, a.HandleAddFoodComment, u, "/", strings.NewReader(body), out, "id", id)
	}
	for body, code := range map[string]int{
		`{"body":" ","rating":null}`: http.StatusBadRequest,
		`{"body":"굿","rating":4.35}`: http.StatusBadRequest,
		`{"body":"굿","rating":0}`:    http.StatusBadRequest,
		`{"body":"굿","rating":5.5}`:  http.StatusBadRequest,
		`{"body":"","rating":-0.5}`:  http.StatusBadRequest,
	} {
		if got := add(me, food.ID, body, nil); got != code {
			t.Errorf("%s = %d", body, got)
		}
	}
	if code := add(me, wish.ID, `{"body":"굿"}`, nil); code != http.StatusBadRequest {
		t.Fatalf("안 먹은 음식에는 댓글을 달지 못해야 합니다: %d", code)
	}
	if code := add(stranger, food.ID, `{"body":"굿"}`, nil); code != http.StatusNotFound {
		t.Fatalf("다른 커플은 댓글을 달지 못해야 합니다: %d", code)
	}

	var text, star, voice foodComment
	if code := add(me, food.ID, `{"body":" 또 먹자 ","rating":3}`, &text); code != http.StatusCreated || text.Body != "또 먹자" || *text.Rating != 3 {
		t.Fatalf("댓글 = %d %+v", code, text)
	}
	if code := add(me, food.ID, `{"body":"","rating":4.5}`, &star); code != http.StatusCreated || *star.Rating != 4.5 {
		t.Fatalf("별점만 = %d %+v", code, star)
	}
	sound := append([]byte{0, 0, 0, 0x1c}, []byte("ftypM4A isom")...)
	if code := callFood(t, a.HandleAddFoodVoiceComment, partner, "/?ms=3000&wave=AQID&rating=4", bytes.NewReader(sound), &voice, "id", food.ID); code != http.StatusCreated || voice.Voice == nil || *voice.Rating != 4 {
		t.Fatalf("음성 = %d %+v", code, voice)
	}
	noteOf := func(u core.User, c foodComment) (note string) {
		t.Helper()
		a.Notifying.Wait()
		if err := a.DB.QueryRow(ctx, `select title || ': ' || body from inbox_items where user_id = $1 and kind = 'comment' and path = $2`, u.ID, "/gifts/foods/"+food.ID+"?comment="+c.ID).Scan(&note); err != nil {
			t.Fatal(err)
		}
		return note
	}
	if note := noteOf(partner, text); note != me.Nickname+"님의 "+food.Name+" 댓글: 내 댓글을 남기면 볼 수 있어요" {
		t.Fatalf("아직 댓글을 안 남긴 상대의 알림에 내용이 보입니다: %q", note)
	}
	if note := noteOf(me, voice); note != partner.Nickname+"님의 "+food.Name+" 댓글: 별점 4점\n음성 댓글을 남겼어요" {
		t.Fatalf("알림 = %q", note)
	}

	var list struct {
		Items []FoodItem `json:"items"`
	}
	load := func() FoodItem {
		t.Helper()
		callFood(t, a.HandleListFoods, me, "/", nil, &list)
		return list.Items[0]
	}
	if got := load(); got.CommentCount != 3 || got.Rating == nil || *got.Rating != 4.25 || !got.UpdatedAt.Equal(food.UpdatedAt) {
		t.Fatalf("평균은 사람마다 마지막 별점만 세고, 댓글은 음식을 고친 때를 바꾸지 않아야 합니다: %+v", got)
	}

	var edited foodComment
	edit := func(u core.User, id, body string) int {
		return callFood(t, a.HandleUpdateFoodComment, u, "/", strings.NewReader(body), &edited, "id", id)
	}
	if code := edit(me, text.ID, `{"body":"또 먹자","rating":3}`); code != http.StatusOK || edited.EditedAt != nil {
		t.Fatalf("그대로면 고친 때가 없어야 합니다: %d %+v", code, edited)
	}
	if code := edit(me, text.ID, `{"body":"또 먹자","rating":null}`); code != http.StatusOK || edited.EditedAt == nil || edited.Rating != nil {
		t.Fatalf("별점을 빼면 고친 것입니다: %d %+v", code, edited)
	}
	if code := edit(partner, voice.ID, `{"body":"몰래","rating":5}`); code != http.StatusOK || edited.Body != "" || *edited.Rating != 5 {
		t.Fatalf("음성 댓글은 별점만 바뀌어야 합니다: %d %+v", code, edited)
	}
	if code := edit(partner, text.ID, `{"body":"몰래"}`); code != http.StatusNotFound {
		t.Fatalf("상대 댓글은 고치지 못해야 합니다: %d", code)
	}
	if code := callFood(t, a.HandleLikeFoodComment, me, "/", nil, nil, "id", text.ID); code != http.StatusBadRequest {
		t.Fatalf("내 댓글에는 하트를 누르지 못해야 합니다: %d", code)
	}
	if code := callFood(t, a.HandleLikeFoodComment, stranger, "/", nil, nil, "id", text.ID); code != http.StatusNotFound {
		t.Fatalf("다른 커플의 하트 = %d", code)
	}
	callFood(t, a.HandleLikeFoodComment, partner, "/", nil, nil, "id", text.ID)
	var comments struct {
		Comments []foodComment `json:"comments"`
	}
	callFood(t, a.HandleListFoodComments, me, "/", nil, &comments, "id", food.ID)
	if len(comments.Comments) != 3 || !comments.Comments[0].Liked || comments.Comments[1].Liked {
		t.Fatalf("댓글 목록 = %+v", comments.Comments)
	}
	comments.Comments = nil
	callFood(t, a.HandleListFoodComments, stranger, "/", nil, &comments, "id", food.ID)
	if len(comments.Comments) != 0 {
		t.Fatal("다른 커플에게 댓글이 보입니다")
	}

	if code := callFood(t, a.HandleDeleteFoodComment, partner, "/", nil, nil, "id", text.ID); code != http.StatusNotFound {
		t.Fatalf("상대 댓글은 지우지 못해야 합니다: %d", code)
	}
	if code := callFood(t, a.HandleDeleteFoodComment, me, "/", nil, nil, "id", text.ID); code != http.StatusNoContent || load().CommentCount != 2 {
		t.Fatalf("내 댓글 지우기 = %d", code)
	}
	callFood(t, a.HandleDeleteFood, me, "/", nil, nil, "id", food.ID)
	if files, _ := os.ReadDir(a.Media.VoiceDir()); len(files) != 0 {
		t.Fatalf("음식을 지우면 녹음 파일도 지워야 합니다: %d개", len(files))
	}
}
