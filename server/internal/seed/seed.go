package seed

import (
	"context"
	"time"

	"github.com/jackc/pgx/v5"

	"thread-of-destiny/server/internal/core"
	"thread-of-destiny/server/internal/pet"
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

// 이것저것 탭의 캐릭터. 값 모양은 design/tamagotchi/cast.mjs와 같다.
var seedCharacters = map[string]string{
	"male":   `{"hair":["spiky","#3a312b"],"hat":["cap","#8fb4e3"],"top":["hoodie","#f5a55a"],"bottom":["shorts","#7f9ccb"],"shoes":"#e8695a","eyes":"smile"}`,
	"female": `{"hair":["fringe","#7a5238"],"back":["twintail","#e8695a"],"top":["sweater","#f7b2c4","#e8695a"],"bottom":["skirt","#7f9ccb"],"lashes":true,"right":["icecream"],"mouth":"open"}`,
}

func (a *Service) Seed(ctx context.Context, reset bool) error {
	tx, err := a.DB.Begin(ctx)
	if err != nil {
		return err
	}
	defer tx.Rollback(ctx)
	if reset {
		// 사진 파일은 남지만 DB에서 가리키지 않게 되니 개발용으로는 괜찮다.
		if _, err := tx.Exec(ctx, `truncate couples, users, identities, refresh_tokens, user_avatars, entries, comments, entry_photos,
			questions, question_options, question_answers, question_messages, question_pokes, chat_messages, chat_reads, invites, device_tokens, pokes, super_pokes, super_poke_resets, entry_likes, schedules, entry_drafts, point_grants, gifts, pet_cares, character_items, pet_gender_swaps, pet_renames, pet_alerts, pet_daily_notes, pet_makeovers, pet_mood_replies, pet_item_gifts cascade`); err != nil {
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

	today := core.DayOf(a.Now())
	var coupleID string
	// 사귄 지 석 달째로 두어 이용권이 세 장 쌓이고, 도윤은 그중 한 장을 썼다.
	if err := tx.QueryRow(ctx, `insert into couples (started_on) values ($1) returning id::text`, today.AddDate(0, -2, 0)).Scan(&coupleID); err != nil {
		return err
	}
	ids := map[string]string{}
	for key, nickname := range map[string]string{"male": "도윤", "female": "서연"} {
		var id string
		// 도윤은 슈퍼 프리미엄으로, 서연은 일반 등급으로 시작한다. 그 뒤로는 어드민에서 바꾼 등급을 그대로 둔다.
		if err := tx.QueryRow(ctx, `insert into users (couple_id, nickname, dev_key, premium_level, premium_since)
			values ($1, $2, $3, case when $3 = 'male' then 'super' else 'general' end, case when $3 = 'male' then now() end) returning id::text`,
			coupleID, nickname, key).Scan(&id); err != nil {
			return err
		}
		ids[key] = id
	}
	for key, spec := range seedCharacters {
		if _, err := tx.Exec(ctx, `update users set character = $2 where id = $1`, ids[key], spec); err != nil {
			return err
		}
	}
	// 서연은 도윤이 세 시간 전에 밥을 주고 조금 전에 안아 줘서 배부르고 기분이 좋다.
	// 도윤은 서연이 간식만 주고 산책과 노래를 해 줘서, 기분은 좋은데 배가 고프고 졸리다.
	now := a.Now()
	for _, c := range []struct {
		to, action string
		ago        time.Duration
	}{
		{"female", "feed", 3 * time.Hour}, {"female", "sleep", 9 * time.Hour}, {"female", "hug", 40 * time.Minute}, {"female", "pat", 20 * time.Minute},
		{"male", "snack", time.Hour}, {"male", "walk", 2 * time.Hour}, {"male", "sing", 30 * time.Minute},
	} {
		from := "male"
		if c.to == "male" {
			from = "female"
		}
		if _, err := tx.Exec(ctx, `insert into pet_cares (from_user_id, to_user_id, action, created_at) values ($1, $2, $3, $4)`,
			ids[from], ids[c.to], c.action, now.Add(-c.ago)); err != nil {
			return err
		}
	}
	// 지금 입은 상점 옷과 방에 놓인 가구는 상대가 사 준 것으로 둔다. 옷값으로 실타래가 모자라지 않게, 의상 상점을 바로 써 볼 수 있게 실타래를 넉넉히 준다.
	homes := map[string]string{
		"male":   `{"wall":"sky","pattern":"stripes","floor":"wood","curtain":"sky","furniture":["lamp","shelf"]}`,
		"female": `{"wall":"pink","pattern":"dots","floor":"wood","curtain":"pink","furniture":["frame","plant","rug"]}`,
	}
	for key, home := range homes {
		if _, err := tx.Exec(ctx, `update users set home = $2 where id = $1`, ids[key], home); err != nil {
			return err
		}
	}
	for owner, items := range map[string][]string{
		"male":   {"hat:cap", "top:hoodie", "home:lamp", "home:shelf", "wall:sky", "pattern:stripes", "curtain:sky"},
		"female": {"top:sweater", "held:icecream", "home:frame", "home:plant", "home:rug", "wall:pink", "pattern:dots"},
	} {
		buyer := "female"
		if owner == "female" {
			buyer = "male"
		}
		for _, id := range items {
			item, _ := pet.FindShopItem(id)
			if _, err := tx.Exec(ctx, `insert into character_items (user_id, bought_by, item, price) values ($1, $2, $3, $4)`,
				ids[owner], ids[buyer], item.ID, item.Price); err != nil {
				return err
			}
		}
	}
	for _, id := range ids {
		if _, err := tx.Exec(ctx, `insert into point_grants (user_id, amount, reason, note, seen_at) values ($1, 10000, 'admin', '연인 키우기 시험용', now())`, id); err != nil {
			return err
		}
	}
	if err := a.seedRecords(ctx, tx, coupleID, ids); err != nil {
		return err
	}
	if err := a.seedMedia(ctx, tx, ids); err != nil {
		return err
	}
	return tx.Commit(ctx)
}

// seedRecords는 두 사람(ids의 male, female)에게 최근 두 주의 글과 댓글, 질문, 일정을 채운다.
// 개발용 더미 커플과 이메일로 들어오는 시연 계정이 같이 쓴다.
func (a *Service) seedRecords(ctx context.Context, tx pgx.Tx, coupleID string, ids map[string]string) error {
	today := core.DayOf(a.Now())
	for _, e := range seedEntries {
		d := today.AddDate(0, 0, -e.daysAgo)
		// 그날 밤 아홉 시 반(한국 시간)에 쓴 것으로 둔다. 오늘 글은 지금보다 앞서되 오늘 안이어야 해서 한 시간 전과 자정 가운데 늦은 쪽으로 둔다.
		written := time.Date(d.Year(), d.Month(), d.Day(), 21, 30, 0, 0, core.KST)
		if e.late {
			written = written.AddDate(0, 0, 3)
		}
		if e.daysAgo == 0 {
			midnight := time.Date(d.Year(), d.Month(), d.Day(), 0, 0, 0, 0, core.KST)
			written = a.Now().Add(-time.Hour)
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
	// 남긴 글만큼 실타래를 쌓고, 서연이 아직 열어 보지 않은 선물을 하나 받아 둔다.
	if _, err := tx.Exec(ctx, `insert into point_grants (user_id, amount, reason, day)
		select user_id, $3, 'entry', day from entries where user_id::text in ($1, $2)
		on conflict (user_id, day) where reason = 'entry' do nothing`,
		ids["male"], ids["female"], core.PointsPerEntry); err != nil {
		return err
	}
	if _, err := tx.Exec(ctx, `insert into gifts (from_user_id, to_user_id, kind, price, created_at) values ($1, $2, 'lollipop', 300, $3)`,
		ids["male"], ids["female"], a.Now().Add(-time.Hour)); err != nil {
		return err
	}
	// 캘린더와 선물함에 보이게 지난 선물도 둘 넣는다. 이미 열어 본 것이다.
	for _, g := range []struct {
		kind    string
		price   int
		daysAgo int
	}{{"cookie", 350, 3}, {"candy", 300, 8}} {
		at := a.Now().AddDate(0, 0, -g.daysAgo)
		if _, err := tx.Exec(ctx, `insert into gifts (from_user_id, to_user_id, kind, price, created_at, seen_at) values ($1, $2, $3, $4, $5, $5)`,
			ids["female"], ids["male"], g.kind, g.price, at); err != nil {
			return err
		}
	}
	if err := seedBucket(ctx, tx, coupleID, ids, a.Now()); err != nil {
		return err
	}
	if err := seedFoods(ctx, tx, coupleID, ids, a.Now()); err != nil {
		return err
	}
	// 채팅 메시지가 질문을 붙이고 있어서 질문부터 넣는다.
	if err := seedQuestions(ctx, tx, coupleID, ids, a.Now()); err != nil {
		return err
	}
	if err := seedChat(ctx, tx, coupleID, ids, a.Now()); err != nil {
		return err
	}
	for _, s := range seedSchedules {
		start := today.AddDate(0, 0, s.inDays)
		var scheduleID string
		if err := tx.QueryRow(ctx, `insert into schedules (couple_id, author_id, title, starts_on, ends_on, start_time, end_time, location, memo, together)
			values ($1, $2, $3, $4, $5, $6::time, $7::time, $8, $9, $10) returning id`,
			coupleID, ids[s.author], s.title, start, start.AddDate(0, 0, s.days-1), s.start, s.end, s.location, s.memo, s.together).Scan(&scheduleID); err != nil {
			return err
		}
		// 시드 장소는 검색으로 고른 곳이 아니라 글로만 적은 곳이다.
		if s.location != "" {
			if _, err := tx.Exec(ctx, `insert into schedule_places (schedule_id, position, label) values ($1, 0, $2)`, scheduleID, s.location); err != nil {
				return err
			}
		}
	}
	return nil
}

type seedSchedule struct {
	inDays     int // 오늘에서 며칠 뒤에 시작하는지
	days       int
	author     string
	title      string
	start, end *string
	location   string
	memo       string
	together   bool
}

var seedSchedules = []seedSchedule{
	{inDays: 2, days: 1, author: "male", title: "영상 통화", start: new("22:00"), end: new("23:00"), together: true},
	{inDays: 6, days: 1, author: "female", title: "크리스마스 선물 고르기", start: new("14:00"), location: "성수동"},
	{inDays: 12, days: 3, author: "male", title: "강릉 여행", location: "강릉", memo: "KTX 9시 출발, 숙소는 바다 쪽으로", together: true},
	{inDays: -3, days: 1, author: "female", title: "서연 친구 결혼식", start: new("12:30"), location: "더채플 앳 청담"},
}

type seedAnswer struct {
	option string // 선택형이면 선택지 이름
	body   string // 서술형이면 답
}

type seedQuestion struct {
	hoursAgo int
	author   string
	title    string
	kind     string
	mode     string
	options  []string
	answers  map[string]seedAnswer
	// 질문을 만든 사람이 상대를 찔렀는지
	poked bool
}

// 네 가지 경우를 하나씩 깐다: 공개된 각자 답하기, 도윤만 답한 각자 답하기, 서술형, 같이 정하기.
var seedQuestionList = []seedQuestion{
	{hoursAgo: 72, author: "female", title: "우리 커플템 뭐 맞출까?", kind: "choice", mode: "each",
		options: []string{"반지", "팔찌", "키링", "잠옷"},
		answers: map[string]seedAnswer{"male": {option: "키링"}, "female": {option: "키링"}}},
	{hoursAgo: 30, author: "female", title: "싸웠을 때 너는 어떻게 풀고 싶어?", kind: "text", mode: "each",
		answers: map[string]seedAnswer{
			"male":   {body: "그날 안에 전화로 이야기하고 싶어. 문자로 하면 더 꼬이더라."},
			"female": {body: "조금 혼자 생각할 시간을 주면 좋겠어. 대신 하루를 넘기지는 말자."},
		}},
	{hoursAgo: 20, author: "male", title: "다음 만남 때 먹고 싶은 거?", kind: "choice", mode: "each",
		options: []string{"초밥", "곱창", "파스타"},
		answers: map[string]seedAnswer{"male": {option: "곱창"}}, poked: true},
	{hoursAgo: 6, author: "female", title: "12월 여행 어디로 갈까?", kind: "choice", mode: "together",
		options: []string{"강릉", "부산", "제주"},
		answers: map[string]seedAnswer{"female": {option: "강릉"}}},
}

var seedChatList = []struct {
	minutesAgo int
	author     string
	body       string
	effect     string
	question   string // 붙여 보낸 질문의 글
}{
	{1500, "male", "오늘도 고생했어. 잘 자", "moon", ""},
	{1498, "female", "너도 잘 자", "moon", ""},
	{960, "female", "좋은 아침!", "sun", ""},
	{955, "male", "일찍 일어났네", "", ""},
	{350, "female", "바다 보고 싶어서 강릉 골랐어", "", "12월 여행 어디로 갈까?"},
	{345, "male", "부산도 바다 있는데? 맛집은 부산이 더 많을걸", "", "12월 여행 어디로 갈까?"},
	{130, "female", "이번 주 토요일에 볼까?", "", ""},
	{128, "male", "좋아, 저녁 먹자", "", ""},
	{126, "female", "먹고 싶은 거 생각해 둘게", "", ""},
}

func seedChat(ctx context.Context, tx pgx.Tx, coupleID string, ids map[string]string, now time.Time) error {
	for i, m := range seedChatList {
		if _, err := tx.Exec(ctx, `insert into chat_messages (id, couple_id, user_id, seq, rev, kind, body, effect, created_at, question_id)
			values (gen_random_uuid(), $1, $2, $3, $3, 'text', $4, nullif($5, ''), $6, (select id from questions where couple_id = $1 and title = $7))`,
			coupleID, ids[m.author], i+1, m.body, m.effect, now.Add(-time.Duration(m.minutesAgo)*time.Minute), m.question); err != nil {
			return err
		}
	}
	for _, id := range ids {
		if _, err := tx.Exec(ctx, `insert into chat_reads (couple_id, user_id, read_seq) values ($1, $2, $3)`, coupleID, id, len(seedChatList)); err != nil {
			return err
		}
	}
	_, err := tx.Exec(ctx, `update couples set chat_rev = $2 where id = $1`, coupleID, len(seedChatList))
	return err
}

func seedQuestions(ctx context.Context, tx pgx.Tx, coupleID string, ids map[string]string, now time.Time) error {
	for _, q := range seedQuestionList {
		created := now.Add(-time.Duration(q.hoursAgo) * time.Hour)
		var qid string
		if err := tx.QueryRow(ctx, `insert into questions (couple_id, author_id, title, kind, mode, created_at) values ($1, $2, $3, $4, $5, $6) returning id::text`,
			coupleID, ids[q.author], q.title, q.kind, q.mode, created).Scan(&qid); err != nil {
			return err
		}
		optionIDs := map[string]string{}
		for i, label := range q.options {
			var oid string
			if err := tx.QueryRow(ctx, `insert into question_options (question_id, author_id, label, created_at) values ($1, $2, $3, $4) returning id::text`,
				qid, ids[q.author], label, created.Add(time.Duration(i)*time.Second)).Scan(&oid); err != nil {
				return err
			}
			optionIDs[label] = oid
		}
		for who, ans := range q.answers {
			var optionID, body *string
			if ans.option != "" {
				id := optionIDs[ans.option]
				optionID = &id
			} else {
				body = &ans.body
			}
			if _, err := tx.Exec(ctx, `insert into question_answers (question_id, user_id, option_id, body, updated_at) values ($1, $2, $3, $4, $5)`,
				qid, ids[who], optionID, body, created.Add(time.Hour)); err != nil {
				return err
			}
		}
		if q.poked {
			if _, err := tx.Exec(ctx, `insert into question_pokes (question_id, from_user_id, created_at) values ($1, $2, $3)`,
				qid, ids[q.author], now.Add(-2*time.Hour)); err != nil {
				return err
			}
		}
	}
	return nil
}

var seedBucketList = []struct {
	author     string
	title      string
	categories []string
	daysAgo    int
	doneBy     string
}{
	{author: "female", title: "성수동 소금빵 먹기", categories: []string{"eat", "go"}, daysAgo: 1},
	{author: "male", title: "제주도 한 달 살기", categories: []string{"go", "do"}, daysAgo: 3},
	{author: "female", title: "커플 요가 같이 배우기", categories: []string{"do"}, daysAgo: 5},
	{author: "male", title: "오마카세 가 보기", categories: []string{"eat"}, daysAgo: 8},
	{author: "female", title: "둘이 찍은 사진으로 앨범 만들기", categories: []string{}, daysAgo: 12},
	{author: "male", title: "한강에서 라면 끓여 먹기", categories: []string{"eat", "do"}, daysAgo: 20, doneBy: "female"},
}

func seedBucket(ctx context.Context, tx pgx.Tx, coupleID string, ids map[string]string, now time.Time) error {
	for _, b := range seedBucketList {
		created := now.AddDate(0, 0, -b.daysAgo)
		var doneAt *time.Time
		var doneBy *string
		if b.doneBy != "" {
			at, by := created.AddDate(0, 0, 4), ids[b.doneBy]
			doneAt, doneBy = &at, &by
		}
		if _, err := tx.Exec(ctx, `insert into bucket_items (couple_id, author_id, title, categories, created_at, done_at, done_by)
			values ($1, $2, $3, $4, $5, $6, $7)`, coupleID, ids[b.author], b.title, b.categories, created, doneAt, doneBy); err != nil {
			return err
		}
	}
	return nil
}

type seedFood struct {
	author       string
	name         string
	memo         string
	daysAgo      int
	eatenDaysAgo int
	// eatenDaysAgo보다 전에 같이 먹은 날
	earlierDaysAgo []int
}

// 먹도감이 길어졌을 때의 화면과 랜덤 뽑기를 볼 수 있게, 아래 목록보다 앞서 담은 음식을 사흘 간격으로 채운다.
var seedOlderFoodNames = []string{
	"김치찌개", "된장찌개", "부대찌개", "순두부찌개", "삼겹살", "족발", "보쌈", "치킨", "떡볶이", "순대",
	"김밥", "짜장면", "짬뽕", "탕수육", "냉모밀", "우동", "라멘", "돈카츠", "규동", "초밥",
	"회덮밥", "물회", "대게", "랍스터", "연어덮밥", "피자", "파스타", "리조또", "스테이크", "햄버거",
	"타코", "부리토", "쌀국수", "분짜", "팟타이", "나시고렝", "커리", "탄두리 치킨", "케밥", "샤브샤브",
	"스키야키", "오코노미야키", "타코야키", "야키토리", "곰탕", "설렁탕", "삼계탕", "갈비찜", "불고기", "비빔밥",
	"콩국수", "칼국수", "수제비", "만두", "호떡", "빙수", "마카롱", "티라미수", "젤라또", "와플",
	"츄러스", "베이글", "크루아상", "도넛", "팥죽",
}

// 셋 중 하나는 아직 안 먹은 음식으로 둔다.
func seedOlderFoods() []seedFood {
	foods := make([]seedFood, len(seedOlderFoodNames))
	for i, name := range seedOlderFoodNames {
		f := seedFood{author: "female", name: name, daysAgo: 60 + (len(seedOlderFoodNames)-i)*3, eatenDaysAgo: -1}
		if i%2 == 1 {
			f.author = "male"
		}
		if i%3 != 2 {
			f.eatenDaysAgo = f.daysAgo - 1 - i%5
		}
		foods[i] = f
	}
	return foods
}

// 먹도감. eatenDaysAgo가 0보다 작으면 아직 안 먹은 음식이다. 담은 순서가 도감 번호라 오래된 것부터 적는다.
var seedFoodList = append(seedOlderFoods(), []seedFood{
	{author: "female", name: "마라탕", memo: "도윤이 처음 먹어 본 날. 2단계도 매워했다", daysAgo: 58, eatenDaysAgo: 9, earlierDaysAgo: []int{31, 55}},
	{author: "male", name: "평양냉면", memo: "슴슴한데 자꾸 생각나는 맛", daysAgo: 52, eatenDaysAgo: 44},
	{author: "female", name: "소금빵", memo: "성수동에서 30분 줄 서서 먹음", daysAgo: 47, eatenDaysAgo: 16, earlierDaysAgo: []int{40}},
	{author: "male", name: "양꼬치", daysAgo: 41, eatenDaysAgo: -1},
	{author: "female", name: "감자탕", memo: "비 오는 날 뼈 발라 주기 대결", daysAgo: 36, eatenDaysAgo: 30},
	{author: "female", name: "훠궈", daysAgo: 33, eatenDaysAgo: -1},
	{author: "male", name: "오마카세", memo: "100일 기념으로 가기로 함", daysAgo: 29, eatenDaysAgo: -1},
	{author: "male", name: "닭갈비", memo: "춘천까지 가서 먹은 철판 닭갈비", daysAgo: 24, eatenDaysAgo: 19},
	{author: "female", name: "크로플", daysAgo: 20, eatenDaysAgo: 12},
	{author: "male", name: "곱창전골", daysAgo: 16, eatenDaysAgo: -1},
	{author: "female", name: "똠얌꿍", memo: "서연은 고수 빼고", daysAgo: 13, eatenDaysAgo: -1},
	{author: "male", name: "한강 라면", memo: "끓여 주는 기계가 제일 신기했다", daysAgo: 10, eatenDaysAgo: 6},
	{author: "female", name: "에그타르트", daysAgo: 7, eatenDaysAgo: -1},
	{author: "male", name: "딤섬", daysAgo: 4, eatenDaysAgo: -1},
	{author: "female", name: "붕어빵", memo: "첫눈 오는 날 팥이랑 슈크림 반반", daysAgo: 2, eatenDaysAgo: 0},
}...)

// 먹도감 시드 음식의 카테고리. 여섯 갈래에 안 맞는 음식은 카테고리 없이 담는다.
var seedFoodCategories = map[string][]string{
	"쌀국수":    {"asian"},
	"분짜":     {"asian"},
	"팟타이":    {"asian"},
	"나시고렝":   {"asian"},
	"커리":     {"asian"},
	"탄두리 치킨": {"asian"},
	"케밥":     {"asian"},
	"똠얌꿍":    {"asian"},
	"김치찌개":   {"korean"},
	"된장찌개":   {"korean"},
	"부대찌개":   {"korean"},
	"순두부찌개":  {"korean"},
	"삼겹살":    {"korean"},
	"족발":     {"korean"},
	"보쌈":     {"korean"},
	"치킨":     {"korean"},
	"떡볶이":    {"korean"},
	"순대":     {"korean"},
	"김밥":     {"korean"},
	"물회":     {"korean"},
	"대게":     {"korean"},
	"곰탕":     {"korean"},
	"설렁탕":    {"korean"},
	"삼계탕":    {"korean"},
	"갈비찜":    {"korean"},
	"불고기":    {"korean"},
	"비빔밥":    {"korean"},
	"콩국수":    {"korean"},
	"칼국수":    {"korean"},
	"수제비":    {"korean"},
	"만두":     {"korean", "chinese"},
	"호떡":     {"korean", "dessert"},
	"빙수":     {"korean", "dessert"},
	"팥죽":     {"korean"},
	"감자탕":    {"korean"},
	"닭갈비":    {"korean"},
	"곱창전골":   {"korean"},
	"한강 라면":  {"korean"},
	"붕어빵":    {"korean", "dessert"},
	"평양냉면":   {"korean"},
	"피자":     {"western"},
	"파스타":    {"western"},
	"리조또":    {"western"},
	"스테이크":   {"western"},
	"햄버거":    {"western"},
	"랍스터":    {"western"},
	"와플":     {"western", "dessert"},
	"크루아상":   {"western", "dessert"},
	"베이글":    {"western", "dessert"},
	"크로플":    {"western", "dessert"},
	"에그타르트":  {"western", "dessert"},
	"소금빵":    {"western", "dessert"},
	"도넛":     {"western", "dessert"},
	"츄러스":    {"western", "dessert"},
	"타코":     {"western"},
	"부리토":    {"western"},
	"티라미수":   {"western", "dessert"},
	"젤라또":    {"western", "dessert"},
	"짜장면":    {"chinese"},
	"짬뽕":     {"chinese"},
	"탕수육":    {"chinese"},
	"마라탕":    {"chinese"},
	"양꼬치":    {"chinese"},
	"훠궈":     {"chinese"},
	"딤섬":     {"chinese"},
	"냉모밀":    {"japanese"},
	"우동":     {"japanese"},
	"라멘":     {"japanese"},
	"돈카츠":    {"japanese"},
	"규동":     {"japanese"},
	"초밥":     {"japanese"},
	"회덮밥":    {"japanese"},
	"연어덮밥":   {"japanese"},
	"샤브샤브":   {"japanese"},
	"스키야키":   {"japanese"},
	"오코노미야키": {"japanese"},
	"타코야키":   {"japanese"},
	"야키토리":   {"japanese"},
	"오마카세":   {"japanese"},
	"마카롱":    {"dessert"},
}

func seedFoods(ctx context.Context, tx pgx.Tx, coupleID string, ids map[string]string, now time.Time) error {
	today := core.DayOf(now)
	for i, f := range seedFoodList {
		var eatenOn *core.Day
		if f.eatenDaysAgo >= 0 {
			d := today.AddDate(0, 0, -f.eatenDaysAgo)
			eatenOn = &d
		}
		if _, err := tx.Exec(ctx, `insert into food_items (couple_id, author_id, name, memo, created_at, eaten_on, categories, no) values ($1, $2, $3, $4, $5, $6, $7, $8)`,
			coupleID, ids[f.author], f.name, f.memo, now.AddDate(0, 0, -f.daysAgo), eatenOn, append([]string{}, seedFoodCategories[f.name]...), i+1); err != nil {
			return err
		}
	}
	if _, err := tx.Exec(ctx, `update couples set food_no = $2 where id = $1`, coupleID, len(seedFoodList)); err != nil {
		return err
	}
	for _, f := range seedFoodList {
		for _, daysAgo := range append([]int{f.eatenDaysAgo}, f.earlierDaysAgo...) {
			if daysAgo < 0 {
				continue
			}
			if _, err := tx.Exec(ctx, `insert into food_eaten_days (food_id, day, checked_by, checked_at)
				select id, $3::date, author_id, ($3::date + time '21:00') at time zone 'Asia/Seoul' from food_items where couple_id = $1 and name = $2`,
				coupleID, f.name, today.AddDate(0, 0, -daysAgo)); err != nil {
				return err
			}
		}
	}
	// 가장 최근에 먹은 음식에 두 사람의 댓글과 별점을 하나씩 둔다.
	if _, err := tx.Exec(ctx, `insert into food_comments (food_id, user_id, body, rating, created_at)
		select f.id, c.user_id::uuid, c.body, c.rating, c.at from (select id from food_items where couple_id = $1 and eaten_on is not null order by eaten_on desc, no desc limit 1) f,
			(values ($2, '남김없이 다 먹었다. 또 먹자', 4.5, $4::timestamptz - interval '2 hours'), ($3, '다음엔 두 개 시키자', 4, $4::timestamptz - interval '1 hour')) c(user_id, body, rating, at)`,
		coupleID, ids["female"], ids["male"], now); err != nil {
		return err
	}
	return nil
}
