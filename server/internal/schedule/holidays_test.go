package schedule

import (
	"context"
	"net/http"
	"net/http/httptest"
	"reflect"
	"strings"
	"testing"
	"time"

	"thread-of-destiny/server/internal/core"
)

func TestParseHolidays(t *testing.T) {
	cases := []struct {
		name string
		body string
		want []holiday
	}{
		{
			name: "여러 개",
			body: `{"response":{"header":{"resultCode":"00","resultMsg":"NORMAL SERVICE."},"body":{"items":{"item":[
				{"dateKind":"01","dateName":"1월1일","isHoliday":"Y","locdate":20261225,"seq":1},
				{"dateKind":"01","dateName":"기독탄신일","isHoliday":"Y","locdate":20261225,"seq":1},
				{"dateKind":"01","dateName":"대체공휴일(기독탄신일)","isHoliday":"Y","locdate":20271227,"seq":1},
				{"dateKind":"01","dateName":"쉬지 않는 날","isHoliday":"N","locdate":20261226,"seq":1}
			]},"numOfRows":100,"pageNo":1,"totalCount":3}}}`,
			want: []holiday{{Day: "2026-12-25", Name: "신정"}, {Day: "2026-12-25", Name: "크리스마스"}, {Day: "2027-12-27", Name: "대체공휴일(크리스마스)"}},
		},
		{
			name: "하나면 객체로 온다",
			body: `{"response":{"header":{"resultCode":"00","resultMsg":"NORMAL SERVICE."},"body":{"items":{"item":{"dateName":"대체공휴일","isHoliday":"Y","locdate":20261005}},"totalCount":1}}}`,
			want: []holiday{{Day: "2026-10-05", Name: "대체공휴일"}},
		},
		{
			name: "없으면 빈 문자열로 온다",
			body: `{"response":{"header":{"resultCode":"00","resultMsg":"NORMAL SERVICE."},"body":{"items":"","totalCount":0}}}`,
			want: []holiday{},
		},
	}
	for _, c := range cases {
		t.Run(c.name, func(t *testing.T) {
			got, err := parseSpecialDays(http.StatusOK, []byte(c.body), true)
			if err != nil {
				t.Fatal(err)
			}
			if !reflect.DeepEqual(got, c.want) {
				t.Fatalf("got %+v, want %+v", got, c.want)
			}
		})
	}
}

func TestParseHolidaysErrors(t *testing.T) {
	xml := `<OpenAPI_ServiceResponse><cmmMsgHeader><errMsg>SERVICE ERROR</errMsg><returnAuthMsg>SERVICE_KEY_IS_NOT_REGISTERED_ERROR</returnAuthMsg></cmmMsgHeader></OpenAPI_ServiceResponse>`
	if _, err := parseSpecialDays(http.StatusOK, []byte(xml), true); err == nil || !strings.Contains(err.Error(), "SERVICE_KEY_IS_NOT_REGISTERED_ERROR") {
		t.Fatalf("XML 오류의 메시지를 꺼내야 하는데 %v", err)
	}
	failed := `{"response":{"header":{"resultCode":"22","resultMsg":"LIMITED NUMBER OF SERVICE REQUESTS EXCEEDS ERROR."}}}`
	if _, err := parseSpecialDays(http.StatusOK, []byte(failed), true); err == nil || !strings.Contains(err.Error(), "22") {
		t.Fatalf("결과 코드가 00이 아니면 오류여야 하는데 %v", err)
	}
}

func TestFetchHolidaysDecodesEncodedKey(t *testing.T) {
	var gotKey string
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		gotKey = r.URL.Query().Get("ServiceKey")
		w.Write([]byte(`{"response":{"header":{"resultCode":"00"},"body":{"items":""}}}`))
	}))
	defer srv.Close()
	for _, key := range []string{"ab+c/d==", "ab%2Bc%2Fd%3D%3D"} {
		a := &Service{App: &core.App{Cfg: core.Config{HolidayAPIKey: key}, HTTPClient: srv.Client()}, holidayAPIBase: srv.URL}
		if _, err := a.fetchSpecialDays(context.Background(), "getRestDeInfo", 2026, true); err != nil {
			t.Fatal(err)
		}
		if gotKey != "ab+c/d==" {
			t.Fatalf("%q를 넣으면 API가 ab+c/d==를 받아야 하는데 %q", key, gotKey)
		}
	}
}

func TestRefreshHolidaysKeepsYearWhenEmpty(t *testing.T) {
	a := newDBApp(t)
	ctx := context.Background()
	responses := map[string]string{
		"2025": `{"response":{"header":{"resultCode":"00"},"body":{"items":{"item":{"dateName":"기독탄신일","isHoliday":"Y","locdate":20251225}}}}}`,
		"2026": `{"response":{"header":{"resultCode":"00"},"body":{"items":{"item":[{"dateName":"어린이날","isHoliday":"Y","locdate":20260505},{"dateName":"기독탄신일","isHoliday":"Y","locdate":20261225}]}}}}`,
		"2027": `{"response":{"header":{"resultCode":"00"},"body":{"items":""}}}`,
	}
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Write([]byte(responses[r.URL.Query().Get("solYear")]))
	}))
	defer srv.Close()
	a.Cfg.HolidayAPIKey = "KEY"
	a.HTTPClient = srv.Client()
	a.holidayAPIBase = srv.URL
	a.Now = func() time.Time { return time.Date(2026, 12, 11, 12, 0, 0, 0, core.KST) }

	if _, err := a.DB.Exec(ctx, `insert into holidays (day, name) values ('2026-01-01', '지워질 날'), ('2027-01-01', '신정')`); err != nil {
		t.Fatal(err)
	}
	if err := a.RefreshHolidays(ctx); err != nil {
		t.Fatal(err)
	}
	got, err := a.holidaysBetween(ctx, time.Date(2025, 1, 1, 0, 0, 0, 0, time.UTC), time.Date(2027, 12, 31, 0, 0, 0, 0, time.UTC))
	if err != nil {
		t.Fatal(err)
	}
	want := []holiday{
		{Day: "2025-12-25", Name: "크리스마스"},
		{Day: "2026-05-05", Name: "어린이날"},
		{Day: "2026-12-25", Name: "크리스마스"},
		{Day: "2027-01-01", Name: "신정"},
	}
	if !reflect.DeepEqual(got, want) {
		t.Fatalf("got %+v, want %+v", got, want)
	}
}
