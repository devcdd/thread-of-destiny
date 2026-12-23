package decide

import "unicode"

// withRo는 word 뒤에 받침에 맞는 "으로"나 "로"를 붙인다. 이모지나 문장 부호로 끝나면 그 앞 글자를 본다. 한글과 숫자가 아니면 받침이 없는 것으로 본다.
func withRo(word string) string {
	runes := []rune(word)
	last := len(runes) - 1
	for last > 0 && !unicode.IsLetter(runes[last]) && !unicode.IsDigit(runes[last]) {
		last--
	}
	if last >= 0 && hasRoFinal(runes[last]) {
		return word + "으로"
	}
	return word + "로"
}

func hasRoFinal(r rune) bool {
	// 영, 삼, 육으로 읽는 숫자만 받침이 있다. 일, 칠, 팔은 받침이 ㄹ이라 "로"를 붙인다.
	if r == '0' || r == '3' || r == '6' {
		return true
	}
	if r < '가' || r > '힣' {
		return false
	}
	const rieul = 8
	final := (r - '가') % 28
	return final != 0 && final != rieul
}
