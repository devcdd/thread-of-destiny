package core

import (
	"context"
	"fmt"
	"sort"
	"strings"
	"time"

	"github.com/jackc/pgx/v5"
)

type Anniversary struct {
	Day   string `json:"day"`
	Title string `json:"title"`
	// ics UID에 쓴다. 날짜를 바꿔도 같은 기념일이면 같은 값이다.
	Key string `json:"key"`
}

// YearsAfter는 n년 뒤 같은 날이다. 2월 29일에 시작했으면 평년에는 2월 28일로 맞춘다.
func YearsAfter(d Day, n int) Day {
	t := time.Date(d.Year()+n, d.Month(), d.Day(), 0, 0, 0, 0, time.UTC)
	if t.Month() != d.Month() {
		t = time.Date(d.Year()+n, d.Month()+1, 0, 0, 0, 0, 0, time.UTC)
	}
	return t
}

type BirthdayOf struct {
	UserID   string
	Nickname string
	Birthday Day
}

// BirthdaysBetween은 from과 to 사이(둘 다 포함)에 돌아오는 생일이다. 태어난 날 자체는 넣지 않는다.
// 2월 29일생은 평년에 2월 28일로 둔다. Key에 해를 넣어 해마다 다른 ics 일정이 되게 한다.
func BirthdaysBetween(people []BirthdayOf, from, to Day) []Anniversary {
	var list []Anniversary
	for _, p := range people {
		for year := max(from.Year(), p.Birthday.Year()+1); year <= to.Year(); year++ {
			d := YearsAfter(p.Birthday, year-p.Birthday.Year())
			if d.Before(from) || d.After(to) {
				continue
			}
			list = append(list, Anniversary{Day: FormatDay(d), Title: p.Nickname + " 생일", Key: fmt.Sprintf("birthday-%s-%d", p.UserID, year)})
		}
	}
	return list
}

// MergeAnniversaries는 사귄 날 기념일 뒤에 생일을 붙여 날짜순으로 둔다. 같은 날이면 사귄 날 기념일이 앞이다.
func MergeAnniversaries(anniversaries, birthdays []Anniversary) []Anniversary {
	list := append(anniversaries, birthdays...)
	sort.SliceStable(list, func(i, j int) bool { return list[i].Day < list[j].Day })
	if list == nil {
		return []Anniversary{}
	}
	return list
}

// AnniversariesBetween은 from과 to 사이(둘 다 포함)의 기념일이다. 사귄 날(1일), 100일 단위, n주년을 넣는다.
// 사귄 날을 1일째로 센다.
func AnniversariesBetween(startedOn, from, to Day) []Anniversary {
	var list []Anniversary
	if !startedOn.Before(from) && !startedOn.After(to) {
		list = append(list, Anniversary{Day: FormatDay(startedOn), Title: "1일", Key: "days-1"})
	}
	for n := 1; ; n++ {
		d := startedOn.AddDate(0, 0, n*100-1)
		if d.After(to) {
			break
		}
		if !d.Before(from) {
			list = append(list, Anniversary{Day: FormatDay(d), Title: fmt.Sprintf("%d일", n*100), Key: fmt.Sprintf("days-%d", n*100)})
		}
	}
	for n := 1; ; n++ {
		d := YearsAfter(startedOn, n)
		if d.After(to) {
			break
		}
		if !d.Before(from) {
			list = append(list, Anniversary{Day: FormatDay(d), Title: fmt.Sprintf("%d주년", n), Key: fmt.Sprintf("years-%d", n)})
		}
	}
	// 같은 날에 겹치면 주년을 앞에 둔다.
	sort.SliceStable(list, func(i, j int) bool {
		if list[i].Day != list[j].Day {
			return list[i].Day < list[j].Day
		}
		return strings.HasPrefix(list[i].Key, "years-") && !strings.HasPrefix(list[j].Key, "years-")
	})
	return list
}

func (a *App) CoupleBirthdays(ctx context.Context, coupleID string) ([]BirthdayOf, error) {
	rows, err := a.DB.Query(ctx, `select id::text, nickname, birthday from users where couple_id::text = $1 and birthday is not null order by id`, coupleID)
	if err != nil {
		return nil, err
	}
	return pgx.CollectRows(rows, func(row pgx.CollectableRow) (BirthdayOf, error) {
		var b BirthdayOf
		err := row.Scan(&b.UserID, &b.Nickname, &b.Birthday)
		return b, err
	})
}
