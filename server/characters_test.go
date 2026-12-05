package main

import "testing"

func TestIsCharacterObject(t *testing.T) {
	cases := map[string]bool{
		`{"hair":["bowl","#3a312b"]}`: true,
		` {} `:                        true,
		`null`:                        false,
		`[]`:                          false,
		`"bowl"`:                      false,
		`{"hair":`:                    false,
		``:                            false,
	}
	for raw, want := range cases {
		if got := isCharacterObject([]byte(raw)); got != want {
			t.Errorf("isCharacterObject(%q) = %v, want %v", raw, got, want)
		}
	}
	big := make([]byte, characterMaxBytes+1)
	for i := range big {
		big[i] = ' '
	}
	big[0], big[1] = '{', '}'
	if !isCharacterObject(big) {
		t.Error("뒤쪽 공백은 잘라 내고 봐야 합니다")
	}
}
