package main

import (
	"net/http"
	"strconv"
	"time"

	"github.com/jackc/pgx/v5"
)

// 사진 모아보기 한 번에 내려주는 장 수. 세 칸 격자로 스무 줄이다.
const statsPhotosPage = 60

// 음성 댓글 모아보기 한 번에 내려주는 개수. 한 줄에 하나라 화면 몇 장 분량이다.
const statsVoicesPage = 30

type personStats struct {
	Entries  int `json:"entries"`
	Comments int `json:"comments"`
	// Comments 가운데 음성 댓글 수
	Voices int `json:"voices"`
	Photos int `json:"photos"`
	// 끄적끄적 본문 글자 수를 모두 더한 값
	Chars int `json:"chars"`
	// 내 글에 상대가 누른 좋아요 수
	LikesReceived int `json:"likesReceived"`
	Questions     int `json:"questions"`
	Schedules     int `json:"schedules"`
	// 지금 상대를 콕 찌른 횟수. 찌르기를 세기 시작한 뒤부터 쌓인다.
	Pokes int `json:"pokes"`
	// 처음 끄적끄적을 쓴 날(YYYY-MM-DD). 아직 없으면 null이다.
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
			(select count(*) from comments c join entries e on e.id = c.entry_id join users eu on eu.id = e.user_id
				where c.user_id = u.id and eu.couple_id = $1 and c.voice_id is not null)::int,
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
		if err := rows.Scan(&id, &s.Entries, &s.Comments, &s.Voices, &s.Photos, &s.Chars, &s.LikesReceived, &s.Questions, &s.Schedules, &s.Pokes, &firstDay); err != nil {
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

// GET /api/stats/photos?offset=N&who=mine|partner — 두 사람이 올린 사진을 끄적끄적 날짜가 최근인 것부터 statsPhotosPage장씩 돌려준다.
// 사진은 하루에 사람마다 두 장까지라 쪽을 넘기는 사이에 바뀌는 일이 드물어서 offset으로 넘긴다.
func (a *app) handleStatsPhotos(w http.ResponseWriter, r *http.Request) {
	offset, ok := readOffset(w, r)
	if !ok {
		return
	}
	who, ok := readWho(w, r)
	if !ok {
		return
	}
	u := currentUser(r)
	// 한 장 더 받아서 다음 쪽이 있는지 본다.
	rows, err := a.db.Query(r.Context(), `
		select p.id::text, p.width, p.height, e.day, e.user_id::text
		from entry_photos p join entries e on e.id = p.entry_id join users u on u.id = e.user_id
		where u.couple_id = $1 and ($4 = '' or ($4 = 'mine') = (e.user_id::text = $5))
		order by e.day desc, p.created_at desc, p.id
		limit $2 offset $3`, u.CoupleID, statsPhotosPage+1, offset, who, u.ID)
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

// readWho는 ?who=를 읽는다. 내 것만이면 mine, 상대 것만이면 partner이고 없으면 둘 다다. 잘못됐으면 답을 쓰고 false를 돌려준다.
func readWho(w http.ResponseWriter, r *http.Request) (string, bool) {
	switch who := r.URL.Query().Get("who"); who {
	case "", "mine", "partner":
		return who, true
	}
	writeError(w, http.StatusBadRequest, "who는 mine이나 partner여야 합니다")
	return "", false
}

// readOffset은 ?offset=을 읽는다. 없으면 0이고, 잘못됐으면 답을 쓰고 false를 돌려준다.
func readOffset(w http.ResponseWriter, r *http.Request) (int, bool) {
	raw := r.URL.Query().Get("offset")
	if raw == "" {
		return 0, true
	}
	n, err := strconv.Atoi(raw)
	if err != nil || n < 0 {
		writeError(w, http.StatusBadRequest, "offset은 0 이상의 정수여야 합니다")
		return 0, false
	}
	return n, true
}

type galleryVoice struct {
	ID string `json:"id"`
	// 녹음한 사람
	AuthorID string `json:"authorId"`
	// 댓글이 달린 끄적끄적의 주인과 날짜. 화면이 그 글로 데려갈 때 쓴다.
	EntryAuthorID string    `json:"entryAuthorId"`
	Day           string    `json:"day"`
	CreatedAt     time.Time `json:"createdAt"`
	Voice         voice     `json:"voice"`
}

// GET /api/stats/voices?offset=N&who=mine|partner — 누가 녹음했는지로 거른다. 두 사람의 끄적끄적에 남긴 음성 댓글을 끄적끄적 날짜가 최근인 것부터 statsVoicesPage개씩 돌려준다.
// 화면이 사진 모아보기처럼 끄적끄적 날짜의 달로 묶어서, 같은 날 안에서만 남긴 순서로 늘어놓는다.
func (a *app) handleStatsVoices(w http.ResponseWriter, r *http.Request) {
	offset, ok := readOffset(w, r)
	if !ok {
		return
	}
	who, ok := readWho(w, r)
	if !ok {
		return
	}
	u := currentUser(r)
	// 하나 더 받아서 다음 쪽이 있는지 본다.
	rows, err := a.db.Query(r.Context(), `
		select c.id::text, c.user_id::text, e.user_id::text, e.day, c.created_at, c.voice_id::text, c.voice_ms, c.voice_ext, c.voice_wave
		from comments c join entries e on e.id = c.entry_id join users eu on eu.id = e.user_id
		where eu.couple_id = $1 and c.voice_id is not null and c.voice_ms is not null and c.voice_ext is not null
			and ($4 = '' or ($4 = 'mine') = (c.user_id::text = $5))
		order by e.day desc, c.created_at desc, c.id
		limit $2 offset $3`, u.CoupleID, statsVoicesPage+1, offset, who, u.ID)
	if err != nil {
		a.internalError(w, r, err)
		return
	}
	list, err := pgx.CollectRows(rows, func(row pgx.CollectableRow) (galleryVoice, error) {
		var (
			v        galleryVoice
			d        time.Time
			voiceID  string
			voiceExt string
		)
		err := row.Scan(&v.ID, &v.AuthorID, &v.EntryAuthorID, &d, &v.CreatedAt, &voiceID, &v.Voice.DurationMs, &voiceExt, &v.Voice.Wave)
		v.Day = formatDay(d)
		v.Voice.URL = voiceURL(voiceID, voiceExt)
		return v, err
	})
	if err != nil {
		a.internalError(w, r, err)
		return
	}
	var next *int
	if len(list) > statsVoicesPage {
		list = list[:statsVoicesPage]
		n := offset + statsVoicesPage
		next = &n
	}
	writeJSON(w, http.StatusOK, map[string]any{"voices": list, "nextOffset": next})
}
