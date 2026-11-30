package main

import (
	"bufio"
	"strings"
	"testing"
)

func TestParseDotEnv(t *testing.T) {
	got := parseDotEnv(bufio.NewScanner(strings.NewReader(`
# 주석
ADDR=:8080
export JWT_SECRET="a b=c"
EMPTY=
QUOTED='x'
broken line
`)))
	want := map[string]string{"ADDR": ":8080", "JWT_SECRET": "a b=c", "EMPTY": "", "QUOTED": "x"}
	if len(got) != len(want) {
		t.Fatalf("got %v", got)
	}
	for k, v := range want {
		if got[k] != v {
			t.Errorf("%s = %q, want %q", k, got[k], v)
		}
	}
}
