package main

import (
	"net/http"
	"strconv"
	"time"

	"github.com/jackc/pgx/v5"
)

// 사진 모아보기 한 번에 내려주는 장 수. 세 칸 격자로 스무 줄이다.
const statsPhotosPage = 60

type personStats struct {
	Entries  int `json:"entries"`
	Comments int `json:"comments"`
	Photos   int `json:"photos"`
	// 일상 기록 본문 글자 수를 모두 더한 값
	Chars int `json:"chars"`
	// 내 글에 상대가 누른 좋아요 수
	LikesReceived int `json:"likesReceived"`
	Questions     int `json:"questions"`
	Schedules     int `json:"schedules"`
	// 지금 상대를 콕 찌른 횟수. 찌르기를 세기 시작한 뒤부터 쌓인다.
	Pokes int `json:"pokes"`
	// 처음 일상 기록을 쓴 날(YYYY-MM-DD). 아직 없으면 null이다.
	FirstDay *string `json:"firstDay"`
}

// GET /api/stats — 두 사람이 지금까지 남긴 기록 수를 사람별로 돌려준다. 상대가 탈퇴해 떠났으면 partner는 0으로 채운다.
func (a *app) handleStats(w http.ResponseWriter, r *http.Request) {
	ctx := r.Context()
	u := currentUser(r)
	rows, err := a.db.Query(ctx, `
		select u.id::text,
			(select count(*) from entries e where e.user_id = u.id)::int,
			(select count(*) from comments c join entries e on e.id = c.entry_id join users eu on eu.id = e.user_id
				where c.user_id = u.id and eu.couple_id = $1)::int,
			(select count(*) from entry_photos p join entries e on e.id = p.entry_id where e.user_id = u.id)::int,
			(select coalesce(sum(char_length(e.body)), 0) from entries e where e.user_id = u.id)::int,
			(select coalesce(sum(l.count), 0) from entry_likes l join entries e on e.id = l.entry_id
				where e.user_id = u.id and l.user_id <> u.id)::int,
			(select count(*) from questions q where q.couple_id = $1 and q.author_id = u.id)::int,
			(select count(*) from schedules s where s.couple_id = $1 and s.author_id = u.id)::int,
			(select coalesce(sum(t.total), 0) from poke_totals t where t.couple_id = $1 and t.user_id = u.id)::int,
			(select min(e.day) from entries e where e.user_id = u.id)
		from users u where u.couple_id = $1`, u.CoupleID)
	if err != nil {
		a.internalError(w, r, err)
		return
	}
	var mine, partner personStats
	for rows.Next() {
		var (
			id       string
			s        personStats
			firstDay *time.Time
		)
		if err := rows.Scan(&id, &s.Entries, &s.Comments, &s.Photos, &s.Chars, &s.LikesReceived, &s.Questions, &s.Schedules, &s.Pokes, &firstDay); err != nil {
			rows.Close()
			a.internalError(w, r, err)
			return
		}
		if firstDay != nil {
			f := formatDay(*firstDay)
			s.FirstDay = &f
		}
		if id == u.ID {
			mine = s
		} else {
			partner = s
		}
	}
	if err := rows.Err(); err != nil {
		a.internalError(w, r, err)
		return
	}
	var bothDays int
	if err := a.db.QueryRow(ctx, `
		select count(*)::int from (
			select e.day from entries e join users u on u.id = e.user_id
			where u.couple_id = $1 group by e.day having count(*) > 1
		) t`, u.CoupleID).Scan(&bothDays); err != nil {
		a.internalError(w, r, err)
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"mine": mine, "partner": partner, "bothDays": bothDays})
}

type galleryPhoto struct {
	photo
	Day string `json:"day"`
	// 사진을 올린 사람. 화면이 내 사진인지 상대 사진인지 가린다.
	AuthorID string `json:"authorId"`
}

// GET /api/stats/photos?offset=N — 두 사람이 올린 사진을 일상 기록 날짜가 최근인 것부터 statsPhotosPage장씩 돌려준다.
// 사진은 하루에 사람마다 두 장까지라 쪽을 넘기는 사이에 바뀌는 일이 드물어서 offset으로 넘긴다.
func (a *app) handleStatsPhotos(w http.ResponseWriter, r *http.Request) {
	offset := 0
	if raw := r.URL.Query().Get("offset"); raw != "" {
		n, err := strconv.Atoi(raw)
		if err != nil || n < 0 {
			writeError(w, http.StatusBadRequest, "offset은 0 이상의 정수여야 합니다")
			return
		}
		offset = n
	}
	u := currentUser(r)
	// 한 장 더 받아서 다음 쪽이 있는지 본다.
	rows, err := a.db.Query(r.Context(), `
		select p.id::text, p.width, p.height, e.day, e.user_id::text
		from entry_photos p join entries e on e.id = p.entry_id join users u on u.id = e.user_id
		where u.couple_id = $1
		order by e.day desc, p.created_at desc, p.id
		limit $2 offset $3`, u.CoupleID, statsPhotosPage+1, offset)
	if err != nil {
		a.internalError(w, r, err)
		return
	}
	list, err := pgx.CollectRows(rows, func(row pgx.CollectableRow) (galleryPhoto, error) {
		var (
			p galleryPhoto
			d time.Time
		)
		err := row.Scan(&p.ID, &p.Width, &p.Height, &d, &p.AuthorID)
		p.URL, p.ThumbURL = photoURLs(p.ID)
		p.Day = formatDay(d)
		return p, err
	})
	if err != nil {
		a.internalError(w, r, err)
		return
	}
	var next *int
	if len(list) > statsPhotosPage {
		list = list[:statsPhotosPage]
		n := offset + statsPhotosPage
		next = &n
	}
	writeJSON(w, http.StatusOK, map[string]any{"photos": list, "nextOffset": next})
}
