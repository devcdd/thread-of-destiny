package core

import "testing"

func TestJosa(t *testing.T) {
	for word, want := range map[string]string{
		"거북이":     "거북이가",
		"로켓":      "로켓이",
		"빛":       "빛이",
		"우사인 볼트":  "우사인 볼트가",
		"서연🌸":     "서연🌸이",
		"'놀러 가자'": "'놀러 가자'가",
		"방탈출 1":   "방탈출 1이",
		"듄 2":     "듄 2가",
		"Kim":     "Kim가",
		"🍕":       "🍕가",
		"":        "가",
	} {
		if got := Josa(word, "이", "가"); got != want {
			t.Errorf("Josa(%q) = %q, want %q", word, got, want)
		}
	}
}

func TestJosaRo(t *testing.T) {
	for word, want := range map[string]string{
		"홍대":        "홍대로",
		"대전":        "대전으로",
		"서울":        "서울로",
		"해돋이 보러 가기": "해돋이 보러 가기로",
		"집밥!":       "집밥!으로",
		"강릉 🌊":      "강릉 🌊으로",
		"24일":       "24일로",
		"10":        "10으로",
		"영화 8":      "영화 8로",
		"CGV":       "CGV로",
		"🍕":         "🍕로",
		"":          "로",
	} {
		if got := JosaRo(word); got != want {
			t.Errorf("JosaRo(%q) = %q, want %q", word, got, want)
		}
	}
}
