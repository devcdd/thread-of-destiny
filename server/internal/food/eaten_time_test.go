package food

import (
	"fmt"
	"net/http"
	"strings"
	"testing"
)

func timesOf(item FoodItem) string {
	marks := make([]string, len(item.EatenDays))
	for i, each := range item.EatenDays {
		marks[i] = each.Day[5:]
		if each.Time != nil {
			marks[i] += " " + *each.Time
		}
	}
	return strings.Join(marks, ", ")
}

func TestEatenTimes(t *testing.T) {
	a := newDBApp(t)
	me, _ := newTestCouple(t, a)
	_, food := sendDay(t, a.HandleCreateFood, me, http.MethodPost, "", "", `{"name":"마라탕","eatenDays":["2026-05-03","2026-05-01"],"eatenTimes":{"2026-05-03":"19:30"}}`)
	expect := func(item FoodItem, want, why string) {
		t.Helper()
		if got := timesOf(item); got != want {
			t.Fatalf("%s: %q, 원하는 것 %q", why, got, want)
		}
	}
	expect(food, "05-03 19:30, 05-01", "시각을 적은 날에만 시각이 남아야 한다")
	put := func(body string) FoodItem {
		t.Helper()
		code, item := sendDay(t, a.HandleUpdateFood, me, http.MethodPut, food.ID, "", body)
		if code != http.StatusOK {
			t.Fatalf("고치지 못했다: %d %s", code, body)
		}
		return item
	}
	expect(put(`{"name":"마라탕","eatenDays":["2026-05-03","2026-05-01"]}`), "05-03 19:30, 05-01", "예전 화면이 고치면 시각을 그대로 둬야 한다")
	expect(put(`{"name":"마라탕","eatenDays":["2026-05-03","2026-05-01"],"eatenTimes":{"2026-05-01":"12:00"}}`), "05-03, 05-01 12:00", "시각을 바꾸고 뺄 수 있어야 한다")
	if code, _ := sendDay(t, a.HandleUpdateFood, me, http.MethodPut, food.ID, "", `{"name":"마라탕","eatenDays":["2026-05-03"],"eatenTimes":{"2026-05-03":"25:00"}}`); code != http.StatusBadRequest {
		t.Fatalf("없는 시각을 받았다: %d", code)
	}

	_, added := sendDay(t, a.HandleAddFoodDay, me, http.MethodPost, food.ID, "", `{"day":"2026-05-04","time":"18:00"}`)
	expect(added, "05-04 18:00, 05-03, 05-01 12:00", "더한 날의 시각이 남아야 한다")
	_, again := sendDay(t, a.HandleAddFoodDay, me, http.MethodPost, food.ID, "", `{"day":"2026-05-04","time":"09:00"}`)
	expect(again, "05-04 18:00, 05-03, 05-01 12:00", "이미 적은 날은 그대로 둬야 한다")

	sendDay(t, a.HandleSetFoodEaten, me, http.MethodPut, food.ID, "", `{"eaten":false,"days":["2026-05-04","2026-05-03","2026-05-01"]}`)
	_, restored := sendDay(t, a.HandleSetFoodEaten, me, http.MethodPut, food.ID, "", fmt.Sprintf(`{"eaten":true,"restore":[{"day":"2026-05-04","time":"18:00","by":%q,"at":"2026-05-04T10:00:00Z"},{"day":"2026-05-01","time":null}]}`, me.ID))
	expect(restored, "05-04 18:00, 05-01", "되돌리면 시각도 돌아와야 한다")
}
