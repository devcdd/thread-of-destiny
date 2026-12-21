package diary

import (
	"testing"
	"time"

	"thread-of-destiny/server/internal/core"
)

func TestEntryNoteBody(t *testing.T) {
	today := time.Date(2026, 11, 30, 0, 0, 0, 0, time.UTC)
	if got := entryNoteBody(today, today); got != "오늘의 끄적끄적을 남겼어요" {
		t.Fatal(got)
	}
	if got := entryNoteBody(today.AddDate(0, 0, -3), today); got != "11월 27일 끄적끄적을 남겼어요" {
		t.Fatal(got)
	}
}

func TestLikeAndDiaryPush(t *testing.T) {
	if got := likeMessage("민지", 12); got != "민지님이 하트를 12개 보냈어요" {
		t.Fatalf("하트 문구: %s", got)
	}
	d, _ := core.ParseDay("2026-12-01")
	if got := diaryPath(d, "partner"); got != "/?day=2026-12-01&side=partner" {
		t.Fatalf("끄적끄적 주소: %s", got)
	}
	if got := commentPath(d, "mine", "c1"); got != "/?day=2026-12-01&side=mine&comment=c1" {
		t.Fatalf("댓글 알림 주소: %s", got)
	}
	if got := answersPath(d); got != "/?day=2026-12-01&side=partner&answers=1" {
		t.Fatalf("답 알림 주소: %s", got)
	}
	if _, err := core.CleanPushKinds([]string{"answer", "like"}); err != nil {
		t.Fatalf("새 알림 종류를 끌 수 있어야 한다: %v", err)
	}
}

func TestCommentSide(t *testing.T) {
	if got := commentSide("partner-id", "me"); got != "mine" {
		t.Fatalf("상대 글에 단 댓글은 받는 사람(글 주인)에게 mine이다: %s", got)
	}
	if got := commentSide("me", "me"); got != "partner" {
		t.Fatalf("내 글에 단 댓글은 받는 사람에게 partner다: %s", got)
	}
}
