package pet

import (
	"context"
	"fmt"
	"net/http"
	"time"
	"unicode/utf8"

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
	"cheer":   "응원",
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

// 기분은 "지금" 기분이라, 이만큼 지나면 고르지 않은 것처럼 보여 준다.
const petMoodTTL = 4 * time.Hour

type petMood struct {
	Mood string    `json:"mood"`
	At   time.Time `json:"at"`
}

// petMoodOf는 user의 지금 기분이다. 고르지 않았거나 petMoodTTL이 지났으면 nil이다.
func (a *Service) petMoodOf(ctx context.Context, userID string) (*petMood, error) {
	var mood *string
	var at *time.Time
	if err := a.DB.QueryRow(ctx, `select pet_mood, pet_mood_at from users where id = $1`, userID).Scan(&mood, &at); err != nil {
		return nil, err
	}
	return freshPetMood(mood, at, a.Now()), nil
}

func freshPetMood(mood *string, at *time.Time, now time.Time) *petMood {
	if mood == nil || at == nil || now.Sub(*at) >= petMoodTTL {
		return nil
	}
	if _, ok := petMoods[*mood]; !ok {
		return nil
	}
	return &petMood{Mood: *mood, At: *at}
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
		if _, err := a.DB.Exec(ctx, `update users set pet_mood = null, pet_mood_at = null where id = $1`, u.ID); err != nil {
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
	if _, err := a.DB.Exec(ctx, `update users set pet_mood = $2, pet_mood_at = $3 where id = $1`, u.ID, body.Mood, now); err != nil {
		return err
	}
	// 같은 기분을 다시 고르면 시각만 새로 하고 알림은 다시 보내지 않는다.
	if previous == nil || previous.Mood != body.Mood {
		a.NotifyPartner(u, core.PushNote{Kind: core.PushPet, Body: petMoodPushBody(u.Nickname, name), Path: "/gifts/pet", Thread: "pet"})
	}
	return httpx.WriteJSON(w, http.StatusOK, map[string]any{"mood": petMood{Mood: body.Mood, At: now}})
}

func petMoodPushBody(nickname, mood string) string {
	return fmt.Sprintf("%s님의 지금 상태는 '%s'%s", nickname, mood, copulaOf(mood))
}

// copulaOf는 word 뒤에 붙일 "이에요"나 "예요"다. 마지막 글자가 받침 없는 한글이면 "예요"다.
func copulaOf(word string) string {
	last, _ := utf8.DecodeLastRuneInString(word)
	if last >= '가' && last <= '힣' && (last-'가')%28 == 0 {
		return "예요"
	}
	return "이에요"
}
