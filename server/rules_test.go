package main

import (
	"slices"
	"strings"
	"testing"
	"time"
)

func mustDay(t *testing.T, s string) day {
	t.Helper()
	d, err := parseDay(s)
	if err != nil {
		t.Fatal(err)
	}
	return d
}

func TestDayOfUsesKoreanTime(t *testing.T) {
	// UTC 15:00은 한국 시간으로 다음 날 0시다.
	at := time.Date(2026, 11, 29, 15, 0, 0, 0, time.UTC)
	if got := formatDay(dayOf(at)); got != "2026-11-30" {
		t.Fatalf("got %s, want 2026-11-30", got)
	}
	if got := formatDay(dayOf(at.Add(-time.Second))); got != "2026-11-29" {
		t.Fatalf("got %s, want 2026-11-29", got)
	}
}

func TestPassesGranted(t *testing.T) {
	cases := []struct {
		start, today string
		want         int
	}{
		{"2026-11-15", "2026-11-30", 1},
		{"2026-09-01", "2026-11-30", 3},
		{"2025-12-31", "2026-01-01", 2},
		{"2026-12-01", "2026-11-30", 0},
	}
	for _, c := range cases {
		if got := passesGranted(mustDay(t, c.start), mustDay(t, c.today)); got != c.want {
			t.Errorf("passesGranted(%s, %s) = %d, want %d", c.start, c.today, got, c.want)
		}
	}
}

func TestCheckWritableDay(t *testing.T) {
	today, start := mustDay(t, "2026-11-30"), mustDay(t, "2026-09-01")
	if late, err := checkWritableDay(today, today, start); err != nil || late {
		t.Fatalf("오늘: late=%v err=%v", late, err)
	}
	for _, graced := range []string{"2026-11-29", "2026-11-28"} {
		if late, err := checkWritableDay(mustDay(t, graced), today, start); err != nil || late {
			t.Fatalf("유예 기간 %s: late=%v err=%v", graced, late, err)
		}
	}
	if late, err := checkWritableDay(mustDay(t, "2026-11-27"), today, start); err != nil || !late {
		t.Fatalf("유예 기간이 지난 날: late=%v err=%v", late, err)
	}
	if _, err := checkWritableDay(mustDay(t, "2026-12-01"), today, start); err == nil {
		t.Fatal("내일은 막아야 한다")
	}
	if _, err := checkWritableDay(mustDay(t, "2026-08-31"), today, start); err == nil {
		t.Fatal("사귀기 전은 막아야 한다")
	}
}

func TestCanEditOnlyOnTheDayWritten(t *testing.T) {
	written := time.Date(2026, 11, 30, 1, 0, 0, 0, kst)
	if !canEdit(written, time.Date(2026, 11, 30, 23, 59, 0, 0, kst)) {
		t.Fatal("같은 날에는 고칠 수 있어야 한다")
	}
	if canEdit(written, time.Date(2026, 12, 1, 0, 0, 0, 0, kst)) {
		t.Fatal("다음 날에는 고칠 수 없어야 한다")
	}
}

func TestCleanBody(t *testing.T) {
	if got, err := cleanBody("  오늘은 비가 왔다 \n", 10); err != nil || got != "오늘은 비가 왔다" {
		t.Fatalf("got %q, %v", got, err)
	}
	if _, err := cleanBody("   ", 10); err == nil {
		t.Fatal("빈 글은 막아야 한다")
	}
	if _, err := cleanBody(strings.Repeat("가", 11), 10); err == nil {
		t.Fatal("글자 수를 넘으면 막아야 한다")
	}
}

func TestCleanMarks(t *testing.T) {
	raw := " \n오늘은 😀 비가 왔다  "
	text, err := cleanBody(raw, 100)
	if err != nil {
		t.Fatal(err)
	}
	got, err := cleanMarks(raw, text, []mark{
		{Type: "strike", Start: 8, End: 40},
		{Type: "bold", Start: 4, End: 6},
		{Type: "bold", Start: 2, End: 4},
		{Type: "bold", Start: 0, End: 2},
		{Type: "italic", Start: 6, End: 7},
		{Type: "italic", Start: 5, End: 5},
		{Type: "underline", Start: 30, End: 40},
	})
	if err != nil {
		t.Fatal(err)
	}
	// 앞 공백 두 글자만큼 당기고, 맞닿은 굵게는 하나로 합치고, 이모지는 한 글자로 센다.
	want := []mark{{Type: "bold", Start: 0, End: 4}, {Type: "italic", Start: 4, End: 5}, {Type: "strike", Start: 6, End: 11}}
	if !slices.Equal(got, want) {
		t.Fatalf("got %+v, want %+v", got, want)
	}
	if got, err := cleanMarks("글", "글", nil); err != nil || got == nil || len(got) != 0 {
		t.Fatalf("서식이 없으면 빈 목록이어야 한다: %+v, %v", got, err)
	}
	if _, err := cleanMarks("글", "글", []mark{{Type: "color", Start: 0, End: 1}}); err == nil {
		t.Fatal("모르는 서식은 막아야 한다")
	}
	if _, err := cleanMarks("글", "글", make([]mark, entryMaxMarks+1)); err == nil {
		t.Fatal("서식이 너무 많으면 막아야 한다")
	}
}

func TestCleanColor(t *testing.T) {
	if got, err := cleanColor(" #A1B2C3 "); err != nil || *got != "#a1b2c3" {
		t.Fatalf("got %v, %v", got, err)
	}
	if got, err := cleanColor(""); err != nil || got != nil {
		t.Fatalf("빈 문자열은 기본 색이어야 한다: %v, %v", got, err)
	}
	if _, err := cleanColor("red"); err == nil {
		t.Fatal("#rrggbb가 아니면 막아야 한다")
	}
}

func TestCheckStartedOn(t *testing.T) {
	today := mustDay(t, "2026-11-30")
	cases := []struct {
		startedOn string
		ok        bool
	}{
		{"2026-11-30", true},
		{"2024-02-29", true},
		{"1976-11-30", true},
		{"1976-11-29", false},
		{"2026-12-01", false},
	}
	for _, c := range cases {
		if err := checkStartedOn(mustDay(t, c.startedOn), today); (err == nil) != c.ok {
			t.Errorf("%s: err=%v, want ok=%v", c.startedOn, err, c.ok)
		}
	}
}

func TestDayChanged(t *testing.T) {
	today := mustDay(t, "2026-12-01")
	cases := []struct {
		client  string
		changed bool
		bad     bool
	}{
		{"", false, false},
		{"2026-12-01", false, false},
		{"2026-11-30", true, false},
		{"12/01", false, true},
	}
	for _, c := range cases {
		changed, err := dayChanged(c.client, today)
		if changed != c.changed || (err != nil) != c.bad {
			t.Errorf("%q: changed=%v err=%v", c.client, changed, err)
		}
	}
}

func TestCanAddPhotoAfterMidnight(t *testing.T) {
	created := time.Date(2026, 11, 30, 23, 58, 0, 0, kst)
	if !canAddPhoto(created, time.Date(2026, 11, 30, 23, 59, 0, 0, kst)) {
		t.Fatal("쓴 날에는 더할 수 있다")
	}
	if !canAddPhoto(created, created.Add(photoGraceAfterCreate)) {
		t.Fatal("자정이 지나도 만든 지 10분 안이면 더할 수 있다")
	}
	if canAddPhoto(created, created.Add(photoGraceAfterCreate+time.Second)) {
		t.Fatal("10분이 지나 날짜가 바뀌었으면 막는다")
	}
	// 이용권으로 지난 날짜에 쓴 글도 기준은 글을 만든 때다.
	if canAddPhoto(time.Date(2026, 11, 29, 12, 0, 0, 0, kst), time.Date(2026, 11, 30, 0, 5, 0, 0, kst)) {
		t.Fatal("전날 한낮에 만든 글은 막는다")
	}
}
