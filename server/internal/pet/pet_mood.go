package pet

import (
	"context"
	"fmt"
	"net/http"
	"time"

	"thread-of-destiny/server/internal/core"
	"thread-of-destiny/server/internal/httpx"
)

// 연인 키우기 캐릭터 주인이 고르는 지금 기분. 키는 화면 MOODS와 같고, 값은 알림에 쓰는 이름이다.
// 게이지 "기분"과 겹쳐서 화면과 알림 문구에서는 "상태"라고 부른다.
var petMoods = map[string]string{
	"calm":    "무난",
	"happy":   "행복",
	"flutter": "설렘",
	"excited": "신남",
	"cheer":   "응원할게",
	"anxious": "걱정",
	"sad":     "슬픔",
	"gloomy":  "우울",
	"sick":    "아픔",
	"tired":   "피곤",
	"angry":   "짜증",
	"rage":    "분노",
	"miss":    "보고 싶음",
	"wistful": "아련",
	"sob":     "뿌엥",
	"busy":    "바쁨",
}

// 상대가 고른 상태에 할 수 있는 답. 키와 값은 화면 MOOD_REPLIES와 같고, 값은 알림에서 "서연님이 '분노' 상태를 보고" 뒤에 붙는다.
var petMoodReplies = map[string]string{
	"hug":  "꼭 안아 줬어요",
	"ask":  "'무슨 일이야?'라고 물었어요",
	"same": "'나도!'라고 했어요",
}

// 기분은 "지금" 기분이라, 이만큼 지나면 고르지 않은 것처럼 보여 준다.
const petMoodTTL = 4 * time.Hour

type petMood struct {
	Mood string    `json:"mood"`
	At   time.Time `json:"at"`
	// 이 상태에 상대가 보낸 답. 보낸 순서다.
	Replies []string `json:"replies"`
}

// petMoodOf는 user의 지금 기분이다. 고르지 않았거나 petMoodTTL이 지났으면 nil이다.
func (a *Service) petMoodOf(ctx context.Context, userID string) (*petMood, error) {
	var mood *string
	var at *time.Time
	var replies []string
	if err := a.DB.QueryRow(ctx, `select pet_mood, pet_mood_at,
			array(select reply from pet_mood_replies where user_id = users.id and mood_at = users.pet_mood_at order by created_at)
		from users where id = $1`, userID).Scan(&mood, &at, &replies); err != nil {
		return nil, err
	}
	current := freshPetMood(mood, at, a.Now())
	if current != nil {
		current.Replies = replies
	}
	return current, nil
}

func freshPetMood(mood *string, at *time.Time, now time.Time) *petMood {
	if mood == nil || at == nil || now.Sub(*at) >= petMoodTTL {
		return nil
	}
	if _, ok := petMoods[*mood]; !ok {
		return nil
	}
	return &petMood{Mood: *mood, At: *at, Replies: []string{}}
}

// POST /api/pet/mood — 내 지금 기분을 고른다. mood가 빈 문자열이면 지운다. 기분이 바뀌면 상대에게 알린다.
func (a *Service) HandlePetMood(w http.ResponseWriter, r *http.Request) error {
	var body struct {
		Mood string `json:"mood"`
	}
	if err := httpx.ReadJSON(r, &body, 1<<10); err != nil {
		return err
	}
	ctx := r.Context()
	u := core.CurrentUser(r)
	if body.Mood == "" {
		if _, err := a.DB.Exec(ctx, `with old as (delete from pet_mood_replies where user_id = $1)
			update users set pet_mood = null, pet_mood_at = null where id = $1`, u.ID); err != nil {
			return err
		}
		return httpx.WriteJSON(w, http.StatusOK, map[string]any{"mood": nil})
	}
	name, ok := petMoods[body.Mood]
	if !ok {
		return httpx.Error(http.StatusBadRequest, fmt.Sprintf("모르는 상태예요: %q", body.Mood))
	}
	now := a.Now()
	previous, err := a.petMoodOf(ctx, u.ID)
	if err != nil {
		return err
	}
	if _, err := a.DB.Exec(ctx, `with old as (delete from pet_mood_replies where user_id = $1)
		update users set pet_mood = $2, pet_mood_at = $3 where id = $1`, u.ID, body.Mood, now); err != nil {
		return err
	}
	// 같은 기분을 다시 고르면 시각만 새로 하고 알림은 다시 보내지 않는다.
	if previous == nil || previous.Mood != body.Mood {
		a.NotifyPartner(u, core.PushNote{Kind: core.PushPet, Body: petMoodPushBody(u.Nickname, name), Path: "/gifts/pet", Thread: "pet"})
	}
	return httpx.WriteJSON(w, http.StatusOK, map[string]any{"mood": petMood{Mood: body.Mood, At: now, Replies: []string{}}})
}

// POST /api/pet/mood-reply — 상대가 고른 지금 상태(mood)에 답한다. 상태마다 같은 답은 한 번만 남기고 알린다.
// 살금살금 모드면 알림은 가지 않고, 상대가 '나' 화면을 열면 답이 보인다.
func (a *Service) HandleReplyPetMood(w http.ResponseWriter, r *http.Request) error {
	var body struct {
		Mood  string `json:"mood"`
		Reply string `json:"reply"`
	}
	if err := httpx.ReadJSON(r, &body, 1<<10); err != nil {
		return err
	}
	text, ok := petMoodReplies[body.Reply]
	if !ok {
		return httpx.Error(http.StatusBadRequest, fmt.Sprintf("모르는 답이에요: %q", body.Reply))
	}
	ctx := r.Context()
	u := core.CurrentUser(r)
	partner, err := a.PartnerID(ctx, a.DB, u)
	if err != nil {
		return err
	}
	current, err := a.petMoodOf(ctx, partner)
	if err != nil {
		return err
	}
	// '행복'을 보고 누른 "나도!"가 그새 바꾼 '슬픔'에 붙지 않게 한다.
	if current == nil || current.Mood != body.Mood {
		return httpx.Error(http.StatusConflict, "그새 상태가 바뀌었어요. 지금 상태를 보고 답해 주세요")
	}
	tag, err := a.DB.Exec(ctx, `insert into pet_mood_replies (user_id, mood_at, reply, created_at)
		select id, pet_mood_at, $2, $3 from users where id = $1 and pet_mood = $4 on conflict do nothing`, partner, body.Reply, a.Now(), body.Mood)
	if err != nil {
		return err
	}
	if tag.RowsAffected() > 0 {
		a.NotifyPartner(u, core.PushNote{Kind: core.PushPet, Body: fmt.Sprintf("%s님이 '%s' 상태를 보고 %s", u.Nickname, petMoods[body.Mood], text), Path: myPetPath, Thread: "pet"})
	}
	return httpx.NoContent(w)
}

func petMoodPushBody(nickname, mood string) string {
	return fmt.Sprintf("%s님의 지금 상태는 '%s'%s", nickname, mood, copulaOf(mood))
}
