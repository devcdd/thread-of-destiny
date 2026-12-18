package account

import (
	"encoding/json"
	"strings"
	"testing"
	"time"

	"thread-of-destiny/server/internal/core"
)

// fakeRow는 core.ScanUser가 읽을 값을 차례로 넘겨준다.
type fakeRow []any

func (f fakeRow) Scan(dest ...any) error {
	for i, d := range dest {
		switch d := d.(type) {
		case *string:
			*d = f[i].(string)
		case **string:
			*d, _ = f[i].(*string)
		case **time.Time:
			*d, _ = f[i].(*time.Time)
		}
	}
	return nil
}

func TestScanUserPartnerLeftOn(t *testing.T) {
	left := time.Date(2026, 12, 1, 0, 0, 0, 0, time.UTC)
	u, err := core.ScanUser(fakeRow{"u1", "하나", (*string)(nil), (*string)(nil), (*string)(nil), (*time.Time)(nil), &left, (*time.Time)(nil), (*string)(nil), (*string)(nil)})
	if err != nil || u.PartnerLeftOn == nil || *u.PartnerLeftOn != "2026-12-01" {
		t.Fatalf("partnerLeftOn은 YYYY-MM-DD다: %+v %v", u, err)
	}
	u, _ = core.ScanUser(fakeRow{"u1", "하나", (*string)(nil), (*string)(nil), (*string)(nil), (*time.Time)(nil), (*time.Time)(nil), (*time.Time)(nil), (*string)(nil), (*string)(nil)})
	raw, _ := json.Marshal(u)
	if !strings.Contains(string(raw), `"partnerLeftOn":null`) {
		t.Fatalf("없으면 null로 보낸다: %s", raw)
	}
}
