package food

import (
	"context"
	"errors"
	"log/slog"
	"math"
	"net/http"
	"slices"
	"strconv"
	"strings"
	"time"

	"github.com/jackc/pgx/v5"

	"thread-of-destiny/server/internal/core"
	"thread-of-destiny/server/internal/httpx"
	"thread-of-destiny/server/internal/media"
)

const foodCommentNotFound = "댓글을 찾지 못했어요"

const foodCommentMaxBytes = 8 << 10

// foodComment는 먹은 음식에 단 댓글이다. 글, 별점, 음성 가운데 하나는 있다.
type foodComment struct {
	ID       string `json:"id"`
	AuthorID string `json:"authorId"`
	// 음성 댓글이거나 별점만 남겼으면 비어 있다.
	Body string `json:"body"`
	// 0.1부터 5까지 0.1점씩. 안 매겼으면 null
	Rating    *float64  `json:"rating"`
	CreatedAt time.Time `json:"createdAt"`
	// 고친 적이 없으면 null이다.
	EditedAt *time.Time   `json:"editedAt"`
	Voice    *media.Voice `json:"voice"`
	// 댓글 쓴 사람의 상대가 하트를 눌렀으면 true다. 내 댓글에는 누를 수 없어서 누른 사람은 언제나 상대다.
	Liked bool `json:"liked"`
	// 상대 댓글인데 내가 아직 댓글을 남기지 않아서 내용을 가렸으면 true다. 이때 글, 별점, 음성은 비어 있다.
	Locked  bool `json:"locked"`
	voiceID string
}

const foodCommentCols = `id::text, user_id::text, body, rating::double precision, created_at, edited_at, voice_id::text, voice_ms, voice_ext, voice_wave, liked`

func scanFoodComment(row pgx.Row) (foodComment, error) {
	var (
		c         foodComment
		voiceID   *string
		voiceMs   *int
		voiceExt  *string
		voiceWave []byte
	)
	if err := row.Scan(&c.ID, &c.AuthorID, &c.Body, &c.Rating, &c.CreatedAt, &c.EditedAt, &voiceID, &voiceMs, &voiceExt, &voiceWave, &c.Liked); err != nil {
		return foodComment{}, err
	}
	if voiceID != nil && voiceMs != nil && voiceExt != nil {
		c.voiceID = *voiceID
		c.Voice = &media.Voice{URL: media.VoiceURL(*voiceID, *voiceExt), DurationMs: *voiceMs, Wave: voiceWave}
	}
	return c, nil
}

// checkRating은 별점이 0.1부터 5까지 0.1점 단위인지 본다. nil이면 안 매긴 것이다.
func checkRating(rating *float64) error {
	if rating == nil {
		return nil
	}
	// 1.1 * 10처럼 소수 셈의 끝자리가 어긋나서 정수인지 바로 보지 않는다.
	tenths := math.Round(*rating * 10)
	if math.Abs(*rating*10-tenths) > 1e-9 || tenths < 1 || tenths > 50 {
		return errors.New("별점은 0.1점부터 5점까지 0.1점씩 매길 수 있어요")
	}
	return nil
}

// cleanFoodComment는 별점만 남기는 댓글이 있어서, 별점이 있으면 빈 글도 받는다.
func cleanFoodComment(text string, rating *float64) (string, error) {
	if err := checkRating(rating); err != nil {
		return "", err
	}
	if rating != nil && strings.TrimSpace(text) == "" {
		return "", nil
	}
	return core.CleanBody(text, core.CommentMaxRunes)
}

type foodCommentInput struct {
	Body   string   `json:"body"`
	Rating *float64 `json:"rating"`
}

func foodCommentPath(foodID, commentID string) string {
	return "/gifts/foods/" + foodID + "?comment=" + commentID
}

func ratingText(rating float64) string { return strconv.FormatFloat(rating, 'f', -1, 64) + "점" }

// lockFoodComments는 viewerID가 댓글을 남기기 전이면 상대 댓글에서 쓴 사람과 때만 남긴다.
func lockFoodComments(list []foodComment, viewerID string) {
	if slices.ContainsFunc(list, func(c foodComment) bool { return c.AuthorID == viewerID }) {
		return
	}
	for i, c := range list {
		list[i] = foodComment{ID: c.ID, AuthorID: c.AuthorID, CreatedAt: c.CreatedAt, Locked: true}
	}
}

func (a *Service) notifyFoodComment(ctx context.Context, u core.User, foodID string, c foodComment) {
	body := core.Clip(c.Body)
	if c.Voice != nil {
		body = "음성 댓글을 남겼어요"
	}
	if c.Rating != nil {
		body = strings.TrimSpace("별점 " + ratingText(*c.Rating) + "\n" + body)
	}
	title := u.Nickname + "님의 댓글"
	var name string
	var canSee bool
	if err := a.DB.QueryRow(ctx, `select f.name, exists(select 1 from food_comments c where c.food_id = f.id and c.user_id <> $2) from food_items f where f.id::text = $1`, foodID, u.ID).Scan(&name, &canSee); err != nil {
		slog.Error("food comment lock", "err", err)
	} else {
		title = u.Nickname + "님의 " + name + " 댓글"
	}
	if !canSee {
		body = "내 댓글을 남기면 볼 수 있어요"
	}
	a.NotifyPartner(u, core.PushNote{Kind: core.PushComment, Title: title, Body: body, Path: foodCommentPath(foodID, c.ID), Thread: "food"})
}

// checkCommentable은 우리 둘이 먹은 음식인지 본다.
func (a *Service) checkCommentable(ctx context.Context, id string, u core.User) error {
	var eaten bool
	if err := a.DB.QueryRow(ctx, `select eaten_on is not null from food_items where id::text = $1 and couple_id = $2`, id, u.CoupleID).Scan(&eaten); err != nil {
		return httpx.NotFound(err, foodNotFound)
	}
	if !eaten {
		return httpx.Error(http.StatusBadRequest, "먹은 음식에만 댓글을 달 수 있어요")
	}
	return nil
}

// GET /api/foods/{id}/comments — 먼저 단 것부터 준다. 내 댓글이 하나도 없으면 상대 댓글의 내용을 가린다.
func (a *Service) HandleListFoodComments(w http.ResponseWriter, r *http.Request) error {
	rows, err := a.DB.Query(r.Context(), `select `+foodCommentCols+` from food_comments
		where food_id = (select id from food_items where id::text = $1 and couple_id = $2) order by created_at, id`, r.PathValue("id"), core.CurrentUser(r).CoupleID)
	if err != nil {
		return err
	}
	list, err := pgx.CollectRows(rows, func(row pgx.CollectableRow) (foodComment, error) { return scanFoodComment(row) })
	if err != nil {
		return err
	}
	lockFoodComments(list, core.CurrentUser(r).ID)
	return httpx.WriteJSON(w, http.StatusOK, map[string]any{"comments": list})
}

// POST /api/foods/{id}/comments — 글이나 별점, 또는 둘 다 남긴다.
func (a *Service) HandleAddFoodComment(w http.ResponseWriter, r *http.Request) error {
	var in foodCommentInput
	if err := httpx.ReadJSON(r, &in, foodCommentMaxBytes); err != nil {
		return err
	}
	text, err := cleanFoodComment(in.Body, in.Rating)
	if err != nil {
		return httpx.BadRequest(err)
	}
	ctx, id, u := r.Context(), r.PathValue("id"), core.CurrentUser(r)
	if err := a.checkCommentable(ctx, id, u); err != nil {
		return err
	}
	c, err := scanFoodComment(a.DB.QueryRow(ctx, `insert into food_comments (food_id, user_id, body, rating)
		select id, $2, $3, $4::double precision from food_items where id::text = $1 returning `+foodCommentCols, id, u.ID, text, in.Rating))
	if err != nil {
		return httpx.NotFound(err, foodNotFound)
	}
	a.notifyFoodComment(ctx, u, id, c)
	return httpx.WriteJSON(w, http.StatusCreated, c)
}

// POST /api/foods/{id}/comments/voice?ms=12345&wave=...&rating=4.5 — 본문은 녹음 파일 그대로다. rating은 매겼을 때만 온다.
func (a *Service) HandleAddFoodVoiceComment(w http.ResponseWriter, r *http.Request) error {
	ms, wave, err := media.ReadVoiceQuery(r)
	if err != nil {
		return err
	}
	var rating *float64
	if s := r.URL.Query().Get("rating"); s != "" {
		v, err := strconv.ParseFloat(s, 64)
		if err != nil {
			return httpx.Error(http.StatusBadRequest, "별점이 올바르지 않아요")
		}
		rating = &v
	}
	if err := checkRating(rating); err != nil {
		return httpx.BadRequest(err)
	}
	ctx, id, u := r.Context(), r.PathValue("id"), core.CurrentUser(r)
	// 2MB를 다 받은 뒤에 막으면 아까워서 먼저 본다.
	if err := a.checkCommentable(ctx, id, u); err != nil {
		return err
	}
	data, ext, err := media.ReceiveVoice(w, r)
	if err != nil {
		return err
	}
	tx, err := a.DB.Begin(ctx)
	if err != nil {
		return err
	}
	defer tx.Rollback(ctx)
	c, err := scanFoodComment(tx.QueryRow(ctx, `insert into food_comments (food_id, user_id, body, rating, voice_id, voice_ms, voice_ext, voice_wave)
		select id, $2, '', $3::double precision, gen_random_uuid(), $4, $5, $6 from food_items where id::text = $1 returning `+foodCommentCols, id, u.ID, rating, ms, ext, wave))
	if err != nil {
		return httpx.NotFound(err, foodNotFound)
	}
	// 파일을 다 쓴 뒤에 커밋한다. 커밋이 실패하면 파일은 지우고, 그 사이 서버가 꺼져 남은 파일은 정리 작업이 지운다.
	if err := media.WriteFile(a.Media.VoicePath(c.voiceID, ext), data); err != nil {
		a.Media.RemoveVoiceFile(c.voiceID, ext)
		return err
	}
	if err := tx.Commit(ctx); err != nil {
		a.Media.RemoveVoiceFile(c.voiceID, ext)
		return err
	}
	a.notifyFoodComment(ctx, u, id, c)
	return httpx.WriteJSON(w, http.StatusCreated, c)
}

// PUT /api/food-comments/{id} — 내 댓글만 고친다. 음성 댓글은 별점만 바뀐다. 그대로면 고친 때를 남기지 않는다.
func (a *Service) HandleUpdateFoodComment(w http.ResponseWriter, r *http.Request) error {
	var in foodCommentInput
	if err := httpx.ReadJSON(r, &in, foodCommentMaxBytes); err != nil {
		return err
	}
	ctx, id, u := r.Context(), r.PathValue("id"), core.CurrentUser(r)
	var isVoice bool
	if err := a.DB.QueryRow(ctx, `select voice_id is not null from food_comments where id::text = $1 and user_id = $2`, id, u.ID).Scan(&isVoice); err != nil {
		return httpx.NotFound(err, foodCommentNotFound)
	}
	text := ""
	err := checkRating(in.Rating)
	if !isVoice {
		text, err = cleanFoodComment(in.Body, in.Rating)
	}
	if err != nil {
		return httpx.BadRequest(err)
	}
	c, err := scanFoodComment(a.DB.QueryRow(ctx, `update food_comments set body = $3, rating = $4::double precision,
			edited_at = case when body = $3 and rating is not distinct from $4::double precision::numeric then edited_at else now() end
		where id::text = $1 and user_id = $2 returning `+foodCommentCols, id, u.ID, text, in.Rating))
	if err != nil {
		return httpx.NotFound(err, foodCommentNotFound)
	}
	return httpx.WriteJSON(w, http.StatusOK, c)
}

// DELETE /api/food-comments/{id} — 내 댓글만 지운다.
func (a *Service) HandleDeleteFoodComment(w http.ResponseWriter, r *http.Request) error {
	var voiceID, voiceExt *string
	err := a.DB.QueryRow(r.Context(), `delete from food_comments where id::text = $1 and user_id = $2 returning voice_id::text, voice_ext`,
		r.PathValue("id"), core.CurrentUser(r).ID).Scan(&voiceID, &voiceExt)
	if err != nil {
		return httpx.NotFound(err, foodCommentNotFound)
	}
	if voiceID != nil && voiceExt != nil {
		a.Media.RemoveVoiceFile(*voiceID, *voiceExt)
	}
	return httpx.NoContent(w)
}

// PUT /api/food-comments/{id}/like — 상대 댓글에 하트를 켠다. 끄적끄적 댓글처럼 알림은 보내지 않는다.
func (a *Service) HandleLikeFoodComment(w http.ResponseWriter, r *http.Request) error {
	return a.setFoodCommentLiked(w, r, true)
}

// DELETE /api/food-comments/{id}/like
func (a *Service) HandleUnlikeFoodComment(w http.ResponseWriter, r *http.Request) error {
	return a.setFoodCommentLiked(w, r, false)
}

func (a *Service) setFoodCommentLiked(w http.ResponseWriter, r *http.Request, liked bool) error {
	ctx, id, u := r.Context(), r.PathValue("id"), core.CurrentUser(r)
	var authorID string
	if err := a.DB.QueryRow(ctx, `select c.user_id::text from food_comments c join food_items f on f.id = c.food_id
		where c.id::text = $1 and f.couple_id = $2`, id, u.CoupleID).Scan(&authorID); err != nil {
		return httpx.NotFound(err, foodCommentNotFound)
	}
	if authorID == u.ID {
		return httpx.Error(http.StatusBadRequest, "내 댓글에는 하트를 누를 수 없어요")
	}
	if _, err := a.DB.Exec(ctx, `update food_comments set liked = $2 where id::text = $1`, id, liked); err != nil {
		return err
	}
	return httpx.WriteJSON(w, http.StatusOK, map[string]bool{"liked": liked})
}
