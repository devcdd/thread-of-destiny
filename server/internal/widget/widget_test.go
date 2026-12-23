package widget

import (
	"context"
	"encoding/json"
	"math"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"thread-of-destiny/server/internal/core"
	"thread-of-destiny/server/internal/geo"
	"thread-of-destiny/server/internal/httpx"
	"thread-of-destiny/server/internal/schedule"
)

func TestNextWidgetSchedule(t *testing.T) {
	// 아래 경우들은 끄적끄적 머리 띠의 dday.test.ts(apps/web/src/shared/lib)와 같은 규칙을 본다.
	today := time.Date(2026, 12, 10, 0, 0, 0, 0, time.UTC)
	const noon = "12:00"
	clock := func(s string) *string { return &s }
	trip := schedule.Schedule{Title: "제주도 여행", StartsOn: "2026-12-22", EndsOn: "2026-12-24", Together: true}
	party := schedule.Schedule{AuthorID: "you", Title: "회사 송년회", StartsOn: "2026-12-15", EndsOn: "2026-12-15", StartTime: clock("19:00")}
	mine := schedule.Schedule{AuthorID: "me", Title: "치과", StartsOn: "2026-12-15", EndsOn: "2026-12-15"}
	ongoing := schedule.Schedule{Title: "강릉 여행", StartsOn: "2026-12-08", EndsOn: "2026-12-11", Together: true}
	brunch := schedule.Schedule{Title: "브런치", StartsOn: "2026-12-10", EndsOn: "2026-12-10", StartTime: clock("10:00"), EndTime: clock("11:30"), Together: true}
	movie := schedule.Schedule{Title: "영화", StartsOn: "2026-12-10", EndsOn: "2026-12-10", StartTime: clock("10:00"), Together: true}
	dinner := schedule.Schedule{Title: "저녁 약속", StartsOn: "2026-12-10", EndsOn: "2026-12-10", StartTime: clock("19:00"), EndTime: clock("21:00"), Together: true}
	leaving := schedule.Schedule{Title: "부산 여행", StartsOn: "2026-12-08", EndsOn: "2026-12-10", StartTime: clock("09:00"), EndTime: clock("10:00"), Together: true}
	seen := schedule.Schedule{Title: "호프", StartsOn: "2026-12-10", EndsOn: "2026-12-10", Together: true, FromSeen: true}
	ended := schedule.Schedule{Title: "지난 일정", StartsOn: "2026-12-01", EndsOn: "2026-12-09", Together: true}
	day300 := core.Anniversary{Day: "2026-12-10", Title: "300일"}
	day400 := core.Anniversary{Day: "2026-12-13", Title: "400일"}
	birthday := core.Anniversary{Day: "2026-12-22", Title: "서연 생일"}

	cases := []struct {
		name          string
		schedules     []schedule.Schedule
		anniversaries []core.Anniversary
		clock         string
		title, owner  string
		day           string
		daysLeft      int
	}{
		{"기념일이 더 이르면 기념일", []schedule.Schedule{trip}, []core.Anniversary{day400}, noon, "400일", "anniversary", "2026-12-13", 3},
		{"함께하는 일정이 더 이르면 일정", []schedule.Schedule{trip}, []core.Anniversary{{Day: "2026-12-25", Title: "500일"}}, noon, "제주도 여행", "both", "2026-12-22", 12},
		{"혼자 하는 일정은 세지 않는다", []schedule.Schedule{party, mine, trip}, nil, noon, "제주도 여행", "both", "2026-12-22", 12},
		{"같은 날이면 기념일이 앞", []schedule.Schedule{trip}, []core.Anniversary{birthday}, noon, "서연 생일", "anniversary", "2026-12-22", 12},
		{"오늘도 같은 날이면 기념일이 앞", []schedule.Schedule{ongoing, dinner}, []core.Anniversary{day300}, noon, "300일", "anniversary", "2026-12-10", 0},
		{"이미 시작한 일정은 오늘", []schedule.Schedule{ongoing, trip}, []core.Anniversary{day400}, noon, "강릉 여행", "both", "2026-12-10", 0},
		{"오늘 시작하는 일정이 이어지는 일정보다 앞", []schedule.Schedule{ongoing, dinner}, nil, noon, "저녁 약속", "both", "2026-12-10", 0},
		{"끝나는 시각이 지나면 이어지는 일정", []schedule.Schedule{ongoing, dinner}, nil, "21:00", "강릉 여행", "both", "2026-12-10", 0},
		{"끝나는 시각 전에는 남는다", []schedule.Schedule{brunch, trip}, nil, "11:29", "브런치", "both", "2026-12-10", 0},
		{"오늘 끝난 시간 일정은 건너뜀", []schedule.Schedule{brunch, trip}, nil, "11:30", "제주도 여행", "both", "2026-12-22", 12},
		{"끝나는 시각이 없으면 그날 내내", []schedule.Schedule{movie, trip}, nil, "23:59", "영화", "both", "2026-12-10", 0},
		{"여러 날 일정은 끝나는 날의 끝나는 시각까지", []schedule.Schedule{leaving, trip}, nil, "09:59", "부산 여행", "both", "2026-12-10", 0},
		{"여러 날 일정도 끝나는 시각이 지나면 건너뜀", []schedule.Schedule{leaving, trip}, nil, "10:00", "제주도 여행", "both", "2026-12-22", 12},
		{"끝난 일정은 건너뜀", []schedule.Schedule{ended, trip}, nil, noon, "제주도 여행", "both", "2026-12-22", 12},
		{"이미 본 작품의 일정은 건너뜀", []schedule.Schedule{seen, trip}, nil, noon, "제주도 여행", "both", "2026-12-22", 12},
	}
	for _, c := range cases {
		got, day := nextWidgetSchedule(c.schedules, c.anniversaries, today, c.clock)
		if got == nil || got.Title != c.title || got.Owner != c.owner || day != c.day || got.DaysLeft != c.daysLeft {
			t.Errorf("%s: %+v %s", c.name, got, day)
		}
	}
	for name, schedules := range map[string][]schedule.Schedule{"끝난 일정뿐": {ended}, "혼자 하는 일정뿐": {party, mine}} {
		if got, day := nextWidgetSchedule(schedules, nil, today, noon); got != nil || day != "" {
			t.Errorf("%s이면 nil이어야 합니다: %+v %s", name, got, day)
		}
	}
	if got, _ := nextWidgetSchedule([]schedule.Schedule{dinner}, nil, today, noon); got.StartTime == nil || *got.StartTime != "19:00" {
		t.Errorf("시작 시각이 빠졌습니다: %+v", got)
	}
}

func TestWidgetSnippet(t *testing.T) {
	if got := widgetSnippet("퇴근길에\n붕어빵   샀어 "); got != "퇴근길에 붕어빵 샀어" {
		t.Errorf("한 줄로 펴지 못했습니다: %q", got)
	}
	long := widgetSnippet(strings.Repeat("가", widgetDiaryRunes+10))
	if []rune(long)[widgetDiaryRunes] != '…' || len([]rune(long)) != widgetDiaryRunes+1 {
		t.Errorf("긴 글을 자르지 못했습니다: %q", long)
	}
}

func TestDailyPick(t *testing.T) {
	today := time.Date(2026, 12, 10, 0, 0, 0, 0, time.UTC)
	first := dailyPick("couple", today, 37)
	if first < 0 || first >= 37 || first != dailyPick("couple", today, 37) {
		t.Fatalf("같은 날 같은 커플이면 같은 값이어야 합니다: %d", first)
	}
	seen := map[int]bool{}
	for i := range 30 {
		seen[dailyPick("couple", today.AddDate(0, 0, i), 37)] = true
	}
	if len(seen) < 10 {
		t.Errorf("날마다 고르는 값이 너무 겹칩니다: %d가지", len(seen))
	}
}

func TestTripTrack(t *testing.T) {
	start := time.Date(2026, 12, 8, 12, 0, 0, 0, time.UTC)
	at := func(minutes float64) time.Time { return start.Add(time.Duration(minutes * float64(time.Minute))) }
	// 100분 길을 가다 40분째에 만나 5분 머문다.
	path := geo.TripPath{Km: 100, StartedAt: at(0), ArrivesAt: at(100)}.WithPauses([]time.Time{at(40)})

	track := trackFrom(path, at(10))
	wantAt := []time.Time{at(10), at(40), at(45), at(45).Add(geo.MeetBoost), path.ArrivesAt}
	wantProgress := []float64{0.1, 0.4, 0.4, 0.45, 1}
	if len(track) != len(wantAt) {
		t.Fatalf("빠르기가 바뀌는 때마다 점이 있어야 한다: %+v", track)
	}
	for i, point := range track {
		if !point.At.Equal(wantAt[i]) || math.Abs(point.Progress-wantProgress[i]) > 1e-6 {
			t.Errorf("%d번째 점: %v %v, 바란 것 %v %v", i, point.At, point.Progress, wantAt[i], wantProgress[i])
		}
	}

	// 멈춘 동안 받으면 지금 자리와 다시 가는 때의 자리가 같다.
	resting := trackFrom(path, at(42))
	if len(resting) != 4 || resting[0].Progress != resting[1].Progress || !resting[1].At.Equal(at(45)) {
		t.Errorf("멈춘 동안의 점: %+v", resting)
	}
	if done := trackFrom(path, path.ArrivesAt.Add(time.Minute)); len(done) != 1 || done[0].Progress != 1 {
		t.Errorf("닿은 뒤에는 점 하나여야 한다: %+v", done)
	}
}

func TestPokeBursts(t *testing.T) {
	var b pokeBursts
	if !b.add("a") || b.add("a") || !b.add("b") {
		t.Fatal("사람마다 첫 찌르기에서만 새로 모으기 시작해야 합니다")
	}
	if got := b.take("a"); got != 2 {
		t.Fatalf("take = %d", got)
	}
	if got := b.take("a"); got != 0 {
		t.Fatalf("꺼낸 뒤에는 비어야 합니다: %d", got)
	}
	if !b.add("a") {
		t.Fatal("꺼낸 뒤에는 다시 모으기 시작해야 합니다")
	}
	for range core.PokesPerRequestMax + 10 {
		b.add("c")
	}
	if got := b.take("c"); got != core.PokesPerRequestMax {
		t.Fatalf("한 번에 보내는 횟수를 넘겼습니다: %d", got)
	}
}

func widgetRequest(a *Service, method, path, token string, h httpx.Handler) *httptest.ResponseRecorder {
	req := httptest.NewRequest(method, path, nil)
	if token != "" {
		req.Header.Set("Authorization", "Bearer "+token)
	}
	rec := httptest.NewRecorder()
	h.ServeHTTP(rec, req)
	return rec
}

func issueWidgetToken(t *testing.T, a *Service, u core.User) string {
	t.Helper()
	req := httptest.NewRequest(http.MethodPost, "/api/widget/token", nil)
	rec := httptest.NewRecorder()
	httpx.Handler(a.HandleCreateWidgetToken).ServeHTTP(rec, req.WithContext(context.WithValue(req.Context(), core.CtxKey{}, u)))
	var body struct {
		Token string `json:"token"`
	}
	if err := json.Unmarshal(rec.Body.Bytes(), &body); err != nil || rec.Code != http.StatusOK || body.Token == "" {
		t.Fatalf("토큰을 받지 못했습니다: %d %s", rec.Code, rec.Body)
	}
	return body.Token
}

func TestWidgetToken(t *testing.T) {
	a := newDBApp(t)
	u := newTestUser(t, a)
	summary := a.RequireWidget(a.HandleWidgetSummary)

	if rec := widgetRequest(a, http.MethodGet, "/api/widget", "없는토큰", summary); rec.Code != http.StatusUnauthorized {
		t.Fatalf("모르는 토큰을 받아들였습니다: %d", rec.Code)
	}
	token := issueWidgetToken(t, a, u)
	rec := widgetRequest(a, http.MethodGet, "/api/widget", token, summary)
	var res widgetSummary
	if err := json.Unmarshal(rec.Body.Bytes(), &res); err != nil || rec.Code != http.StatusOK || res.Linked {
		t.Fatalf("상대가 없으면 linked가 false여야 합니다: %d %s", rec.Code, rec.Body)
	}

	if rec := widgetRequest(a, http.MethodDelete, "/api/widget/token", token, a.HandleDeleteWidgetToken); rec.Code != http.StatusNoContent {
		t.Fatalf("토큰을 지우지 못했습니다: %d", rec.Code)
	}
	if rec := widgetRequest(a, http.MethodGet, "/api/widget", token, summary); rec.Code != http.StatusUnauthorized {
		t.Fatalf("지운 토큰을 받아들였습니다: %d", rec.Code)
	}

	first := issueWidgetToken(t, a, u)
	// created_at이 같으면 어느 것을 지울지 정해지지 않아서 첫 토큰을 옛것으로 만든다.
	if _, err := a.DB.Exec(context.Background(), `update widget_tokens set created_at = now() - interval '1 hour' where token_hash = $1`, core.HashToken(first)); err != nil {
		t.Fatal(err)
	}
	for range widgetTokensPerUser {
		issueWidgetToken(t, a, u)
	}
	if rec := widgetRequest(a, http.MethodGet, "/api/widget", first, summary); rec.Code != http.StatusUnauthorized {
		t.Fatalf("가장 오래된 토큰이 남아 있습니다: %d", rec.Code)
	}
}

func TestWidgetSummary(t *testing.T) {
	a := newDBApp(t)
	ctx := context.Background()
	texts, links := widgetTexts, widgetLinks
	widgetTexts, widgetLinks = map[string]string{"write.go": "쓰러 가 볼까요"}, map[string]string{"write.todo": "/?side=mine"}
	t.Cleanup(func() { widgetTexts, widgetLinks = texts, links })
	me, partner := newTestCouple(t, a)
	exec := func(sql string, args ...any) {
		t.Helper()
		if _, err := a.DB.Exec(ctx, sql, args...); err != nil {
			t.Fatal(err)
		}
	}
	// 사귄 날이 오늘이면 "1일" 기념일이 일정보다 앞선다.
	exec(`update couples set started_on = $2 where id = $1`, *me.CoupleID, core.DayOf(a.Now()).AddDate(0, 0, -10))
	exec(`update users set nickname = '서연', pet_name = '연두', pet_gender = 'female', location_label = '부산', location_lat = 35.1796, location_lng = 129.0756 where id = $1`, partner.ID)
	exec(`update users set nickname = '도윤', location_label = '서울', location_lat = 37.5665, location_lng = 126.978 where id = $1`, me.ID)
	exec(`insert into entries (user_id, day, body) values ($1, $2, '퇴근길에' || chr(10) || '붕어빵 샀어')`, partner.ID, core.DayOf(a.Now()))
	exec(`insert into comments (entry_id, user_id, body) select id, $1, '맛있겠다' from entries`, me.ID)
	tripDay := core.DayOf(a.Now()).AddDate(0, 0, 3)
	exec(`insert into schedules (couple_id, author_id, title, starts_on, ends_on, together) values ($1, $2, '제주도 여행', $3, $3, true)`,
		*me.CoupleID, me.ID, tripDay)
	// 상대 혼자 하는 일정은 더 일러도 고르지 않는다.
	exec(`insert into schedules (couple_id, author_id, title, starts_on, ends_on, together) values ($1, $2, '회사 송년회', $3, $3, false)`,
		*me.CoupleID, partner.ID, core.DayOf(a.Now()).AddDate(0, 0, 1))
	exec(`insert into food_items (couple_id, author_id, name, eaten_on, created_at, no) values ($1, $2, '떡볶이', current_date, now() - interval '2 hours', 1),
		($1, $2, '마라탕', null, now() - interval '1 hour', 4)`, *me.CoupleID, me.ID)
	exec(`insert into food_categories (couple_id, name) values ($1, '야식')`, *me.CoupleID)
	exec(`update food_items set categories = '{chinese}', custom_categories = array(select id from food_categories) where name = '마라탕'`)
	exec(`insert into poke_totals (user_id, couple_id, total) values ($1, $2, 12)`, me.ID, *me.CoupleID)
	exec(`insert into map_trips (couple_id, user_id, traveler, from_lat, from_lng, to_lat, to_lng, distance_km, started_at, arrives_at)
		values ($1, $2, 'rabbit', 37.5665, 126.978, 35.1796, 129.0756, 325, now() - interval '1 hour', now() + interval '1 hour')`, *me.CoupleID, me.ID)

	rec := widgetRequest(a, http.MethodGet, "/api/widget", issueWidgetToken(t, a, me), a.RequireWidget(a.HandleWidgetSummary))
	var res widgetSummary
	if err := json.Unmarshal(rec.Body.Bytes(), &res); err != nil || rec.Code != http.StatusOK {
		t.Fatalf("요약을 받지 못했습니다: %d %s", rec.Code, rec.Body)
	}
	if !res.Linked || res.Me.Nickname != "도윤" || res.Partner.Nickname != "서연" || res.Me.Color == res.Partner.Color {
		t.Errorf("두 사람: %+v %+v", res.Me, res.Partner)
	}
	if res.PokeTotal != 12 {
		t.Errorf("찌른 횟수: %d", res.PokeTotal)
	}
	if res.Schedule == nil || res.Schedule.Title != "제주도 여행" || res.Schedule.Owner != "both" || res.Schedule.DaysLeft != 3 {
		t.Errorf("일정: %+v", res.Schedule)
	}
	if got := res.Pets["partner"]; got.Name != "연두" || !got.Ready {
		t.Errorf("상대 캐릭터: %+v", got)
	}
	if got := res.Pets["mine"]; got.Name != "도윤" || got.Ready {
		t.Errorf("이름을 안 지은 캐릭터는 닉네임을 써야 합니다: %+v", got)
	}
	if res.Diary.Mine || !res.Diary.Partner || res.Diary.PartnerBody != "퇴근길에 붕어빵 샀어" || res.Diary.Comments != 1 {
		t.Errorf("끄적끄적: %+v", res.Diary)
	}
	if res.Map.DistanceKm == nil || len(res.Map.Trips) != 1 {
		t.Fatalf("지도: %+v", res.Map)
	}
	if trip := res.Map.Trips[0]; trip.Name != "토끼" || !trip.FromMe || trip.Progress < 0.45 || trip.Progress > 0.55 {
		t.Errorf("가는 중인 것: %+v", trip)
	}
	if track := res.Map.Trips[0].Track; len(track) != 2 || track[0].Progress != res.Map.Trips[0].Progress || track[1].Progress != 1 {
		t.Errorf("멈추지 않는 것은 지금과 도착, 두 점이어야 합니다: %+v", track)
	}
	if res.Foods.Today == nil || res.Foods.Today.Name != "마라탕" || res.Foods.Today.No != 4 || res.Foods.Todo != 1 || res.Foods.Done != 1 {
		t.Errorf("먹도감: %+v %+v", res.Foods, res.Foods.Today)
	} else if got := res.Foods.Today.Categories; len(got) != 2 || got[0] != "chinese" || res.Texts["food.category."+got[1]] != "야식" {
		t.Errorf("직접 추가한 카테고리는 이름을 같이 보내야 합니다: %v %+v", got, res.Texts)
	}
	if len(widgetTexts) != 1 {
		t.Errorf("widgetTexts에 한 커플의 카테고리 이름이 남았습니다: %+v", widgetTexts)
	}
	if res.Texts["write.go"] != "쓰러 가 볼까요" || res.Links["write.todo"] != "/?side=mine" || res.RefreshSeconds != widgetRefreshSeconds {
		t.Errorf("바꿔 쓸 문구와 주소: %+v %+v %d", res.Texts, res.Links, res.RefreshSeconds)
	}
	// 일정 위젯을 누르면 고른 날의 캘린더가 열린다. 요청마다 다른 주소라 모두가 같이 쓰는 widgetLinks는 건드리지 않는다.
	if want := "/calendar?day=" + core.FormatDay(tripDay); res.Links["schedule"] != want {
		t.Errorf("일정 위젯 주소: %q, want %q", res.Links["schedule"], want)
	}
	if _, shared := widgetLinks["schedule"]; shared {
		t.Errorf("widgetLinks에 한 사람의 일정 주소가 남았습니다: %+v", widgetLinks)
	}
}

func TestWidgetHintsMatchState(t *testing.T) {
	a := newDBApp(t)
	ctx := context.Background()
	me, partner := newTestCouple(t, a)
	texts := func() map[string]string {
		t.Helper()
		rec := widgetRequest(a, http.MethodGet, "/api/widget", issueWidgetToken(t, a, me), a.RequireWidget(a.HandleWidgetSummary))
		var res widgetSummary
		if err := json.Unmarshal(rec.Body.Bytes(), &res); err != nil || rec.Code != http.StatusOK {
			t.Fatalf("요약 %d %s", rec.Code, rec.Body)
		}
		return res.Texts
	}
	set := func(sql, id string) {
		t.Helper()
		if _, err := a.DB.Exec(ctx, sql, id); err != nil {
			t.Fatal(err)
		}
	}
	const pick, place = `update users set pet_gender = 'female' where id = $1`, `update users set location_label = '서울', location_lat = 37.5665, location_lng = 126.978 where id = $1`

	got := texts()
	if got["pet.create"] != "앱에서 서로의 캐릭터를 골라 주세요" {
		t.Fatalf("둘 다 캐릭터가 없을 때: %q", got["pet.create"])
	}
	if _, ok := got["map.register"]; ok {
		t.Fatalf("위치가 없으면 등록하라는 위젯의 문구를 그대로 둬야 합니다: %q", got["map.register"])
	}

	// 상대 캐릭터만 있으면 빈 칸은 내 캐릭터뿐이고, 그건 상대가 골라야 생긴다.
	set(pick, partner.ID)
	set(place, me.ID)
	got = texts()
	if got["pet.create"] != "상대가 고르면 여기에 나와요" {
		t.Fatalf("내 캐릭터만 없을 때: %q", got["pet.create"])
	}
	if _, ok := got["map.register"]; ok {
		t.Fatalf("한 사람만 등록했을 때도 위젯의 문구를 그대로 둬야 합니다: %q", got["map.register"])
	}

	set(pick, me.ID)
	set(place, partner.ID)
	got = texts()
	if _, ok := got["pet.create"]; ok {
		t.Fatalf("내 캐릭터가 있으면 위젯의 문구를 그대로 둬야 합니다: %q", got["pet.create"])
	}
	if got["map.register"] != "잠시 뒤에 다시 보여 줄게요" {
		t.Fatalf("둘 다 등록했을 때: %q", got["map.register"])
	}
}

func TestFlushWidgetPokes(t *testing.T) {
	a := newDBApp(t)
	me, _ := newTestCouple(t, a)
	poke := a.RequireWidget(a.HandleWidgetPoke)
	token := issueWidgetToken(t, a, me)
	for range 3 {
		if rec := widgetRequest(a, http.MethodPost, "/api/widget/poke", token, poke); rec.Code != http.StatusAccepted {
			t.Fatalf("찌르기를 받지 않았습니다: %d", rec.Code)
		}
	}
	// 타이머를 기다리지 않고 바로 보낸다. 타이머가 나중에 돌아도 모은 것이 없어서 아무 일도 하지 않는다.
	a.flushWidgetPokes(me.ID)
	var count, total int
	if err := a.DB.QueryRow(context.Background(), `select p.count, t.total from pokes p join poke_totals t on t.user_id = p.from_user_id where p.from_user_id = $1`, me.ID).Scan(&count, &total); err != nil {
		t.Fatal(err)
	}
	if count != 3 || total != 3 {
		t.Fatalf("세 번 누른 것이 한 번에 가야 합니다: count=%d total=%d", count, total)
	}
}
