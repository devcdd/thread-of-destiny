package main

import (
	"context"
	"fmt"
	"net/http"
)

// 애정 레벨. 상대 캐릭터를 돌봐서 배부름, 기운, 기분이 실제로 오른 양과 상대에게 받은 선물을 쓴 양이 경험치다.
// 게이지가 100이면 더 돌봐도 오르지 않아서, 자주 들여다보고 모자란 만큼 채워야 쌓인다.
//
// 레벨 L이 되는 데 필요한 누적 경험치는 petLevelXPUnit*(L-1)^2다. 초반은 하루에 몇 레벨씩 오르고 갈수록 느려진다.
// 처음에는 하루 한 번 들르면 1년 뒤 레벨 30이 되게 맞췄다. 70 위 두 배를 넣으면서 이 값은 두고 난이도만 낮춰서,
// 지금은 모두 돌보면 하루 한 번에 하루 320쯤, 두 번에 480쯤 쌓여 1년 뒤 각각 31, 37레벨쯤이다(TestPetLevelPace).
const petLevelXPUnit = 130

// 레벨 보상 목록은 적어도 이 레벨까지 보여 준다. 여기에 가까워지면 지금 레벨보다 petLevelRewardPreview 앞까지 늘린다.
const petLevelRewardListUntil, petLevelRewardPreview = 40, 5

// petLevelXP는 level이 되는 데 필요한 누적 경험치다.
func petLevelXP(level int) int {
	return petLevelXPUnit * (level - 1) * (level - 1)
}

func petLevelOf(xp int) int {
	level := 1
	for petLevelXP(level+1) <= xp {
		level++
	}
	return level
}

// 5의 배수 레벨은 보상을 이만큼 곱해 준다.
const petLevelBonusEvery, petLevelBonusTimes = 5, 3

// petLevelReward는 level이 되면 받는 실타래다.
func petLevelReward(level int) int {
	points := 50 * level
	if isPetLevelBonus(level) {
		points *= petLevelBonusTimes
	}
	return points
}

func isPetLevelBonus(level int) bool { return level%petLevelBonusEvery == 0 }

// 게이지가 이 값부터 100까지 오른 양은 경험치를 두 배로 친다. 바닥나기 전에 자주 채워 주는 사람이 더 빨리 크게 한다.
const petXPBonusFrom = 70

// 기념일과 생일에는 그날 쌓이는 경험치를 이만큼 곱한다. 70 위 두 배에 더해 곱해서 그 구간은 네 배가 된다.
const petXPFeverTimes = 2

// petXPGained는 돌보기 전후 게이지에서 오른 양을 더한다. petXPBonusFrom 위에서 오른 만큼은 한 번 더 더한다.
func petXPGained(before, after petStats) int {
	gain := func(from, to int) int {
		if to <= from {
			return 0
		}
		return to - from + max(0, to-max(from, petXPBonusFrom))
	}
	return gain(before.Fullness, after.Fullness) + gain(before.Energy, after.Energy) + gain(before.Happiness, after.Happiness)
}

type petLevelRewardItem struct {
	Level   int  `json:"level"`
	Points  int  `json:"points"`
	Claimed bool `json:"claimed"`
	// 5의 배수 레벨이라 보상을 petLevelBonusTimes배로 주는지
	Bonus bool `json:"bonus"`
}

type petAffection struct {
	Level int `json:"level"`
	XP    int `json:"xp"`
	// 지금 레벨이 시작된 누적 경험치와 다음 레벨이 되는 누적 경험치. 경험치 바를 이 사이로 채운다.
	LevelXP int `json:"levelXp"`
	NextXP  int `json:"nextXp"`
	// 오늘이 기념일이나 생일이면 그 이름(예: 100일). 이날은 돌보기 경험치가 petXPFeverTimes배로 쌓인다.
	Fever string `json:"fever,omitempty"`
	// 2레벨부터 petLevelRewardListUntil과 지금 레벨+petLevelRewardPreview 가운데 큰 레벨까지의 보상. 돌보는 사람에게만 보낸다.
	Rewards []petLevelRewardItem `json:"rewards,omitempty"`
}

type petQueryer interface {
	queryer
	rowsQueryer
}

func petAffectionOf(ctx context.Context, q petQueryer, petID string, withRewards bool) (petAffection, error) {
	var xp int
	// 돌보기로 쌓인 경험치에, 캐릭터 주인이 보낸 선물을 상대가 써서 쌓인 경험치를 더한다.
	if err := q.QueryRow(ctx, `select (coalesce((select sum(xp) from pet_cares where to_user_id = $1), 0)
		+ coalesce((select sum(xp) from gifts where from_user_id = $1), 0))::int`, petID).Scan(&xp); err != nil {
		return petAffection{}, err
	}
	level := petLevelOf(xp)
	affection := petAffection{Level: level, XP: xp, LevelXP: petLevelXP(level), NextXP: petLevelXP(level + 1)}
	if !withRewards {
		return affection, nil
	}
	rows, err := q.Query(ctx, `select level from pet_level_rewards where pet_id = $1`, petID)
	if err != nil {
		return petAffection{}, err
	}
	defer rows.Close()
	claimed := map[int]bool{}
	for rows.Next() {
		var l int
		if err := rows.Scan(&l); err != nil {
			return petAffection{}, err
		}
		claimed[l] = true
	}
	if err := rows.Err(); err != nil {
		return petAffection{}, err
	}
	for l := 2; l <= max(petLevelRewardListUntil, level+petLevelRewardPreview); l++ {
		affection.Rewards = append(affection.Rewards, petLevelRewardItem{Level: l, Points: petLevelReward(l), Claimed: claimed[l], Bonus: isPetLevelBonus(l)})
	}
	return affection, nil
}

// POST /api/pet/level-rewards — 내가 키우는 상대 캐릭터의 애정 레벨 보상을 받는다. level이 0이면 받을 수 있는 것을 모두 받는다.
func (a *app) handleClaimPetLevelReward(w http.ResponseWriter, r *http.Request) {
	var body struct {
		Level int `json:"level"`
	}
	if err := readJSON(r, &body, 1<<10); err != nil {
		writeError(w, http.StatusBadRequest, "요청을 읽지 못했습니다")
		return
	}
	ctx := r.Context()
	u := currentUser(r)
	tx, err := a.db.Begin(ctx)
	if err != nil {
		a.internalError(w, r, err)
		return
	}
	defer tx.Rollback(ctx)
	partner, err := a.partnerID(ctx, tx, u)
	if err != nil {
		a.internalError(w, r, err)
		return
	}
	// 두 기기에서 동시에 눌러도 같은 보상을 두 번 받지 않게 캐릭터 주인 행을 잠근다.
	if _, err := tx.Exec(ctx, `select 1 from users where id = $1 for update`, partner); err != nil {
		a.internalError(w, r, err)
		return
	}
	affection, err := petAffectionOf(ctx, tx, partner, true)
	if err != nil {
		a.internalError(w, r, err)
		return
	}
	total := 0
	for _, reward := range affection.Rewards {
		if reward.Claimed || reward.Level > affection.Level || (body.Level != 0 && reward.Level != body.Level) {
			continue
		}
		var grantID string
		if err := tx.QueryRow(ctx, `insert into point_grants (user_id, amount, reason, note) values ($1, $2, 'level', $3) returning id::text`,
			u.ID, reward.Points, fmt.Sprintf("애정 레벨 %d 보상", reward.Level)).Scan(&grantID); err != nil {
			a.internalError(w, r, err)
			return
		}
		if _, err := tx.Exec(ctx, `insert into pet_level_rewards (pet_id, level, claimed_by, grant_id) values ($1, $2, $3, $4)`,
			partner, reward.Level, u.ID, grantID); err != nil {
			a.internalError(w, r, err)
			return
		}
		total += reward.Points
	}
	if total == 0 {
		writeError(w, http.StatusConflict, "받을 수 있는 보상이 없어요")
		return
	}
	affection, err = petAffectionOf(ctx, tx, partner, true)
	if err != nil {
		a.internalError(w, r, err)
		return
	}
	points, err := pointsOf(ctx, tx, u.ID)
	if err != nil {
		a.internalError(w, r, err)
		return
	}
	if err := tx.Commit(ctx); err != nil {
		a.internalError(w, r, err)
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"affection": affection, "points": points, "claimed": total})
}
