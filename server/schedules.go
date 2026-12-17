package main

import (
	"context"
	"crypto/rand"
	"encoding/base64"
	"errors"
	"fmt"
	"net/http"
	"net/url"
	"sort"
	"strings"
	"time"

	"github.com/jackc/pgx/v5"
)

// 우리 캘린더. 두 사람이 같은 일정을 보고 누구나 고치고 지운다. 기념일은 저장하지 않고 사귄 날에서 계산한다.

type schedule struct {
	ID        string  `json:"id"`
	AuthorID  string  `json:"authorId"`
	Title     string  `json:"title"`
	StartsOn  string  `json:"startsOn"`
	EndsOn    string  `json:"endsOn"`
	StartTime *string `json:"startTime"`
	EndTime   *string `json:"endTime"`
	Location  string  `json:"location"`
	// 장소 칸에서 장소 검색으로 고른 곳. 글로만 적었으면 null이다.
	Place *pickedPlace `json:"place"`
	// 지도에서 뽑은 일정이면 true다. 장소는 그대로 있다.
	MapHidden bool   `json:"mapHidden"`
	Memo      string `json:"memo"`
	Together  bool   `json:"together"`
	// 시작보다 몇 분 먼저 알릴지. null이면 알리지 않는다.
	RemindMinutes *int `json:"remindMinutes"`
	// 반복하지 않으면 null이다. 반복하는 일정을 목록으로 줄 때는 회차마다 한 건씩, startsOn과 endsOn을 그 회차의 날짜로 바꿔 준다.
	Repeat    *scheduleRepeat `json:"repeat"`
	CreatedAt time.Time       `json:"createdAt"`
	UpdatedAt time.Time       `json:"updatedAt"`
}

const scheduleCols = `id::text, author_id::text, title, starts_on, ends_on,
	to_char(start_time, 'HH24:MI'), to_char(end_time, 'HH24:MI'), location, memo, together, remind_minutes, created_at, updated_at,
	repeat_unit, repeat_weekdays, repeat_until, place_label, place_address, place_lat, place_lng, map_hidden`

// scheduleRow는 scheduleCols 한 줄을 받는 자리다. 앞에 다른 열을 붙여 읽는 쿼리도 dest를 이어 붙여 쓴다.
type scheduleRow struct {
	s          schedule
	start, end time.Time
	unit       *string
	weekdays   []int16
	until      *time.Time
	placeLabel *string
	address    *string
	lat, lng   *float64
}

func (r *scheduleRow) dest() []any {
	return []any{&r.s.ID, &r.s.AuthorID, &r.s.Title, &r.start, &r.end, &r.s.StartTime, &r.s.EndTime, &r.s.Location, &r.s.Memo,
		&r.s.Together, &r.s.RemindMinutes, &r.s.CreatedAt, &r.s.UpdatedAt, &r.unit, &r.weekdays, &r.until,
		&r.placeLabel, &r.address, &r.lat, &r.lng, &r.s.MapHidden}
}

func (r *scheduleRow) schedule() schedule {
	s := r.s
	s.StartsOn, s.EndsOn = formatDay(r.start), formatDay(r.end)
	if r.placeLabel != nil && r.lat != nil && r.lng != nil {
		s.Place = &pickedPlace{Label: *r.placeLabel, Lat: *r.lat, Lng: *r.lng}
		if r.address != nil {
			s.Place.Address = *r.address
		}
	}
	if r.unit != nil {
		s.Repeat = &scheduleRepeat{Unit: *r.unit, Weekdays: make([]int, len(r.weekdays)), StartsOn: s.StartsOn, EndsOn: s.EndsOn}
		for i, w := range r.weekdays {
			s.Repeat.Weekdays[i] = int(w)
		}
		if r.until != nil {
			until := formatDay(*r.until)
			s.Repeat.Until = &until
		}
	}
	return s
}

func scanSchedule(row pgx.Row) (schedule, error) {
	var r scheduleRow
	err := row.Scan(r.dest()...)
	return r.schedule(), err
}

// fields는 저장된 일정 그대로다. 반복하는 일정이면 회차로 바꾼 startsOn이 아니라 첫 회차의 날짜를 쓴다.
func (s schedule) fields() scheduleFields {
	f := scheduleFields{Title: s.Title, StartTime: s.StartTime, EndTime: s.EndTime, Location: s.Location, Memo: s.Memo, Together: s.Together, RemindMinutes: s.RemindMinutes}
	startsOn, endsOn := s.StartsOn, s.EndsOn
	if s.Repeat != nil {
		startsOn, endsOn = s.Repeat.StartsOn, s.Repeat.EndsOn
		f.Repeat = &repeatRule{Unit: s.Repeat.Unit}
		for _, w := range s.Repeat.Weekdays {
			f.Repeat.Weekdays = append(f.Repeat.Weekdays, time.Weekday(w))
		}
		if s.Repeat.Until != nil {
			until, _ := parseDay(*s.Repeat.Until)
			f.Repeat.Until = &until
		}
	}
	f.StartsOn, _ = parseDay(startsOn)
	f.EndsOn, _ = parseDay(endsOn)
	return f
}

// repeatArgs는 반복 규칙을 repeat_unit, repeat_weekdays, repeat_until 열에 넣을 값으로 바꾼다.
func (f scheduleFields) repeatArgs() (unit *string, weekdays []int16, until *day) {
	weekdays = []int16{}
	if f.Repeat == nil {
		return nil, weekdays, nil
	}
	for _, w := range f.Repeat.Weekdays {
		weekdays = append(weekdays, int16(w))
	}
	return &f.Repeat.Unit, weekdays, f.Repeat.Until
}

// occurrencesBetween은 from과 to 사이에 걸친 회차마다 한 건씩 준다. 반복하지 않는 일정은 그대로 한 건이다.
func (s schedule) occurrencesBetween(from, to day) []schedule {
	f := s.fields()
	var list []schedule
	for _, start := range f.startsBetween(from, to) {
		each := s
		each.StartsOn, each.EndsOn = formatDay(start), formatDay(start.Add(f.EndsOn.Sub(f.StartsOn)))
		list = append(list, each)
	}
	return list
}

func (s schedule) icsEvent() icsEvent {
	return icsEventOf(s.fields(), "schedule-"+s.ID+"@thread-of-destiny", s.UpdatedAt)
}

// remindedAtExpr는 저장할 때 알림을 다시 보낼 수 있게 비운다. 다만 알릴 때가 이미 지났으면 고치자마자 알림이 가지 않게 보낸 것으로 친다.
// $12에 remind_at을 받는다.
const remindedAtExpr = `case when $12::timestamptz <= now() then now() end`

// 한 번에 보는 범위. 달력 한 장과 다가오는 한 해 목록이 들어간다.
const scheduleRangeMaxDays = 400

// GET /api/schedules?from=YYYY-MM-DD&to=YYYY-MM-DD — 그 사이에 걸친 일정과 기념일, 주고받은 선물을 준다. 둘 다 포함한다.
func (a *app) handleListSchedules(w http.ResponseWriter, r *http.Request) {
	from, err := parseDay(r.URL.Query().Get("from"))
	if err != nil {
		writeError(w, http.StatusBadRequest, err.Error())
		return
	}
	to, err := parseDay(r.URL.Query().Get("to"))
	if err != nil {
		writeError(w, http.StatusBadRequest, err.Error())
		return
	}
	if to.Before(from) || to.Sub(from) > scheduleRangeMaxDays*24*time.Hour {
		writeError(w, http.StatusBadRequest, fmt.Sprintf("기간은 %d일까지 볼 수 있습니다", scheduleRangeMaxDays))
		return
	}
	ctx := r.Context()
	u := currentUser(r)
	list, err := a.schedulesBetween(ctx, *u.CoupleID, from, to)
	if err != nil {
		a.internalError(w, r, err)
		return
	}
	anniversaries, err := a.coupleAnniversaries(ctx, *u.CoupleID, from, to)
	if err != nil {
		a.internalError(w, r, err)
		return
	}
	gifts, err := a.giftsBetween(ctx, u, from, to)
	if err != nil {
		a.internalError(w, r, err)
		return
	}
	holidays, err := a.holidaysBetween(ctx, from, to)
	if err != nil {
		a.internalError(w, r, err)
		return
	}
	specialDays, err := a.specialDaysBetween(ctx, from, to)
	if err != nil {
		a.internalError(w, r, err)
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"schedules": list, "anniversaries": anniversaries, "gifts": gifts, "holidays": holidays, "specialDays": specialDays})
}

// schedulesBetween은 from과 to 사이에 걸친 일정을 회차마다 한 건씩 날짜순으로 준다.
func (a *app) schedulesBetween(ctx context.Context, coupleID string, from, to day) ([]schedule, error) {
	rows, err := a.db.Query(ctx, `select `+scheduleCols+` from schedules
		where couple_id = $1 and starts_on <= $3 and case when repeat_unit is null then ends_on >= $2
			else repeat_until is null or repeat_until + (ends_on - starts_on) >= $2 end
		order by starts_on, start_time nulls first, created_at`, coupleID, from, to)
	if err != nil {
		return nil, err
	}
	stored, err := pgx.CollectRows(rows, func(row pgx.CollectableRow) (schedule, error) { return scanSchedule(row) })
	if err != nil {
		return nil, err
	}
	list := []schedule{}
	for _, s := range stored {
		list = append(list, s.occurrencesBetween(from, to)...)
	}
	// 회차로 펼치면 날짜가 섞여서 다시 날짜순으로 둔다. 같은 날 같은 시각이면 쿼리가 정한 등록순이 남는다.
	sort.SliceStable(list, func(i, j int) bool {
		x, y := list[i], list[j]
		if x.StartsOn != y.StartsOn {
			return x.StartsOn < y.StartsOn
		}
		if (x.StartTime == nil) != (y.StartTime == nil) {
			return x.StartTime == nil
		}
		return x.StartTime != nil && *x.StartTime < *y.StartTime
	})
	return list, nil
}

// coupleAnniversaries는 from과 to 사이의 사귄 날 기념일과 두 사람 생일이다.
func (a *app) coupleAnniversaries(ctx context.Context, coupleID string, from, to day) ([]anniversary, error) {
	startedOn, err := a.startedOn(ctx, coupleID)
	if err != nil {
		return nil, err
	}
	birthdays, err := a.coupleBirthdays(ctx, coupleID)
	if err != nil {
		return nil, err
	}
	return mergeAnniversaries(anniversariesBetween(startedOn, from, to), birthdaysBetween(birthdays, from, to)), nil
}

func readScheduleInput(w http.ResponseWriter, r *http.Request) (scheduleInput, scheduleFields, bool) {
	var in scheduleInput
	if err := readJSON(r, &in, 16<<10); err != nil {
		writeError(w, http.StatusBadRequest, "요청을 읽지 못했습니다")
		return in, scheduleFields{}, false
	}
	f, err := cleanSchedule(in)
	if err != nil {
		writeError(w, http.StatusBadRequest, err.Error())
		return in, scheduleFields{}, false
	}
	return in, f, true
}

// POST /api/schedules — 새 일정을 넣고 상대에게 알린다.
func (a *app) handleCreateSchedule(w http.ResponseWriter, r *http.Request) {
	_, f, ok := readScheduleInput(w, r)
	if !ok {
		return
	}
	u := currentUser(r)
	unit, weekdays, until := f.repeatArgs()
	s, err := scanSchedule(a.db.QueryRow(r.Context(), `
		insert into schedules (couple_id, author_id, title, starts_on, ends_on, start_time, end_time, location, memo, together,
			remind_minutes, remind_at, reminded_at, repeat_unit, repeat_weekdays, repeat_until, place_label, place_address, place_lat, place_lng)
		values ($1, $2, $3, $4, $5, $6::time, $7::time, $8, $9, $10, $11, $12, `+remindedAtExpr+`, $13, $14, $15, $16, $17, $18, $19) returning `+scheduleCols,
		append([]any{u.CoupleID, u.ID, f.Title, f.StartsOn, f.EndsOn, f.StartTime, f.EndTime, f.Location, f.Memo, f.Together, f.RemindMinutes,
			f.nextRemindAt(a.now()), unit, weekdays, until}, f.placeArgs()...)...))
	if err != nil {
		a.internalError(w, r, err)
		return
	}
	noteTitle := u.Nickname + "님의 새 일정"
	if f.Together {
		noteTitle = u.Nickname + "님이 등록한 함께하는 일정"
	}
	a.notifyPartner(u, pushNote{Kind: pushSchedule, Title: noteTitle, Body: clip(scheduleNoteBody(f)), Path: "/calendar?day=" + s.StartsOn, Thread: "calendar"})
	writeJSON(w, http.StatusCreated, s)
}

// scheduleNoteBody는 "12월 24일 오후 7:00 크리스마스 저녁"처럼 언제 무엇인지 한 줄로 쓴다. 반복하는 일정은 "매주 월, 수요일 오후 7:00 운동"처럼 쓴다.
func scheduleNoteBody(f scheduleFields) string {
	when := fmt.Sprintf("%d월 %d일", int(f.StartsOn.Month()), f.StartsOn.Day())
	switch {
	case f.Repeat != nil:
		when = repeatLabel(f)
	case !f.EndsOn.Equal(f.StartsOn):
		when += fmt.Sprintf("~%d월 %d일", int(f.EndsOn.Month()), f.EndsOn.Day())
	}
	if f.StartTime != nil {
		when += " " + clockLabel(*f.StartTime)
	}
	return when + " " + f.Title
}

// PUT /api/schedules/{id} — 둘 중 누구나 고친다.
func (a *app) handleUpdateSchedule(w http.ResponseWriter, r *http.Request) {
	in, f, ok := readScheduleInput(w, r)
	if !ok {
		return
	}
	ctx := r.Context()
	coupleID := currentUser(r).CoupleID
	unit, weekdays, until := f.repeatArgs()
	s, err := scanSchedule(a.db.QueryRow(ctx, `
		update schedules set title = $3, starts_on = $4, ends_on = $5, start_time = $6::time, end_time = $7::time,
			location = $8, memo = $9, together = $10, remind_minutes = $11, remind_at = $12, reminded_at = `+remindedAtExpr+`,
			repeat_unit = $14, repeat_weekdays = $15, repeat_until = $16,
			place_label = case when $17 then $18 else place_label end, place_address = case when $17 then $19 else place_address end,
			place_lat = case when $17 then $20 else place_lat end, place_lng = case when $17 then $21 else place_lng end,
			map_hidden = case when $17 then false else map_hidden end, updated_at = now()
		where id::text = $1 and couple_id = $2 and ($13::timestamptz is null or updated_at = $13) returning `+scheduleCols,
		append([]any{r.PathValue("id"), coupleID, f.Title, f.StartsOn, f.EndsOn, f.StartTime, f.EndTime, f.Location, f.Memo, f.Together,
			f.RemindMinutes, f.nextRemindAt(a.now()), in.BaseUpdatedAt, unit, weekdays, until, f.PlaceSent}, f.placeArgs()...)...))
	if errors.Is(err, pgx.ErrNoRows) {
		var exists bool
		if err := a.db.QueryRow(ctx, `select exists (select 1 from schedules where id::text = $1 and couple_id = $2)`, r.PathValue("id"), coupleID).
			Scan(&exists); err != nil {
			a.internalError(w, r, err)
			return
		}
		if exists {
			writeError(w, http.StatusConflict, "그 사이 이 일정이 고쳐졌어요. 바뀐 내용을 보고 다시 고쳐 주세요")
			return
		}
		writeError(w, http.StatusNotFound, "일정이 지워졌어요")
		return
	}
	if err != nil {
		a.internalError(w, r, err)
		return
	}
	writeJSON(w, http.StatusOK, s)
}

// GET /api/schedules/places — 장소 검색으로 장소를 고른 일정을 모두 준다. 지도가 그 자리에 일정을 띄운다.
// 반복하는 일정도 한 건이고 날짜는 첫 회차다.
func (a *app) handleListSchedulePlaces(w http.ResponseWriter, r *http.Request) {
	rows, err := a.db.Query(r.Context(), `select `+scheduleCols+` from schedules
		where couple_id = $1 and place_lat is not null order by starts_on desc, start_time nulls first, created_at`, currentUser(r).CoupleID)
	if err != nil {
		a.internalError(w, r, err)
		return
	}
	list, err := pgx.CollectRows(rows, func(row pgx.CollectableRow) (schedule, error) { return scanSchedule(row) })
	if err != nil {
		a.internalError(w, r, err)
		return
	}
	if list == nil {
		list = []schedule{}
	}
	writeJSON(w, http.StatusOK, map[string]any{"schedules": list})
}

// DELETE /api/schedules/{id} — 둘 중 누구나 지운다.
func (a *app) handleDeleteSchedule(w http.ResponseWriter, r *http.Request) {
	tag, err := a.db.Exec(r.Context(), `delete from schedules where id::text = $1 and couple_id = $2`, r.PathValue("id"), currentUser(r).CoupleID)
	if err != nil {
		a.internalError(w, r, err)
		return
	}
	if tag.RowsAffected() == 0 {
		writeError(w, http.StatusNotFound, "일정을 찾지 못했습니다")
		return
	}
	w.WriteHeader(http.StatusNoContent)
}

// 내려받기 주소는 <a>나 앱의 사파리 창이 토큰 헤더 없이 여는 주소라서, 잠깐만 쓰는 서명 토큰을 붙인다.
const icsLinkTTL = 5 * time.Minute

// POST /api/schedules/download-link — 일정 하나(scheduleId) 또는 전체를 내려받을 주소를 만든다.
func (a *app) handleScheduleDownloadLink(w http.ResponseWriter, r *http.Request) {
	var body struct {
		ScheduleID string `json:"scheduleId"`
	}
	if err := readJSON(r, &body, 1<<10); err != nil {
		writeError(w, http.StatusBadRequest, "요청을 읽지 못했습니다")
		return
	}
	u := currentUser(r)
	if body.ScheduleID != "" {
		var exists bool
		if err := a.db.QueryRow(r.Context(), `select exists (select 1 from schedules where id::text = $1 and couple_id = $2)`,
			body.ScheduleID, u.CoupleID).Scan(&exists); err != nil {
			a.internalError(w, r, err)
			return
		}
		if !exists {
			writeError(w, http.StatusNotFound, "일정을 찾지 못했습니다")
			return
		}
	}
	token, err := a.signServerToken("ics", *u.CoupleID, icsLinkTTL, serverClaims{ScheduleID: body.ScheduleID})
	if err != nil {
		a.internalError(w, r, err)
		return
	}
	writeJSON(w, http.StatusOK, map[string]string{"url": "/api/ics/" + token})
}

// GET /api/ics/{token} — download-link가 만든 주소. 일정 하나면 그 일정만, 아니면 일정 전체와 기념일을 준다.
func (a *app) handleDownloadICS(w http.ResponseWriter, r *http.Request) {
	claims, err := a.parseServerToken(r.PathValue("token"), "ics")
	if err != nil {
		writeError(w, http.StatusUnauthorized, "내려받기 주소가 만료되었습니다. 다시 눌러 주세요")
		return
	}
	ctx := r.Context()
	if claims.ScheduleID == "" {
		a.writeCoupleICS(w, r, claims.Subject, "attachment")
		return
	}
	s, err := scanSchedule(a.db.QueryRow(ctx, `select `+scheduleCols+` from schedules where id::text = $1 and couple_id::text = $2`, claims.ScheduleID, claims.Subject))
	if errors.Is(err, pgx.ErrNoRows) {
		writeError(w, http.StatusNotFound, "일정을 찾지 못했습니다")
		return
	}
	if err != nil {
		a.internalError(w, r, err)
		return
	}
	writeICS(w, buildICS(s.Title, []icsEvent{s.icsEvent()}, a.now()), s.Title, "attachment")
}

// writeCoupleICS는 커플의 일정 전체와 사귄 날부터 30년 치 기념일을 쓴다.
func (a *app) writeCoupleICS(w http.ResponseWriter, r *http.Request, coupleID, disposition string) {
	ctx := r.Context()
	events, err := a.coupleICSEvents(ctx, coupleID)
	if err != nil {
		a.internalError(w, r, err)
		return
	}
	writeICS(w, buildICS("운명의 실", events, a.now()), "운명의 실", disposition)
}

func (a *app) coupleICSEvents(ctx context.Context, coupleID string) ([]icsEvent, error) {
	rows, err := a.db.Query(ctx, `select `+scheduleCols+` from schedules where couple_id::text = $1 order by starts_on, start_time nulls first`, coupleID)
	if err != nil {
		return nil, err
	}
	list, err := pgx.CollectRows(rows, func(row pgx.CollectableRow) (schedule, error) { return scanSchedule(row) })
	if err != nil {
		return nil, err
	}
	startedOn, err := a.startedOn(ctx, coupleID)
	if err != nil {
		return nil, err
	}
	events := make([]icsEvent, 0, len(list))
	for _, s := range list {
		events = append(events, s.icsEvent())
	}
	birthdays, err := a.coupleBirthdays(ctx, coupleID)
	if err != nil {
		return nil, err
	}
	feedEnd := startedOn.AddDate(anniversaryFeedYears, 0, 0)
	for _, anniv := range mergeAnniversaries(anniversariesBetween(startedOn, startedOn, feedEnd), birthdaysBetween(birthdays, startedOn, feedEnd)) {
		events = append(events, icsAnniversary(anniv, coupleID))
	}
	return events, nil
}

func writeICS(w http.ResponseWriter, body []byte, name, disposition string) {
	w.Header().Set("Content-Type", "text/calendar; charset=utf-8")
	w.Header().Set("Cache-Control", "no-store")
	if disposition != "" {
		// 한글 파일 이름은 filename*로 주고, 그것을 못 읽는 곳을 위해 영문 이름도 같이 준다.
		w.Header().Set("Content-Disposition", fmt.Sprintf(`%s; filename="thread-of-destiny.ics"; filename*=UTF-8''%s`,
			disposition, url.PathEscape(name+".ics")))
	}
	w.WriteHeader(http.StatusOK)
	_, _ = w.Write(body)
}

func newFeedToken() (string, error) {
	raw := make([]byte, 24)
	if _, err := rand.Read(raw); err != nil {
		return "", err
	}
	return base64.RawURLEncoding.EncodeToString(raw), nil
}

func (a *app) feedURL(r *http.Request, token *string) *string {
	if token == nil {
		return nil
	}
	u := a.publicOrigin(r) + "/api/feed/" + *token + ".ics"
	return &u
}

// GET /api/schedules/feed — 구독 주소. 만들지 않았으면 url이 null이다.
func (a *app) handleGetFeed(w http.ResponseWriter, r *http.Request) {
	var token *string
	if err := a.db.QueryRow(r.Context(), `select calendar_token from couples where id = $1`, currentUser(r).CoupleID).Scan(&token); err != nil {
		a.internalError(w, r, err)
		return
	}
	writeJSON(w, http.StatusOK, map[string]*string{"url": a.feedURL(r, token)})
}

// POST /api/schedules/feed — 구독 주소를 새로 만든다. 있던 주소는 더 이상 열리지 않는다.
func (a *app) handleRenewFeed(w http.ResponseWriter, r *http.Request) {
	token, err := newFeedToken()
	if err != nil {
		a.internalError(w, r, err)
		return
	}
	if _, err := a.db.Exec(r.Context(), `update couples set calendar_token = $2 where id = $1`, currentUser(r).CoupleID, token); err != nil {
		a.internalError(w, r, err)
		return
	}
	writeJSON(w, http.StatusOK, map[string]*string{"url": a.feedURL(r, &token)})
}

// DELETE /api/schedules/feed — 구독 주소를 없앤다. 이미 구독한 캘린더는 더 받아 가지 못한다.
func (a *app) handleDeleteFeed(w http.ResponseWriter, r *http.Request) {
	if _, err := a.db.Exec(r.Context(), `update couples set calendar_token = null where id = $1`, currentUser(r).CoupleID); err != nil {
		a.internalError(w, r, err)
		return
	}
	writeJSON(w, http.StatusOK, map[string]*string{"url": nil})
}

// GET /api/feed/{file} — 캘린더 앱이 로그인 없이 받아 가는 구독 주소다. file은 <토큰>.ics다.
func (a *app) handleFeed(w http.ResponseWriter, r *http.Request) {
	token := strings.TrimSuffix(r.PathValue("file"), ".ics")
	var coupleID string
	err := a.db.QueryRow(r.Context(), `select id::text from couples where calendar_token = $1`, token).Scan(&coupleID)
	if token == "" || errors.Is(err, pgx.ErrNoRows) {
		http.NotFound(w, r)
		return
	}
	if err != nil {
		a.internalError(w, r, err)
		return
	}
	a.writeCoupleICS(w, r, coupleID, "")
}

func (a *app) coupleBirthdays(ctx context.Context, coupleID string) ([]birthdayOf, error) {
	rows, err := a.db.Query(ctx, `select id::text, nickname, birthday from users where couple_id::text = $1 and birthday is not null order by id`, coupleID)
	if err != nil {
		return nil, err
	}
	return pgx.CollectRows(rows, func(row pgx.CollectableRow) (birthdayOf, error) {
		var b birthdayOf
		err := row.Scan(&b.UserID, &b.Nickname, &b.Birthday)
		return b, err
	})
}
