package core_test

import (
	"context"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"thread-of-destiny/server/internal/core"
	"thread-of-destiny/server/internal/httpx"
	"thread-of-destiny/server/internal/testutil"
)

const installationID = "dVn3-kQ_T0mXy8aZbC1dEf"

func TestPutDeviceTokenFromAndroid(t *testing.T) {
	a := testutil.NewDBApp(t)
	me, partner := testutil.NewTestCouple(t, a)
	ctx := context.Background()

	put := func(body string) int {
		req := httptest.NewRequest(http.MethodPut, "/api/me/device-token", strings.NewReader(body))
		rec := httptest.NewRecorder()
		httpx.Handler(a.HandlePutDeviceToken).ServeHTTP(rec, req.WithContext(context.WithValue(req.Context(), core.CtxKey{}, partner)))
		return rec.Code
	}
	if code := put(`{"token":"` + installationID + `","environment":"production"}`); code != http.StatusBadRequest {
		t.Fatalf("설치 ID를 APNs 토큰으로 받으면 안 된다: %d", code)
	}
	if code := put(`{"token":"` + installationID + `","environment":"fcm"}`); code != http.StatusNoContent {
		t.Fatalf("code = %d", code)
	}
	accepted, delivered, err := a.PokePartner(ctx, me, 1)
	if err != nil || !accepted || delivered {
		t.Fatalf("FCM 키가 없으면 Android 기기에 보냈다고 하지 않는다: %v %v %v", accepted, delivered, err)
	}
}

// 운영 DB에는 fcm이 없던 때의 제약이 걸려 있다.
func TestSchemaWidensDeviceTokenEnvironment(t *testing.T) {
	a := testutil.NewDBApp(t)
	u := testutil.NewTestUser(t, a)
	ctx := context.Background()
	if _, err := a.DB.Exec(ctx, `alter table device_tokens drop constraint device_tokens_environment_check;
		alter table device_tokens add constraint device_tokens_environment_check check (environment in ('production', 'sandbox'))`); err != nil {
		t.Fatal(err)
	}
	if _, err := a.DB.Exec(ctx, core.SchemaSQL); err != nil {
		t.Fatal(err)
	}
	if _, err := a.DB.Exec(ctx, `insert into device_tokens (token, user_id, environment) values ($1, $2, 'fcm')`, installationID, u.ID); err != nil {
		t.Fatalf("이미 만든 DB도 fcm을 받아야 한다: %v", err)
	}
}
