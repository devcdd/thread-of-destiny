package main

import (
	"bytes"
	"strings"
	"time"
	"unicode/utf8"
)

// RFC 5545 iCalendar. 애플, 구글 캘린더가 읽는 데 필요한 만큼만 쓴다.

const icsProductID = "-//thread-of-destiny//calendar//KO"

type icsEvent struct {
	UID         string
	Summary     string
	Location    string
	Description string
	AllDay      bool
	// 종일 일정이면 날짜만 쓰고 EndDay는 마지막 날의 다음 날이다(RFC 5545의 DTEND는 그날을 빼고 센다).
	StartDay, EndDay day
	Start, End       time.Time
	Updated          time.Time
}

// 단독 \r을 그대로 두면 캘린더 앱이 줄바꿈으로 읽어서 이벤트 속성을 끼워 넣을 수 있다. \r\n을 먼저 맞춘다.
var icsEscaper = strings.NewReplacer(`\`, `\\`, ";", `\;`, ",", `\,`, "\r\n", `\n`, "\n", `\n`, "\r", "")

// foldLine은 75바이트를 넘는 줄을 접는다. 한글이 바이트 중간에서 끊기지 않게 글자 단위로 자른다.
func foldLine(buf *bytes.Buffer, line string) {
	limit := 75
	for len(line) > limit {
		cut := limit
		for cut > 0 && !utf8.RuneStart(line[cut]) {
			cut--
		}
		buf.WriteString(line[:cut])
		buf.WriteString("\r\n ")
		line = line[cut:]
		// 이어지는 줄은 앞의 공백 한 칸도 길이에 든다.
		limit = 74
	}
	buf.WriteString(line)
	buf.WriteString("\r\n")
}

const icsUTCLayout = "20060102T150405Z"

func buildICS(name string, events []icsEvent, now time.Time) []byte {
	var buf bytes.Buffer
	line := func(s string) { foldLine(&buf, s) }
	line("BEGIN:VCALENDAR")
	line("VERSION:2.0")
	line("PRODID:" + icsProductID)
	line("CALSCALE:GREGORIAN")
	line("METHOD:PUBLISH")
	line("X-WR-CALNAME:" + icsEscaper.Replace(name))
	line("X-WR-TIMEZONE:Asia/Seoul")
	// 구독하는 앱이 몇 시간마다 다시 받아 갈지 알려 준다.
	line("REFRESH-INTERVAL;VALUE=DURATION:PT6H")
	line("X-PUBLISHED-TTL:PT6H")
	stamp := now.UTC().Format(icsUTCLayout)
	for _, e := range events {
		line("BEGIN:VEVENT")
		line("UID:" + e.UID)
		line("DTSTAMP:" + stamp)
		if !e.Updated.IsZero() {
			line("LAST-MODIFIED:" + e.Updated.UTC().Format(icsUTCLayout))
		}
		if e.AllDay {
			line("DTSTART;VALUE=DATE:" + e.StartDay.Format("20060102"))
			line("DTEND;VALUE=DATE:" + e.EndDay.Format("20060102"))
		} else {
			line("DTSTART:" + e.Start.UTC().Format(icsUTCLayout))
			line("DTEND:" + e.End.UTC().Format(icsUTCLayout))
		}
		line("SUMMARY:" + icsEscaper.Replace(e.Summary))
		if e.Location != "" {
			line("LOCATION:" + icsEscaper.Replace(e.Location))
		}
		if e.Description != "" {
			line("DESCRIPTION:" + icsEscaper.Replace(e.Description))
		}
		line("END:VEVENT")
	}
	line("END:VCALENDAR")
	return buf.Bytes()
}

func clockOn(d day, clock string) time.Time {
	t, _ := time.Parse(timeLayout, clock)
	return time.Date(d.Year(), d.Month(), d.Day(), t.Hour(), t.Minute(), 0, 0, kst)
}

// icsEventOf는 일정을 ics 이벤트로 바꾼다. 끝나는 시각이 없으면 한 시간짜리로 본다.
func icsEventOf(s scheduleFields, uid string, updated time.Time) icsEvent {
	e := icsEvent{UID: uid, Summary: s.Title, Location: s.Location, Description: s.Memo, Updated: updated}
	if s.StartTime == nil {
		e.AllDay = true
		e.StartDay = s.StartsOn
		e.EndDay = s.EndsOn.AddDate(0, 0, 1)
		return e
	}
	e.Start = clockOn(s.StartsOn, *s.StartTime)
	switch {
	case s.EndTime != nil:
		e.End = clockOn(s.EndsOn, *s.EndTime)
	case s.EndsOn.Equal(s.StartsOn):
		e.End = e.Start.Add(time.Hour)
	default:
		e.End = clockOn(s.EndsOn.AddDate(0, 0, 1), "00:00")
	}
	return e
}

func icsAnniversary(a anniversary, coupleID string) icsEvent {
	d, _ := parseDay(a.Day)
	return icsEvent{
		UID:      "anniversary-" + a.Key + "-" + coupleID + "@thread-of-destiny",
		Summary:  a.Title,
		AllDay:   true,
		StartDay: d,
		EndDay:   d.AddDate(0, 0, 1),
	}
}
