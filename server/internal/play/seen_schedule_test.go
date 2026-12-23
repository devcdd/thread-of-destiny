package play

import (
	"context"
	"net/http"
	"strings"
	"testing"

	"github.com/jackc/pgx/v5"

	"thread-of-destiny/server/internal/core"
)

type seenSchedule struct {
	ID, Title, Day, Location string
	Time                     *string
	Together, FromDex        bool
	Places                   int
}

func schedulesOf(t *testing.T, a *Service, u core.User) []seenSchedule {
	t.Helper()
	rows, err := a.DB.Query(context.Background(), `select id::text, title, starts_on::text, location, to_char(start_time, 'HH24:MI'), together, from_dex,
		(select count(*)::int from schedule_places p where p.schedule_id = s.id) from schedules s where couple_id = $1 order by starts_on`, u.CoupleID)
	if err != nil {
		t.Fatal(err)
	}
	list, err := pgx.CollectRows(rows, pgx.RowToStructByPos[seenSchedule])
	if err != nil {
		t.Fatal(err)
	}
	return list
}

func clockOf(s *string) string {
	if s == nil {
		return ""
	}
	return *s
}

func TestSeenSchedule(t *testing.T) {
	a := newDBApp(t)
	me, partner := newTestCouple(t, a)
	today := core.DayOf(a.Now())
	day, earlier := core.FormatDay(today.AddDate(0, 0, -1)), core.FormatDay(today.AddDate(0, 0, -3))
	const place = `{"label":"샤롯데씨어터","address":"서울 송파구","lat":37.51,"lng":127.09}`
	save := func(u core.User, method, id, body string) PlayItem {
		t.Helper()
		h := a.HandleCreatePlay
		switch {
		case strings.HasSuffix(id, "/seen"):
			h, id = a.HandleSetPlaySeen, strings.TrimSuffix(id, "/seen")
		case id != "":
			h = a.HandleUpdatePlay
		}
		rec := call(t, h, u, method, "/api/plays", id, strings.NewReader(body))
		if rec.Code >= 300 {
			t.Fatalf("%s %s: %d %s", method, body, rec.Code, rec.Body)
		}
		return decode[PlayItem](t, rec)
	}

	p := save(me, http.MethodPost, "", `{"title":"위키드","category":"show","seenOn":"`+day+`","seenTime":"19:30","place":`+place+`}`)
	list := schedulesOf(t, a, me)
	if len(list) != 1 || list[0].Title != "위키드" || list[0].Day != day || list[0].Location != "샤롯데씨어터" || !list[0].Together || list[0].Places != 1 || clockOf(list[0].Time) != "19:30" {
		t.Fatalf("본 날의 일정이 생기지 않았다: %+v", list)
	}
	if len(p.Schedules) != 1 || !p.Schedules[0].FromSeen {
		t.Fatalf("응답에 새 일정이 없다: %+v", p.Schedules)
	}

	save(partner, http.MethodPut, p.ID, `{"title":"위키드 2","category":"show","seenOn":"`+earlier+`","place":null}`)
	if moved := schedulesOf(t, a, me); len(moved) != 1 || moved[0].ID != list[0].ID || moved[0].Title != "위키드 2" || moved[0].Day != earlier || moved[0].Location != "" || moved[0].Places != 0 {
		t.Fatalf("일정이 작품을 따라 바뀌지 않았다: %+v", moved)
	}

	// 시각을 모르는 예전 화면이 고치면 시각을 그대로 두고, 빈 문자열이면 뺀다.
	if moved := schedulesOf(t, a, me); clockOf(moved[0].Time) != "19:30" {
		t.Fatalf("보내지 않은 시각이 지워졌다: %+v", moved)
	}
	save(me, http.MethodPut, p.ID+"/seen", `{"seen":true,"seenTime":""}`)
	if moved := schedulesOf(t, a, me); moved[0].Time != nil {
		t.Fatalf("시각을 뺐는데 일정에 남았다: %+v", moved)
	}
	save(me, http.MethodPut, p.ID+"/seen", `{"seen":true,"seenTime":"14:00"}`)
	if moved := schedulesOf(t, a, me); moved[0].ID != list[0].ID || clockOf(moved[0].Time) != "14:00" {
		t.Fatalf("일정이 바꾼 시각을 따라가지 않았다: %+v", moved)
	}

	if cleared := save(me, http.MethodPut, p.ID+"/seen", `{"seen":false}`); cleared.SeenTime != nil {
		t.Fatalf("체크를 풀었는데 시각이 남았다: %s", *cleared.SeenTime)
	}
	if left := schedulesOf(t, a, me); len(left) != 0 {
		t.Fatalf("체크를 풀었는데 일정이 남았다: %+v", left)
	}
	save(me, http.MethodPut, p.ID+"/seen", `{"seen":true,"seenOn":"`+day+`"}`)
	if back := schedulesOf(t, a, me); len(back) != 1 || back[0].Day != day {
		t.Fatalf("체크했는데 일정이 생기지 않았다: %+v", back)
	}

	if _, err := a.DB.Exec(context.Background(), `delete from schedules where couple_id = $1`, me.CoupleID); err != nil {
		t.Fatal(err)
	}
	save(me, http.MethodPut, p.ID, `{"title":"위키드 3","category":"show","seenOn":"`+day+`"}`)
	if left := schedulesOf(t, a, me); len(left) != 0 {
		t.Fatalf("지운 일정이 제목만 고쳤는데 되살아났다: %+v", left)
	}

	// 사람이 이은 일정이 본 날에 있으면 그 일정만 둔다.
	wish := save(me, http.MethodPost, "", `{"title":"호프","category":"movie"}`)
	if _, err := a.DB.Exec(context.Background(), `insert into schedules (couple_id, author_id, title, starts_on, ends_on, play_id) values ($1, $2, '호프 보기', $3::date, $3::date, $4)`,
		me.CoupleID, me.ID, day, wish.ID); err != nil {
		t.Fatal(err)
	}
	save(me, http.MethodPut, wish.ID+"/seen", `{"seen":true,"seenOn":"`+day+`"}`)
	if both := schedulesOf(t, a, me); len(both) != 1 || both[0].Title != "호프 보기" {
		t.Fatalf("이은 일정이 있는데 또 만들었다: %+v", both)
	}
	save(me, http.MethodPut, wish.ID, `{"title":"호프","category":"movie","seenOn":"`+earlier+`"}`)
	if both := schedulesOf(t, a, me); len(both) != 2 || !both[0].FromDex || both[0].Day != earlier {
		t.Fatalf("다른 날에 봤으면 그날 일정을 만들어야 한다: %+v", both)
	}
	if rec := call(t, a.HandleDeletePlay, me, http.MethodDelete, "/api/plays/"+wish.ID, wish.ID, nil); rec.Code != http.StatusNoContent {
		t.Fatalf("작품을 지우지 못했다: %d", rec.Code)
	}
	if left := schedulesOf(t, a, me); len(left) != 1 || left[0].Title != "호프 보기" {
		t.Fatalf("작품을 지우면 저절로 만든 일정만 지워야 한다: %+v", left)
	}
}
