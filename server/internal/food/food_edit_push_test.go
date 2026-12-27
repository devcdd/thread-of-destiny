package food

import (
	"bytes"
	"context"
	"net/http"
	"net/http/httptest"
	"testing"

	"thread-of-destiny/server/internal/core"
)

func TestFoodPushTellsEdits(t *testing.T) {
	c := newPushCouple(t)
	c.a.Cfg.PhotoDir = t.TempDir()
	put := func(id, body string) {
		t.Helper()
		if code, _ := sendDay(t, c.a.HandleUpdateFood, c.me, http.MethodPut, id, "", body); code != http.StatusOK {
			t.Fatalf("수정: %d", code)
		}
	}
	want := func(why string, notes ...string) {
		t.Helper()
		for i := range notes {
			notes[i] = " " + notes[i]
		}
		c.want(why, notes...)
	}
	sushi, ramen := c.food("초밥", "2026-05-06"), c.food("라멘")

	put(sushi, `{"name":"초밥","memo":"","eatenDays":["2026-05-06"]}`)
	want("그대로 저장하면 알리지 않는다")

	put(sushi, `{"name":"초밥","memo":"연어 많이","eatenDays":["2026-05-06"]}`)
	put(sushi, `{"name":"초밥","memo":"","eatenDays":["2026-05-06"]}`)
	want("고쳤다가 되돌리면 알리지 않는다")

	put(sushi, `{"name":"연어 초밥","memo":"연어 많이","eatenDays":["2026-05-05"]}`)
	want("바뀐 항목을 알린다", "음식을 수정했어요: 연어 초밥 (이름, 먹은 날, 메모)")

	put(sushi, `{"name":"연어 초밥","memo":"또 가기","eatenDays":["2026-05-05"]}`)
	put(ramen, `{"name":"라멘","memo":"돈코츠"}`)
	want("여럿을 고치면 하나로 모은다", "음식 2개를 수정했어요: 라멘 외 1개")

	put(ramen, `{"name":"라멘","memo":"쇼유","eatenDays":["2026-05-06"]}`)
	want("고치면서 처음 먹은 날을 적으면 채운 것만 알린다", "한 칸을 채웠어요: 라멘")

	photo := func() {
		t.Helper()
		r := httptest.NewRequest(http.MethodPost, "/", bytes.NewReader(testJPEG(t)))
		r.SetPathValue("id", ramen)
		if err := c.a.HandlePutFoodPhoto(httptest.NewRecorder(), r.WithContext(context.WithValue(r.Context(), core.CtxKey{}, c.me))); err != nil {
			t.Fatal(err)
		}
	}
	photo()
	c.want("없던 사진을 넣으면 사진을 남겼다고 알린다", "에 사진을 남겼어요: 라멘")
	photo()
	want("있던 사진을 바꾸면 수정했다고 알린다", "음식을 수정했어요: 라멘 (사진)")
}

// 버킷리스트 알림이 먹은 것을 대신 전하는 음식도, 나중에 고친 것은 알린다.
func TestFoodPushTellsEditOfLinkedFood(t *testing.T) {
	c := newPushCouple(t)
	id := c.food("초밥")
	if _, err := c.a.DB.Exec(context.Background(), `insert into bucket_items (couple_id, author_id, title, categories, food_id, done_by, done_at)
		values ($1, $2, '초밥 먹기', '{eat}', $3, $2, '2026-05-06T12:00:00+09:00')`, c.me.CoupleID, c.me.ID, id); err != nil {
		t.Fatal(err)
	}
	memo := func(memo string) {
		t.Helper()
		sendDay(t, c.a.HandleUpdateFood, c.me, http.MethodPut, id, "", `{"name":"초밥","memo":"`+memo+`","eatenDays":["2026-05-06"]}`)
	}
	c.eat(id, "2026-05-06")
	memo("맛있다")
	c.want("체크하면서 적은 메모는 따로 알리지 않는다")
	memo("또 가자")
	c.want("나중에 고친 메모는 알린다", " 음식을 수정했어요: 초밥 (메모)")
}

func TestFoodPushTellsUndoneAndRemoved(t *testing.T) {
	c := newPushCouple(t)
	clearDays := func(id, days string) {
		t.Helper()
		if code, _ := sendDay(t, c.a.HandleSetFoodEaten, c.me, http.MethodPut, id, "", `{"eaten":false,"days":[`+days+`]}`); code != http.StatusOK {
			t.Fatalf("체크 풀기: %d", code)
		}
	}
	remove := func(id string) {
		t.Helper()
		r := httptest.NewRequest(http.MethodDelete, "/", nil)
		r.SetPathValue("id", id)
		if err := c.a.HandleDeleteFood(httptest.NewRecorder(), r.WithContext(context.WithValue(r.Context(), core.CtxKey{}, c.me))); err != nil {
			t.Fatal(err)
		}
	}
	sushi, ramen := c.food("초밥", "2026-05-06"), c.food("라멘")

	c.eat(ramen, "2026-05-06")
	clearDays(ramen, `"2026-05-06"`)
	c.want("체크했다가 바로 풀면 알리지 않는다")

	clearDays(sushi, `"2026-05-06"`)
	c.want("체크를 풀면 알린다", "에서 먹은 음식의 체크를 풀었어요: 초밥")

	sendDay(t, c.a.HandleUpdateFood, c.me, http.MethodPut, sushi, "", `{"name":"연어 초밥","memo":""}`)
	remove(sushi)
	c.want("고치고 지우면 상대가 알던 이름으로 지운 것만 알린다", "에서 음식을 지웠어요: 초밥")

	_, mine := sendDay(t, c.a.HandleCreateFood, c.me, http.MethodPost, "", "", `{"name":"카레","memo":""}`)
	remove(mine.ID)
	c.want("추가하고 바로 지우면 알리지 않는다")
}
