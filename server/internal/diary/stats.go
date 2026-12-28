package diary

import (
	"net/http"
	"time"

	"github.com/jackc/pgx/v5"

	"thread-of-destiny/server/internal/core"
	"thread-of-destiny/server/internal/httpx"
	"thread-of-destiny/server/internal/media"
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
	// 내 댓글에 상대가 누른 하트 수
	CommentLikesReceived int `json:"commentLikesReceived"`
	// 오늘의 질문에 남긴 내 답에 상대가 누른 하트 수
	AnswerLikesReceived int `json:"answerLikesReceived"`
	// 오늘의 질문에 남긴 답 수
	Answers int `json:"answers"`
	// 끄적끄적을 하루도 거르지 않고 가장 길게 이어 쓴 날 수
	LongestStreak int `json:"longestStreak"`
	Questions     int `json:"questions"`
	Schedules     int `json:"schedules"`
	// 지금 상대를 콕 찌른 횟수. 찌르기를 세기 시작한 뒤부터 쌓인다.
	Pokes int `json:"pokes"`
	// 처음 끄적끄적을 쓴 날(YYYY-MM-DD). 아직 없으면 null이다.
	FirstDay *string `json:"firstDay"`
}

// GET /api/stats — 두 사람이 지금까지 남긴 기록 수를 사람별로 돌려준다. 상대가 탈퇴해 떠났으면 partner는 0으로 채운다.
func (a *Service) HandleStats(w http.ResponseWriter, r *http.Request) error {
	ctx := r.Context()
	u := core.CurrentUser(r)
	rows, err := a.DB.Query(ctx, `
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
			(select count(*) from comment_likes l join comments c on c.id = l.comment_id join entries e on e.id = c.entry_id join users eu on eu.id = e.user_id
				where c.user_id = u.id and eu.couple_id = $1)::int,
			(select count(*) from answer_likes l join daily_answers x on x.id = l.answer_id where x.user_id = u.id)::int,
			(select count(*) from daily_answers x where x.user_id = u.id)::int,
			(select coalesce(max(run), 0) from (
				select count(*) as run from (
					select e.day - (row_number() over (order by e.day))::int as island from entries e where e.user_id = u.id
				) d group by island
			) r)::int,
			(select count(*) from questions q where q.couple_id = $1 and q.author_id = u.id)::int,
			(select count(*) from schedules s where s.couple_id = $1 and coalesce(s.registered_by, s.author_id) = u.id and not s.from_dex)::int,
			(select coalesce(sum(t.total), 0) from poke_totals t where t.couple_id = $1 and t.user_id = u.id)::int,
			(select min(e.day) from entries e where e.user_id = u.id)
		from users u where u.couple_id = $1`, u.CoupleID)
	if err != nil {
		return err
	}
	var mine, partner personStats
	for rows.Next() {
		var (
			id       string
			s        personStats
			firstDay *time.Time
		)
		if err := rows.Scan(&id, &s.Entries, &s.Comments, &s.Voices, &s.Photos, &s.Chars, &s.LikesReceived, &s.CommentLikesReceived, &s.AnswerLikesReceived, &s.Answers, &s.LongestStreak, &s.Questions, &s.Schedules, &s.Pokes, &firstDay); err != nil {
			rows.Close()
			return err
		}
		if firstDay != nil {
			f := core.FormatDay(*firstDay)
			s.FirstDay = &f
		}
		if id == u.ID {
			mine = s
		} else {
			partner = s
		}
	}
	if err := rows.Err(); err != nil {
		return err
	}
	// bothStreak은 둘 다 쓴 날이 가장 길게 이어진 날 수, bothAnswerDays는 둘 다 답한 오늘의 질문 수, answerDays는 한 사람이라도 답한 오늘의 질문 수다.
	var bothDays, bothStreak, bothAnswerDays, answerDays int
	if err := a.DB.QueryRow(ctx, `
		with both_days as (
			select e.day from entries e join users u on u.id = e.user_id
			where u.couple_id = $1 group by e.day having count(*) > 1
		)
		select (select count(*) from both_days)::int,
			(select coalesce(max(run), 0) from (
				select count(*) as run from (select day - (row_number() over (order by day))::int as island from both_days) d group by island
			) r)::int,
			(select count(*) from (
				select x.day from daily_answers x join users u on u.id = x.user_id
				where u.couple_id = $1 group by x.day having count(distinct x.user_id) > 1
			) t)::int,
			(select count(distinct x.day) from daily_answers x join users u on u.id = x.user_id where u.couple_id = $1)::int`, u.CoupleID).Scan(&bothDays, &bothStreak, &bothAnswerDays, &answerDays); err != nil {
		return err
	}
	return httpx.WriteJSON(w, http.StatusOK, map[string]any{
		"mine": mine, "partner": partner, "bothDays": bothDays, "bothStreak": bothStreak, "bothAnswerDays": bothAnswerDays, "answerDays": answerDays,
	})
}

type galleryPhoto struct {
	media.Photo
	Day string `json:"day"`
	// 사진을 올린 사람. 화면이 내 사진인지 상대 사진인지 가린다.
	AuthorID string `json:"authorId"`
}

// GET /api/stats/photos?offset=N&who=mine|partner — 두 사람이 올린 사진을 끄적끄적 날짜가 최근인 것부터 statsPhotosPage장씩 돌려준다.
// 한 글에 붙은 사진끼리는 글에서 보여 주는 차례를 지킨다.
// 사진은 하루에 사람마다 몇 장까지라 쪽을 넘기는 사이에 바뀌는 일이 드물어서 offset으로 넘긴다.
func (a *Service) HandleStatsPhotos(w http.ResponseWriter, r *http.Request) error {
	offset, err := httpx.ReadOffset(r)
	if err != nil {
		return err
	}
	who, err := readWho(r)
	if err != nil {
		return err
	}
	u := core.CurrentUser(r)
	// 한 장 더 받아서 다음 쪽이 있는지 본다.
	rows, err := a.DB.Query(r.Context(), `
		select p.id::text, p.width, p.height, e.day, e.user_id::text
		from entry_photos p join entries e on e.id = p.entry_id join users u on u.id = e.user_id
		where u.couple_id = $1 and ($4 = '' or ($4 = 'mine') = (e.user_id::text = $5))
		order by e.day desc, e.created_at desc, e.id, p.position, p.created_at, p.id
		limit $2 offset $3`, u.CoupleID, statsPhotosPage+1, offset, who, u.ID)
	if err != nil {
		return err
	}
	list, err := pgx.CollectRows(rows, func(row pgx.CollectableRow) (galleryPhoto, error) {
		var (
			p galleryPhoto
			d time.Time
		)
		err := row.Scan(&p.ID, &p.Width, &p.Height, &d, &p.AuthorID)
		p.URL, p.ThumbURL = media.PhotoURLs(p.ID)
		p.Day = core.FormatDay(d)
		return p, err
	})
	if err != nil {
		return err
	}
	var next *int
	if len(list) > statsPhotosPage {
		list = list[:statsPhotosPage]
		n := offset + statsPhotosPage
		next = &n
	}
	return httpx.WriteJSON(w, http.StatusOK, map[string]any{"photos": list, "nextOffset": next})
}

// readWho는 ?who=를 읽는다. 내 것만이면 mine, 상대 것만이면 partner이고 없으면 둘 다다. 잘못됐으면 400이다.
func readWho(r *http.Request) (string, error) {
	switch who := r.URL.Query().Get("who"); who {
	case "", "mine", "partner":
		return who, nil
	}
	return "", httpx.Error(http.StatusBadRequest, "who는 mine이나 partner여야 해요")
}

type galleryVoice struct {
	ID string `json:"id"`
	// 녹음한 사람
	AuthorID string `json:"authorId"`
	// 댓글이 달린 끄적끄적의 주인과 날짜. 화면이 그 글로 데려갈 때 쓴다.
	EntryAuthorID string      `json:"entryAuthorId"`
	Day           string      `json:"day"`
	CreatedAt     time.Time   `json:"createdAt"`
	Voice         media.Voice `json:"voice"`
}

// GET /api/stats/voices?offset=N&who=mine|partner — 누가 녹음했는지로 거른다. 두 사람의 끄적끄적에 남긴 음성 댓글을 끄적끄적 날짜가 최근인 것부터 statsVoicesPage개씩 돌려준다.
// 화면이 사진 모아보기처럼 끄적끄적 날짜의 달로 묶어서, 같은 날 안에서만 남긴 순서로 늘어놓는다.
func (a *Service) HandleStatsVoices(w http.ResponseWriter, r *http.Request) error {
	offset, err := httpx.ReadOffset(r)
	if err != nil {
		return err
	}
	who, err := readWho(r)
	if err != nil {
		return err
	}
	u := core.CurrentUser(r)
	// 하나 더 받아서 다음 쪽이 있는지 본다.
	rows, err := a.DB.Query(r.Context(), `
		select c.id::text, c.user_id::text, e.user_id::text, e.day, c.created_at, c.voice_id::text, c.voice_ms, c.voice_ext, c.voice_wave
		from comments c join entries e on e.id = c.entry_id join users eu on eu.id = e.user_id
		where eu.couple_id = $1 and c.voice_id is not null and c.voice_ms is not null and c.voice_ext is not null
			and ($4 = '' or ($4 = 'mine') = (c.user_id::text = $5))
		order by e.day desc, c.created_at desc, c.id
		limit $2 offset $3`, u.CoupleID, statsVoicesPage+1, offset, who, u.ID)
	if err != nil {
		return err
	}
	list, err := pgx.CollectRows(rows, func(row pgx.CollectableRow) (galleryVoice, error) {
		var (
			v        galleryVoice
			d        time.Time
			voiceID  string
			voiceExt string
		)
		err := row.Scan(&v.ID, &v.AuthorID, &v.EntryAuthorID, &d, &v.CreatedAt, &voiceID, &v.Voice.DurationMs, &voiceExt, &v.Voice.Wave)
		v.Day = core.FormatDay(d)
		v.Voice.URL = media.VoiceURL(voiceID, voiceExt)
		return v, err
	})
	if err != nil {
		return err
	}
	var next *int
	if len(list) > statsVoicesPage {
		list = list[:statsVoicesPage]
		n := offset + statsVoicesPage
		next = &n
	}
	return httpx.WriteJSON(w, http.StatusOK, map[string]any{"voices": list, "nextOffset": next})
}
