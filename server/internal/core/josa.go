package core

import "unicode"

// 숫자를 읽는 소리. 이름이 숫자로 끝나면 이 글자의 받침을 본다.
var digitSounds = [...]rune{'영', '일', '이', '삼', '사', '오', '육', '칠', '팔', '구'}

// 한글 받침 번호 가운데 ㄹ. "로"는 받침이 없을 때처럼 ㄹ 뒤에도 그대로 붙는다.
const finalRieul = 8

// Josa는 word의 받침에 맞는 조사를 골라 붙인다. Josa("서연", "이", "가")는 "서연이"다. 웹 shared/lib/josa.ts와 같은 규칙이다.
func Josa(word, withFinal, withoutFinal string) string {
	if finalOf(word) == 0 {
		return word + withoutFinal
	}
	return word + withFinal
}

// JosaRo는 word의 받침에 맞는 "으로"나 "로"를 붙인다.
func JosaRo(word string) string {
	if final := finalOf(word); final == 0 || final == finalRieul {
		return word + "로"
	}
	return word + "으로"
}

// finalOf는 word 마지막 글자의 받침 번호다. 따옴표나 이모지로 끝나면 그 앞 글자를 본다. 받침이 없거나 한글과 숫자가 아니면 0이다.
func finalOf(word string) rune {
	runes := []rune(word)
	last := len(runes) - 1
	for last > 0 && !unicode.IsLetter(runes[last]) && !unicode.IsDigit(runes[last]) {
		last--
	}
	if last < 0 {
		return 0
	}
	r := runes[last]
	if r >= '0' && r <= '9' {
		r = digitSounds[r-'0']
	}
	if r < '가' || r > '힣' {
		return 0
	}
	return (r - '가') % 28
}
