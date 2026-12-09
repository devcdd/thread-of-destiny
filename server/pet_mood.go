package main

import (
	"context"
	"fmt"
	"net/http"
	"time"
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
func (a *app) petMoodOf(ctx context.Context, userID string) (*petMood, error) {
	var mood *string
	var at *time.Time
	if err := a.db.QueryRow(ctx, `select pet_mood, pet_mood_at from users where id = $1`, userID).Scan(&mood, &at); err != nil {
		return nil, err
	}
	return freshPetMood(mood, at, a.now()), nil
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
func (a *app) handlePetMood(w http.ResponseWriter, r *http.Request) {
	var body struct {
		Mood string `json:"mood"`
	}
	if err := readJSON(r, &body, 1<<10); err != nil {
		writeError(w, http.StatusBadRequest, "요청을 읽지 못했습니다")
		return
	}
	ctx := r.Context()
	u := currentUser(r)
	if body.Mood == "" {
		if _, err := a.db.Exec(ctx, `update users set pet_mood = null, pet_mood_at = null where id = $1`, u.ID); err != nil {
			a.internalError(w, r, err)
			return
		}
		writeJSON(w, http.StatusOK, map[string]any{"mood": nil})
		return
	}
	name, ok := petMoods[body.Mood]
	if !ok {
		writeError(w, http.StatusBadRequest, fmt.Sprintf("모르는 상태입니다: %q", body.Mood))
		return
	}
	now := a.now()
	previous, err := a.petMoodOf(ctx, u.ID)
	if err != nil {
		a.internalError(w, r, err)
		return
	}
	if _, err := a.db.Exec(ctx, `update users set pet_mood = $2, pet_mood_at = $3 where id = $1`, u.ID, body.Mood, now); err != nil {
		a.internalError(w, r, err)
		return
	}
	// 같은 기분을 다시 고르면 시각만 새로 하고 알림은 다시 보내지 않는다.
	if previous == nil || previous.Mood != body.Mood {
		a.notifyPartner(u, pushNote{Kind: pushPet, Body: fmt.Sprintf("%s님의 지금 상태는 '%s'이에요", u.Nickname, name), Path: "/gifts/pet", Thread: "pet"})
	}
	writeJSON(w, http.StatusOK, map[string]any{"mood": petMood{Mood: body.Mood, At: now}})
}
