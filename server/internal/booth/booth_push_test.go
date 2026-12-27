package booth

import (
	"context"
	"net/http"
	"slices"
	"testing"
	"time"

	"thread-of-destiny/server/internal/core"
	"thread-of-destiny/server/internal/httpx"
	"thread-of-destiny/server/internal/ratelimit"
)

func TestSheetPushNote(t *testing.T) {
	from := core.User{Nickname: "연두"}
	if _, ok := sheetPushNote(from, nil); ok {
		t.Fatal("남은 네컷이 없으면 알리지 않는다")
	}
	note, _ := sheetPushNote(from, []string{"a"})
	if note.Kind != core.PushBooth || note.Title != "연두님이 네컷을 만들었어요" || note.Path != "/gifts/booth?sheet=a" {
		t.Fatalf("note = %+v", note)
	}
	if note, _ := sheetPushNote(from, []string{"a", "b"}); note.Title != "연두님이 네컷 2장을 만들었어요" || note.Path != "/gifts/booth?sheet=b" {
		t.Fatalf("여러 장이면 장수를 적고 마지막 것을 연다: %+v", note)
	}
	if !slices.Contains(core.PushKinds, core.PushBooth) {
		t.Fatal("pushKinds에 booth가 없습니다")
	}
}

func TestSendSheetPushSkipsReplacedSheets(t *testing.T) {
	a := newDBApp(t)
	a.Cfg.PhotoDir = t.TempDir()
	a.UploadLimiter = ratelimit.New(10, time.Minute)
	me, partner := newTestCouple(t, a)
	create := httpx.Handler(a.HandleCreateSheet)
	first := decode[Sheet](t, call(t, create, me, http.MethodPost, "/api/booth/sheets", sheetJPEG(t), ""))
	second := decode[Sheet](t, call(t, create, me, http.MethodPost, "/api/booth/sheets?replaces="+first.ID, sheetJPEG(t), ""))
	a.sheetPushes.Take(me.ID)

	a.sendSheetPush([]sheetPush{{from: me, id: first.ID}, {from: me, id: second.ID}})
	a.Notifying.Wait()
	var title, path string
	if err := a.DB.QueryRow(context.Background(), `select title, path from inbox_items where user_id = $1`, partner.ID).Scan(&title, &path); err != nil {
		t.Fatal(err)
	}
	if title != me.Nickname+"님이 네컷을 만들었어요" || path != "/gifts/booth?sheet="+second.ID {
		t.Fatalf("바꿔서 없어진 네컷은 알림에서 빼야 한다: %q %q", title, path)
	}
}
