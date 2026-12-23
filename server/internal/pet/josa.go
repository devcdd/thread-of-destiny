package pet

import "unicode/utf8"

// finalOf는 word 마지막 글자의 받침 번호다. 받침이 없거나 한글이 아니면 0이다. 웹 shared/lib/josa.ts와 같은 규칙이다.
func finalOf(word string) rune {
	last, _ := utf8.DecodeLastRuneInString(word)
	if last < '가' || last > '힣' {
		return 0
	}
	return (last - '가') % 28
}

// objectOf는 word에 "을"이나 "를"을 붙인다.
func objectOf(word string) string {
	if finalOf(word) == 0 {
		return word + "를"
	}
	return word + "을"
}

// copulaOf는 word 뒤에 붙일 "이에요"나 "예요"다.
func copulaOf(word string) string {
	if finalOf(word) == 0 {
		return "예요"
	}
	return "이에요"
}
