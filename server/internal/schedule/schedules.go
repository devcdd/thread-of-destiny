package schedule

import (
	"context"
	"errors"
	"fmt"
	"net/http"
	"net/url"
	"sort"
	"strings"
	"time"

	"github.com/jackc/pgx/v5"

	"thread-of-destiny/server/internal/core"
	"thread-of-destiny/server/internal/httpx"
)

// 우리 캘린더. 두 사람이 같은 일정을 보고 누구나 고치고 지운다. 기념일은 저장하지 않고 사귄 날에서 계산한다.

type Schedule struct {
	ID string `json:"id"`
	// 일정 주인이다. 함께하는 일정이면 주인을 따로 보지 않는다.
	AuthorID string `json:"authorId"`
	// 등록한 사람. AuthorID와 다를 때만 있다.
	RegisteredBy *string `json:"registeredBy"`
	Title        string  `json:"title"`
	StartsOn     string  `json:"startsOn"`
	EndsOn       string  `json:"endsOn"`
	StartTime    *string `json:"startTime"`
	EndTime      *string `json:"endTime"`
	// Places의 이름을 이어 쓴 글이다.
	Location string `json:"location"`
	// 장소 칸에 적은 순서대로다. 장소가 없으면 빈 목록이다.
	Places   []SchedulePlace `json:"places"`
	Memo     string          `json:"memo"`
	Together bool            `json:"together"`
	// 시작보다 몇 분 먼저 알릴지. null이면 알리지 않는다.
	RemindMinutes *int `json:"remindMinutes"`
	// 반복하지 않으면 null이다. 반복하는 일정을 목록으로 줄 때는 회차마다 한 건씩, startsOn과 endsOn을 그 회차의 날짜로 바꿔 준다.
	Repeat *scheduleRepeat `json:"repeat"`
	// 이 일정에서 볼 놀도감 작품. 잇지 않았으면 null이다.
	PlayID *string `json:"playId"`
	// 놀도감에 본 날을 적어서 저절로 생긴 일정이면 true. 앞으로 할 일이 아니라 이미 본 기록이다. 사람이 고치면 false가 된다.
	FromSeen bool `json:"fromSeen"`
	// 우선순위로 올린 일정이면 true. 달력 칸에서 다른 일정보다 윗줄에 놓는다.
	Priority  bool      `json:"priority"`
	CreatedAt time.Time `json:"createdAt"`
	UpdatedAt time.Time `json:"updatedAt"`
}

const scheduleCols = `id::text, author_id::text, title, starts_on, ends_on,
	to_char(start_time, 'HH24:MI'), to_char(end_time, 'HH24:MI'), location, memo, together, remind_minutes, created_at, updated_at,
	repeat_unit, repeat_weekdays, repeat_until, registered_by::text, play_id::text, from_dex, priority`

// scheduleRow는 scheduleCols 한 줄을 받는 자리다. 앞에 다른 열을 붙여 읽는 쿼리도 dest를 이어 붙여 쓴다.
type scheduleRow struct {
	s          Schedule
	start, end time.Time
	unit       *string
	weekdays   []int16
	until      *time.Time
}

func (r *scheduleRow) dest() []any {
	return []any{&r.s.ID, &r.s.AuthorID, &r.s.Title, &r.start, &r.end, &r.s.StartTime, &r.s.EndTime, &r.s.Location, &r.s.Memo,
		&r.s.Together, &r.s.RemindMinutes, &r.s.CreatedAt, &r.s.UpdatedAt, &r.unit, &r.weekdays, &r.until, &r.s.RegisteredBy, &r.s.PlayID, &r.s.FromSeen, &r.s.Priority}
}

func (r *scheduleRow) schedule() Schedule {
	s := r.s
	s.StartsOn, s.EndsOn = core.FormatDay(r.start), core.FormatDay(r.end)
	if r.unit != nil {
		s.Repeat = &scheduleRepeat{Unit: *r.unit, Weekdays: make([]int, len(r.weekdays)), StartsOn: s.StartsOn, EndsOn: s.EndsOn}
		for i, w := range r.weekdays {
			s.Repeat.Weekdays[i] = int(w)
		}
		if r.until != nil {
			until := core.FormatDay(*r.until)
			s.Repeat.Until = &until
		}
	}
	return s
}

func scanSchedule(row pgx.Row) (Schedule, error) {
	var r scheduleRow
	err := row.Scan(r.dest()...)
	return r.schedule(), err
}

// fields는 저장된 일정 그대로다. 반복하는 일정이면 회차로 바꾼 startsOn이 아니라 첫 회차의 날짜를 쓴다.
func (s Schedule) fields() scheduleFields {
	f := scheduleFields{Title: s.Title, StartTime: s.StartTime, EndTime: s.EndTime, Location: s.Location, Memo: s.Memo, Together: s.Together, RemindMinutes: s.RemindMinutes}
	startsOn, endsOn := s.StartsOn, s.EndsOn
	if s.Repeat != nil {
		startsOn, endsOn = s.Repeat.StartsOn, s.Repeat.EndsOn
		f.Repeat = &repeatRule{Unit: s.Repeat.Unit}
		for _, w := range s.Repeat.Weekdays {
			f.Repeat.Weekdays = append(f.Repeat.Weekdays, time.Weekday(w))
		}
		if s.Repeat.Until != nil {
			until, _ := core.ParseDay(*s.Repeat.Until)
			f.Repeat.Until = &until
		}
	}
	f.StartsOn, _ = core.ParseDay(startsOn)
	f.EndsOn, _ = core.ParseDay(endsOn)
	return f
}

// repeatArgs는 반복 규칙을 repeat_unit, repeat_weekdays, repeat_until 열에 넣을 값으로 바꾼다.
func (f scheduleFields) repeatArgs() (unit *string, weekdays []int16, until *core.Day) {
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
func (s Schedule) occurrencesBetween(from, to core.Day) []Schedule {
	f := s.fields()
	var list []Schedule
	for _, start := range f.startsBetween(from, to) {
		each := s
		each.StartsOn, each.EndsOn = core.FormatDay(start), core.FormatDay(start.Add(f.EndsOn.Sub(f.StartsOn)))
		list = append(list, each)
	}
	return list
}

func (s Schedule) icsEvent() icsEvent {
	return icsEventOf(s.fields(), "schedule-"+s.ID+"@thread-of-destiny", s.UpdatedAt)
}

// remindedAtExpr는 저장할 때 알림을 다시 보낼 수 있게 비운다. 다만 알릴 때가 이미 지났으면 고치자마자 알림이 가지 않게 보낸 것으로 친다.
// $12에 remind_at을 받는다.
const remindedAtExpr = `case when $12::timestamptz <= now() then now() end`

// 한 번에 보는 범위. 달력 한 장과 다가오는 한 해 목록이 들어간다.
const scheduleRangeMaxDays = 400

// GET /api/schedules?from=YYYY-MM-DD&to=YYYY-MM-DD — 그 사이에 걸친 일정과 기념일, 주고받은 선물을 준다. 둘 다 포함한다.
func (a *Service) HandleListSchedules(w http.ResponseWriter, r *http.Request) error {
	from, err := core.ParseDay(r.URL.Query().Get("from"))
	if err != nil {
		return httpx.BadRequest(err)
	}
	to, err := core.ParseDay(r.URL.Query().Get("to"))
	if err != nil {
		return httpx.BadRequest(err)
	}
	if to.Before(from) || to.Sub(from) > scheduleRangeMaxDays*24*time.Hour {
		return httpx.Error(http.StatusBadRequest, fmt.Sprintf("기간은 %d일까지 볼 수 있어요", scheduleRangeMaxDays))
	}
	ctx := r.Context()
	u := core.CurrentUser(r)
	list, err := a.SchedulesBetween(ctx, *u.CoupleID, from, to)
	if err != nil {
		return err
	}
	anniversaries, err := a.CoupleAnniversaries(ctx, *u.CoupleID, from, to)
	if err != nil {
		return err
	}
	gifts, err := a.Gifts.GiftsBetween(ctx, u, from, to)
	if err != nil {
		return err
	}
	holidays, err := a.HolidaysBetween(ctx, from, to)
	if err != nil {
		return err
	}
	specialDays, err := a.specialDaysBetween(ctx, from, to)
	if err != nil {
		return err
	}
	return httpx.WriteJSON(w, http.StatusOK, map[string]any{"schedules": list, "anniversaries": anniversaries, "gifts": gifts, "holidays": holidays, "specialDays": specialDays})
}

// GET /api/schedules/later?after=YYYY-MM-DD — after보다 나중에 시작하는 일정을 날짜순으로 준다. 앞에서부터 이어지는 반복은 들어가지 않는다.
func (a *Service) HandleListLaterSchedules(w http.ResponseWriter, r *http.Request) error {
	after, err := core.ParseDay(r.URL.Query().Get("after"))
	if err != nil {
		return httpx.BadRequest(err)
	}
	ctx := r.Context()
	rows, err := a.DB.Query(ctx, `select `+scheduleCols+` from schedules where couple_id = $1 and starts_on > $2
		order by starts_on, start_time nulls first, created_at`, core.CurrentUser(r).CoupleID, after)
	if err != nil {
		return err
	}
	list, err := pgx.CollectRows(rows, func(row pgx.CollectableRow) (Schedule, error) { return scanSchedule(row) })
	if err != nil {
		return err
	}
	if err := withPlaces(ctx, a.DB, list); err != nil {
		return err
	}
	return httpx.WriteJSON(w, http.StatusOK, map[string]any{"schedules": list})
}

// SchedulesBetween은 from과 to 사이에 걸친 일정을 회차마다 한 건씩 날짜순으로 준다.
func (a *Service) SchedulesBetween(ctx context.Context, coupleID string, from, to core.Day) ([]Schedule, error) {
	rows, err := a.DB.Query(ctx, `select `+scheduleCols+` from schedules
		where couple_id = $1 and starts_on <= $3 and case when repeat_unit is null then ends_on >= $2
			else repeat_until is null or repeat_until + (ends_on - starts_on) >= $2 end
		order by starts_on, start_time nulls first, created_at`, coupleID, from, to)
	if err != nil {
		return nil, err
	}
	stored, err := pgx.CollectRows(rows, func(row pgx.CollectableRow) (Schedule, error) { return scanSchedule(row) })
	if err != nil {
		return nil, err
	}
	if err := withPlaces(ctx, a.DB, stored); err != nil {
		return nil, err
	}
	list := []Schedule{}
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

// CoupleAnniversaries는 from과 to 사이의 사귄 날 기념일과 두 사람 생일이다.
func (a *Service) CoupleAnniversaries(ctx context.Context, coupleID string, from, to core.Day) ([]core.Anniversary, error) {
	startedOn, err := a.StartedOn(ctx, coupleID)
	if err != nil {
		return nil, err
	}
	birthdays, err := a.CoupleBirthdays(ctx, coupleID)
	if err != nil {
		return nil, err
	}
	return core.MergeAnniversaries(core.AnniversariesBetween(startedOn, from, to), core.BirthdaysBetween(birthdays, from, to)), nil
}

func readScheduleInput(r *http.Request) (scheduleInput, scheduleFields, error) {
	var in scheduleInput
	if err := httpx.ReadJSON(r, &in, 16<<10); err != nil {
		return in, scheduleFields{}, err
	}
	f, err := cleanSchedule(in)
	if err != nil {
		return in, scheduleFields{}, httpx.BadRequest(err)
	}
	return in, f, nil
}

// scheduleOwner는 일정 주인으로 고른 사람이다. 고르지 않았으면 u이고, 이 커플의 두 사람이 아니면 400으로 답할 오류를 준다.
func (a *Service) scheduleOwner(ctx context.Context, u core.User, ownerID *string) (core.User, error) {
	if ownerID == nil || *ownerID == u.ID {
		return u, nil
	}
	partner, err := a.PartnerOf(ctx, u)
	if errors.Is(err, pgx.ErrNoRows) || err == nil && partner.ID != *ownerID {
		return partner, httpx.Error(http.StatusBadRequest, "누구의 일정인지 다시 골라 주세요")
	}
	return partner, err
}

// insertSchedule은 u가 등록하는 owner의 일정 한 건과 그 장소를 넣는다.
func insertSchedule(ctx context.Context, tx pgx.Tx, u, owner core.User, f scheduleFields, now time.Time) (Schedule, error) {
	unit, weekdays, until := f.repeatArgs()
	s, err := scanSchedule(tx.QueryRow(ctx, `
		insert into schedules (couple_id, author_id, title, starts_on, ends_on, start_time, end_time, location, memo, together,
			remind_minutes, remind_at, reminded_at, repeat_unit, repeat_weekdays, repeat_until, registered_by, play_id, priority)
		values ($1, $2, $3, $4, $5, $6::time, $7::time, $8, $9, $10, $11, $12, `+remindedAtExpr+`, $13, $14, $15, nullif($16::uuid, $2::uuid),
			(select id from play_items where id::text = $17::text and couple_id = $1), coalesce($18::boolean, false)) returning `+scheduleCols,
		u.CoupleID, owner.ID, f.Title, f.StartsOn, f.EndsOn, f.StartTime, f.EndTime, schedulePlacesLabel(f.Places), f.Memo, f.Together, f.RemindMinutes,
		f.nextRemindAt(now), unit, weekdays, until, u.ID, f.PlayID, f.Priority))
	if err != nil {
		return s, err
	}
	s.Places, err = replaceSchedulePlaces(ctx, tx, s.ID, f.Places)
	return s, err
}

// POST /api/schedules — 새 일정을 넣고 상대에게 알린다.
func (a *Service) HandleCreateSchedule(w http.ResponseWriter, r *http.Request) error {
	_, f, err := readScheduleInput(r)
	if err != nil {
		return err
	}
	u := core.CurrentUser(r)
	ctx := r.Context()
	owner, err := a.scheduleOwner(ctx, u, f.OwnerID)
	if err != nil {
		return err
	}
	tx, err := a.DB.Begin(ctx)
	if err != nil {
		return err
	}
	defer tx.Rollback(ctx)
	s, err := insertSchedule(ctx, tx, u, owner, f, a.Now())
	if err != nil {
		return err
	}
	if err := tx.Commit(ctx); err != nil {
		return err
	}
	a.NotifyPartner(u, core.PushNote{Kind: core.PushSchedule, Title: newScheduleNoteTitle(u, owner, f.Together), Body: core.Clip(scheduleNoteBody(f)), Path: schedulePath(s.StartsOn, s.ID), Thread: "calendar"})
	return httpx.WriteJSON(w, http.StatusCreated, s)
}

// newScheduleNoteTitle은 u가 owner의 일정 한 건을 등록했을 때의 알림 제목이다.
func newScheduleNoteTitle(u, owner core.User, together bool) string {
	switch {
	case together:
		return u.Nickname + "님이 등록한 함께하는 일정"
	case owner.ID != u.ID:
		return u.Nickname + "님이 " + owner.Nickname + "님의 일정을 등록했어요"
	}
	return u.Nickname + "님의 새 일정"
}

// schedulePath는 일정 알림 주소다. 캘린더가 day를 열고 그날 목록에서 그 일정까지 내려가 잠깐 강조한다.
func schedulePath(day, id string) string {
	return "/calendar?day=" + day + "&schedule=" + id
}

// scheduleNoteBody는 "12월 24일 오후 7:00 크리스마스 저녁"처럼 언제 무엇인지 한 줄로 쓴다. 반복하는 일정은 "매주 월, 수요일 오후 7:00 운동"처럼 쓴다.
func scheduleNoteBody(f scheduleFields) string {
	return f.whenLabel() + " " + f.Title
}

func findSchedule(ctx context.Context, q core.Queryer, id, coupleID string) (Schedule, error) {
	return scanSchedule(q.QueryRow(ctx, `select `+scheduleCols+` from schedules where id::text = $1 and couple_id::text = $2`, id, coupleID))
}

// GET /api/schedules/{id} — 일정 하나. 반복하는 일정이면 날짜는 첫 회차다. 상대가 다른 날로 옮긴 일정도 id로 찾는다.
func (a *Service) HandleGetSchedule(w http.ResponseWriter, r *http.Request) error {
	ctx := r.Context()
	s, err := findSchedule(ctx, a.DB, r.PathValue("id"), *core.CurrentUser(r).CoupleID)
	if err != nil {
		return httpx.NotFound(err, "일정을 찾지 못했어요")
	}
	one := []Schedule{s}
	if err := withPlaces(ctx, a.DB, one); err != nil {
		return err
	}
	return httpx.WriteJSON(w, http.StatusOK, one[0])
}

// PUT /api/schedules/{id} — 둘 중 누구나 고친다. 날짜나 이름, 장소, 메모처럼 상대가 알아야 할 것이 바뀌면 알린다.
func (a *Service) HandleUpdateSchedule(w http.ResponseWriter, r *http.Request) error {
	in, f, err := readScheduleInput(r)
	if err != nil {
		return err
	}
	ctx := r.Context()
	u := core.CurrentUser(r)
	if _, err := a.scheduleOwner(ctx, u, f.OwnerID); err != nil {
		return err
	}
	unit, weekdays, until := f.repeatArgs()
	tx, err := a.DB.Begin(ctx)
	if err != nil {
		return err
	}
	defer tx.Rollback(ctx)
	before, err := scanSchedule(tx.QueryRow(ctx, `select `+scheduleCols+` from schedules where id::text = $1 and couple_id = $2 for update`, r.PathValue("id"), u.CoupleID))
	if err != nil {
		return httpx.NotFound(err, "일정이 지워졌어요")
	}
	s, err := scanSchedule(tx.QueryRow(ctx, `
		update schedules set title = $3, starts_on = $4, ends_on = $5, start_time = $6::time, end_time = $7::time,
			location = case when $17 then $8 else location end, memo = $9, together = $10, remind_minutes = $11, remind_at = $12, reminded_at = `+remindedAtExpr+`,
			repeat_unit = $14, repeat_weekdays = $15, repeat_until = $16, updated_at = now(),
			author_id = coalesce($18::uuid, author_id), registered_by = nullif(coalesce(registered_by, author_id), coalesce($18::uuid, author_id)), from_dex = false,
			play_id = case when $19::text is null then play_id else (select id from play_items where id::text = $19::text and couple_id = $2) end,
			priority = coalesce($20::boolean, priority)
		where id::text = $1 and couple_id = $2 and ($13::timestamptz is null or updated_at = $13) returning `+scheduleCols,
		before.ID, u.CoupleID, f.Title, f.StartsOn, f.EndsOn, f.StartTime, f.EndTime, schedulePlacesLabel(f.Places), f.Memo, f.Together,
		f.RemindMinutes, f.nextRemindAt(a.Now()), in.BaseUpdatedAt, unit, weekdays, until, f.PlacesSent, f.OwnerID, f.PlayID, f.Priority))
	if errors.Is(err, pgx.ErrNoRows) {
		return httpx.Error(http.StatusConflict, "그 사이 이 일정이 수정됐어요. 바뀐 내용을 보고 다시 수정해 주세요")
	}
	if err != nil {
		return err
	}
	if f.PlacesSent {
		s.Places, err = replaceSchedulePlaces(ctx, tx, s.ID, f.Places)
	} else {
		one := []Schedule{s}
		err = withPlaces(ctx, tx, one)
		s = one[0]
	}
	if err != nil {
		return err
	}
	if err := tx.Commit(ctx); err != nil {
		return err
	}
	a.edits.Add(s.ID, scheduleEdit{from: u, before: before, quiet: a.IsQuiet(ctx, u)}, a.Now(), a.sendScheduleEdit)
	return httpx.WriteJSON(w, http.StatusOK, s)
}

// PUT /api/schedules/{id}/priority — 둘 중 누구나 일정을 우선순위로 올리거나 내린다.
// 달력에 놓는 순서만 바뀌는 것이라 상대에게 알리지 않는다. 상대가 고치던 일정이 409로 막히지 않게 updated_at도 그대로 둔다.
func (a *Service) HandleSetSchedulePriority(w http.ResponseWriter, r *http.Request) error {
	var body struct {
		Priority bool `json:"priority"`
	}
	if err := httpx.ReadJSON(r, &body, 1<<10); err != nil {
		return err
	}
	tag, err := a.DB.Exec(r.Context(), `update schedules set priority = $3 where id::text = $1 and couple_id = $2`,
		r.PathValue("id"), core.CurrentUser(r).CoupleID, body.Priority)
	if err := httpx.Affected(tag, err, "일정을 찾지 못했어요"); err != nil {
		return err
	}
	return httpx.NoContent(w)
}

// DELETE /api/schedules/{id} — 둘 중 누구나 지우고 상대에게 알린다.
func (a *Service) HandleDeleteSchedule(w http.ResponseWriter, r *http.Request) error {
	u := core.CurrentUser(r)
	s, err := scanSchedule(a.DB.QueryRow(r.Context(), `delete from schedules where id::text = $1 and couple_id = $2 returning `+scheduleCols, r.PathValue("id"), u.CoupleID))
	if err != nil {
		return httpx.NotFound(err, "일정을 찾지 못했어요")
	}
	// 고치고 바로 지우면 고친 것은 아직 알리지 않아서, 상대가 아는 고치기 전의 일정으로 알린다.
	if edits := a.edits.Take(s.ID); edits != nil {
		if edit := lastEditOf(edits); edit.from.ID == u.ID {
			s = edit.before
		}
	}
	if note, ok := scheduleDeleteNote(u, s, core.DayOf(a.Now())); ok {
		a.NotifyPartner(u, note)
	}
	return httpx.NoContent(w)
}

// 내려받기 주소는 <a>나 앱의 사파리 창이 토큰 헤더 없이 여는 주소라서, 잠깐만 쓰는 서명 토큰을 붙인다.
const icsLinkTTL = 5 * time.Minute

// POST /api/schedules/download-link — 일정 하나(scheduleId) 또는 전체를 내려받을 주소를 만든다.
func (a *Service) HandleScheduleDownloadLink(w http.ResponseWriter, r *http.Request) error {
	var body struct {
		ScheduleID string `json:"scheduleId"`
	}
	if err := httpx.ReadJSON(r, &body, 1<<10); err != nil {
		return err
	}
	u := core.CurrentUser(r)
	if body.ScheduleID != "" {
		var exists bool
		if err := a.DB.QueryRow(r.Context(), `select exists (select 1 from schedules where id::text = $1 and couple_id = $2)`,
			body.ScheduleID, u.CoupleID).Scan(&exists); err != nil {
			return err
		}
		if !exists {
			return httpx.Error(http.StatusNotFound, "일정을 찾지 못했어요")
		}
	}
	token, err := a.SignServerToken("ics", *u.CoupleID, icsLinkTTL, core.ServerClaims{ScheduleID: body.ScheduleID})
	if err != nil {
		return err
	}
	return httpx.WriteJSON(w, http.StatusOK, map[string]string{"url": "/api/ics/" + token})
}

// GET /api/ics/{token} — download-link가 만든 주소. 일정 하나면 그 일정만, 아니면 일정 전체와 기념일을 준다.
func (a *Service) HandleDownloadICS(w http.ResponseWriter, r *http.Request) error {
	claims, err := a.ParseServerToken(r.PathValue("token"), "ics")
	if err != nil {
		return httpx.Error(http.StatusUnauthorized, "내려받기 주소가 만료됐어요. 다시 눌러 주세요")
	}
	ctx := r.Context()
	if claims.ScheduleID == "" {
		return a.writeCoupleICS(w, r, claims.Subject, feedAll, "attachment")
	}
	s, err := findSchedule(ctx, a.DB, claims.ScheduleID, claims.Subject)
	if err != nil {
		return httpx.NotFound(err, "일정을 찾지 못했어요")
	}
	return writeICS(w, buildICS(s.Title, []icsEvent{s.icsEvent()}, a.Now()), s.Title, "attachment")
}

// 구독 주소가 내보내는 범위. feedAll은 일정 전체와 기념일, feedTogether는 함께하는 일정과 기념일이다.
// 그 밖의 값은 사용자 id이고 그 사람이 등록한 혼자 일정만 내보낸다. 기념일은 두 사람 것이라 함께하는 쪽에만 넣는다.
const (
	feedAll      = ""
	feedTogether = "together"
)

// writeCoupleICS는 scope에 드는 일정과 사귄 날부터 30년 치 기념일을 쓴다. scope가 이 커플의 사용자가 아니면 404로 답한다.
func (a *Service) writeCoupleICS(w http.ResponseWriter, r *http.Request, coupleID, scope, disposition string) error {
	ctx := r.Context()
	name := "운명의 실"
	switch scope {
	case feedAll:
	case feedTogether:
		name += " 함께"
	default:
		var nickname string
		err := a.DB.QueryRow(ctx, `select nickname from users where id::text = $1 and couple_id::text = $2`, scope, coupleID).Scan(&nickname)
		if errors.Is(err, pgx.ErrNoRows) {
			http.NotFound(w, r)
			return nil
		}
		if err != nil {
			return err
		}
		name += " " + nickname
	}
	events, err := a.coupleICSEvents(ctx, coupleID, scope)
	if err != nil {
		return err
	}
	return writeICS(w, buildICS(name, events, a.Now()), name, disposition)
}

func (a *Service) coupleICSEvents(ctx context.Context, coupleID, scope string) ([]icsEvent, error) {
	filter, args := "", []any{coupleID}
	switch scope {
	case feedAll:
	case feedTogether:
		filter = " and together"
	default:
		filter = " and not together and author_id::text = $2"
		args = append(args, scope)
	}
	rows, err := a.DB.Query(ctx, `select `+scheduleCols+` from schedules where couple_id::text = $1`+filter+` order by starts_on, start_time nulls first`, args...)
	if err != nil {
		return nil, err
	}
	list, err := pgx.CollectRows(rows, func(row pgx.CollectableRow) (Schedule, error) { return scanSchedule(row) })
	if err != nil {
		return nil, err
	}
	startedOn, err := a.StartedOn(ctx, coupleID)
	if err != nil {
		return nil, err
	}
	events := make([]icsEvent, 0, len(list))
	for _, s := range list {
		events = append(events, s.icsEvent())
	}
	if scope != feedAll && scope != feedTogether {
		return events, nil
	}
	birthdays, err := a.CoupleBirthdays(ctx, coupleID)
	if err != nil {
		return nil, err
	}
	feedEnd := startedOn.AddDate(anniversaryFeedYears, 0, 0)
	for _, anniv := range core.MergeAnniversaries(core.AnniversariesBetween(startedOn, startedOn, feedEnd), core.BirthdaysBetween(birthdays, startedOn, feedEnd)) {
		events = append(events, icsAnniversary(anniv, coupleID))
	}
	return events, nil
}

func writeICS(w http.ResponseWriter, body []byte, name, disposition string) error {
	w.Header().Set("Content-Type", "text/calendar; charset=utf-8")
	w.Header().Set("Cache-Control", "no-store")
	if disposition != "" {
		// 한글 파일 이름은 filename*로 주고, 그것을 못 읽는 곳을 위해 영문 이름도 같이 준다.
		w.Header().Set("Content-Disposition", fmt.Sprintf(`%s; filename="thread-of-destiny.ics"; filename*=UTF-8''%s`,
			disposition, url.PathEscape(name+".ics")))
	}
	w.WriteHeader(http.StatusOK)
	_, _ = w.Write(body)
	return nil
}

// calendarFeeds는 구독 주소들이다. 만들지 않았으면 url과 feeds가 null이다.
type calendarFeeds struct {
	URL *string `json:"url"`
	// 내 일정, 상대 일정, 함께하는 일정을 캘린더 셋으로 나눠 구독하는 주소. 상대가 없으면 partner가 null이다.
	Feeds *splitFeeds `json:"feeds"`
}

type splitFeeds struct {
	Mine     string  `json:"mine"`
	Partner  *string `json:"partner"`
	Together string  `json:"together"`
}

// feedsOf는 token으로 u가 볼 구독 주소들을 만든다. 나눈 주소는 <토큰>.<범위>.ics다.
func (a *Service) feedsOf(r *http.Request, u core.User, token *string) (calendarFeeds, error) {
	if token == nil {
		return calendarFeeds{}, nil
	}
	base := a.PublicOrigin(r) + "/api/feed/" + *token
	all := base + ".ics"
	feeds := &splitFeeds{Mine: base + "." + u.ID + ".ics", Together: base + "." + feedTogether + ".ics"}
	partnerID, err := a.PartnerID(r.Context(), a.DB, u)
	switch {
	case err == nil:
		partner := base + "." + partnerID + ".ics"
		feeds.Partner = &partner
	case !errors.Is(err, pgx.ErrNoRows):
		return calendarFeeds{}, err
	}
	return calendarFeeds{URL: &all, Feeds: feeds}, nil
}

func (a *Service) writeFeeds(w http.ResponseWriter, r *http.Request, token *string) error {
	feeds, err := a.feedsOf(r, core.CurrentUser(r), token)
	if err != nil {
		return err
	}
	return httpx.WriteJSON(w, http.StatusOK, feeds)
}

// GET /api/schedules/feed — 구독 주소. 만들지 않았으면 url이 null이다.
func (a *Service) HandleGetFeed(w http.ResponseWriter, r *http.Request) error {
	var token *string
	if err := a.DB.QueryRow(r.Context(), `select calendar_token from couples where id = $1`, core.CurrentUser(r).CoupleID).Scan(&token); err != nil {
		return err
	}
	return a.writeFeeds(w, r, token)
}

// setFeedToken은 구독 주소의 토큰을 바꾸고 nil이면 없앤다. 쓰던 주소가 막혔으면 상대에게도 알린다.
// 주소는 커플에 하나뿐이라 상대 휴대폰의 구독도 같이 멈추는데, 캘린더 앱은 멈췄다고 알려 주지 않는다.
func (a *Service) setFeedToken(r *http.Request, token *string) error {
	u := core.CurrentUser(r)
	var hadFeed bool
	if err := a.DB.QueryRow(r.Context(), `with old as (select id, calendar_token from couples where id = $1 for update)
		update couples c set calendar_token = $2 from old where c.id = old.id returning old.calendar_token is not null`, u.CoupleID, token).Scan(&hadFeed); err != nil {
		return err
	}
	if !hadFeed {
		return nil
	}
	note := core.PushNote{Kind: core.PushSchedule, Title: u.Nickname + "님이 캘린더 구독 주소를 바꿨어요", Body: "구독해 둔 캘린더가 있으면 새 주소로 다시 구독해 주세요",
		Path: "/calendar?subscribe=1", Thread: "calendar"}
	if token == nil {
		note.Title, note.Body = u.Nickname+"님이 캘린더 구독 주소를 없앴어요", "구독해 둔 캘린더에는 우리 일정이 더 들어오지 않아요"
	}
	a.NotifyPartner(u, note)
	return nil
}

// POST /api/schedules/feed — 구독 주소를 새로 만든다. 있던 주소는 나눈 주소까지 모두 더 이상 열리지 않는다.
func (a *Service) HandleRenewFeed(w http.ResponseWriter, r *http.Request) error {
	token := core.RandomToken(24)
	if err := a.setFeedToken(r, &token); err != nil {
		return err
	}
	return a.writeFeeds(w, r, &token)
}

// DELETE /api/schedules/feed — 구독 주소를 없앤다. 이미 구독한 캘린더는 더 받아 가지 못한다.
func (a *Service) HandleDeleteFeed(w http.ResponseWriter, r *http.Request) error {
	if err := a.setFeedToken(r, nil); err != nil {
		return err
	}
	return httpx.WriteJSON(w, http.StatusOK, calendarFeeds{})
}

// GET /api/feed/{file} — 캘린더 앱이 로그인 없이 받아 가는 구독 주소다. file은 <토큰>.ics거나 나눈 주소인 <토큰>.<범위>.ics다.
// 토큰은 base64url이라 "."이 들어가지 않는다.
func (a *Service) HandleFeed(w http.ResponseWriter, r *http.Request) error {
	token, scope, _ := strings.Cut(strings.TrimSuffix(r.PathValue("file"), ".ics"), ".")
	var coupleID string
	err := a.DB.QueryRow(r.Context(), `select id::text from couples where calendar_token = $1`, token).Scan(&coupleID)
	if token == "" || errors.Is(err, pgx.ErrNoRows) {
		http.NotFound(w, r)
		return nil
	}
	if err != nil {
		return err
	}
	return a.writeCoupleICS(w, r, coupleID, scope, "")
}
