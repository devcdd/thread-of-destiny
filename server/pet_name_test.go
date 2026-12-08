package main

import "testing"

func TestCleanPetName(t *testing.T) {
	cases := []struct {
		in, want string
		ok       bool
	}{
		{"  몽실이 ", "몽실이", true},
		{"열글자까지되는이름", "열글자까지되는이름", true},
		{"열한글자는너무긴이름이", "", false},
		{"   ", "", false},
		{"줄\n바꿈", "", false},
	}
	for _, c := range cases {
		got, err := cleanPetName(c.in)
		if (err == nil) != c.ok || got != c.want {
			t.Errorf("cleanPetName(%q) = %q, %v", c.in, got, err)
		}
	}
}

func TestRenamePriceOf(t *testing.T) {
	if got := renamePriceOf(0); got != 0 {
		t.Fatalf("처음 한 번은 무료여야 합니다: %d", got)
	}
	if got := renamePriceOf(1); got != petRenamePrice {
		t.Fatalf("두 번째부터는 %d 실타래여야 합니다: %d", petRenamePrice, got)
	}
}
