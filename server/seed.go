package main

import (
	"context"
	"time"
)

// 더미 데이터는 오늘을 기준으로 날짜를 잡아서, 언제 켜도 최근 두 주의 기록이 보인다.
// 오늘은 서연만 썼고 도윤은 아직 안 써서, 남자 모드로 바로 글쓰기를 해 볼 수 있다.

type seedEntry struct {
	daysAgo int
	author  string // male, female
	body    string
	late    bool // 이용권으로 나중에 쓴 글. 사흘 뒤에 쓴 것으로 둔다
	replies []seedComment
}

type seedComment struct {
	author string
	body   string
}

var seedEntries = []seedEntry{
	{daysAgo: 0, author: "female", body: "오늘은 퇴근길에 첫눈이 왔어. 사진 찍으려다가 손이 너무 시려서 포기했어 ㅋㅋ\n너 있는 데도 눈 와?"},
	{daysAgo: 1, author: "male", body: "회의가 세 개나 있어서 정신없었는데 점심에 먹은 김치찌개가 너무 맛있었다.\n다음에 오면 꼭 같이 가자.",
		replies: []seedComment{{"female", "거기 우리 저번에 지나가면서 본 데 맞지? 좋아!"}}},
	{daysAgo: 1, author: "female", body: "주말에 볼 영화 미리 골라 봤어. 후보 세 개 정리해 둘게.",
		replies: []seedComment{{"male", "나는 두 번째 거! 예고편 보니까 재밌어 보이더라"}, {"female", "역시 그럴 줄 알았어"}}},
	{daysAgo: 2, author: "female", body: "야근해서 너무 피곤하다. 그래도 전화로 목소리 들어서 좋았어."},
	{daysAgo: 3, author: "male", body: "헬스장 등록했다. 이번엔 진짜 꾸준히 간다.",
		replies: []seedComment{{"female", "이번이 몇 번째 '이번엔'이더라~"}}},
	{daysAgo: 3, author: "female", body: "동생이랑 오랜만에 떡볶이 먹었어. 매운 거 먹으니까 스트레스가 좀 풀린다."},
	{daysAgo: 5, author: "male", body: "비 와서 하루 종일 집에 있었다. 밀린 빨래랑 청소 다 했다.", late: true},
	{daysAgo: 5, author: "female", body: "새로 산 머그컵 도착했어. 네 것도 같이 샀으니까 다음에 가져갈게."},
	{daysAgo: 6, author: "male", body: "기차 예매 완료! 다음 달 둘째 주 금요일 저녁에 도착해.",
		replies: []seedComment{{"female", "달력에 동그라미 쳐 놨어"}}},
	{daysAgo: 8, author: "female", body: "회사 근처에 새로 생긴 빵집 갔는데 소금빵이 진짜 맛있었어."},
	{daysAgo: 9, author: "male", body: "팀장님이 이번 프로젝트 잘했다고 칭찬해 주셨다. 기분 좋은 하루."},
	{daysAgo: 9, author: "female", body: "오늘 하루 종일 네 생각 났어. 별일은 없었는데 그냥."},
	{daysAgo: 12, author: "male", body: "친구들이랑 축구 했는데 한 골 넣었다. 자랑하려고 적어 둠."},
}

func (a *app) seed(ctx context.Context, reset bool) error {
	tx, err := a.db.Begin(ctx)
	if err != nil {
		return err
	}
	defer tx.Rollback(ctx)
	if reset {
		if _, err := tx.Exec(ctx, `truncate couples, users, identities, refresh_tokens, user_avatars, entries, comments`); err != nil {
			return err
		}
	} else {
		var exists bool
		if err := tx.QueryRow(ctx, `select exists (select 1 from users where dev_key is not null)`).Scan(&exists); err != nil {
			return err
		}
		if exists {
			return nil
		}
	}

	today := dayOf(a.now())
	var coupleID string
	// 사귄 지 석 달째로 두어 이용권이 세 장 쌓이고, 도윤은 그중 한 장을 썼다.
	if err := tx.QueryRow(ctx, `insert into couples (started_on) values ($1) returning id::text`, today.AddDate(0, -2, 0)).Scan(&coupleID); err != nil {
		return err
	}
	ids := map[string]string{}
	for key, nickname := range map[string]string{"male": "도윤", "female": "서연"} {
		var id string
		if err := tx.QueryRow(ctx, `insert into users (couple_id, nickname, dev_key) values ($1, $2, $3) returning id::text`,
			coupleID, nickname, key).Scan(&id); err != nil {
			return err
		}
		ids[key] = id
	}

	for _, e := range seedEntries {
		d := today.AddDate(0, 0, -e.daysAgo)
		// 그날 밤 아홉 시 반(한국 시간)에 쓴 것으로 둔다. 오늘 글은 지금보다 앞서되 오늘 안이어야 해서 한 시간 전과 자정 가운데 늦은 쪽으로 둔다.
		written := time.Date(d.Year(), d.Month(), d.Day(), 21, 30, 0, 0, kst)
		if e.late {
			written = written.AddDate(0, 0, 3)
		}
		if e.daysAgo == 0 {
			midnight := time.Date(d.Year(), d.Month(), d.Day(), 0, 0, 0, 0, kst)
			written = a.now().Add(-time.Hour)
			if written.Before(midnight) {
				written = midnight
			}
		}
		var entryID string
		if err := tx.QueryRow(ctx, `insert into entries (user_id, day, body, late, created_at, updated_at) values ($1, $2, $3, $4, $5, $5) returning id::text`,
			ids[e.author], d, e.body, e.late, written).Scan(&entryID); err != nil {
			return err
		}
		for i, c := range e.replies {
			if _, err := tx.Exec(ctx, `insert into comments (entry_id, user_id, body, created_at) values ($1, $2, $3, $4)`,
				entryID, ids[c.author], c.body, written.Add(time.Duration(i+1)*20*time.Minute)); err != nil {
				return err
			}
		}
	}
	return tx.Commit(ctx)
}
