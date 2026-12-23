// 이름 뒤 조사를 받침에 맞춰 고른다. 한글이 아니면 받침이 없는 것으로 본다.
const hasFinalConsonant = (word: string) => {
  const code = word.charCodeAt(word.length - 1);
  if (Number.isNaN(code) || code < 0xac00 || code > 0xd7a3) return false;
  return (code - 0xac00) % 28 !== 0;
};

const RIEUL = 8;

const hasRoFinal = (char: string) => {
  // 영, 삼, 육으로 읽는 숫자만 받침이 있다. 일, 칠, 팔은 받침이 ㄹ이라 "로"를 붙인다.
  if (["0", "3", "6"].includes(char)) return true;
  if (char < "가" || char > "힣") return false;
  const final = (char.charCodeAt(0) - 0xac00) % 28;
  return final !== 0 && final !== RIEUL;
};

/** 받침에 맞는 "으로"나 "로"를 붙인다. 이모지나 문장 부호로 끝나면 그 앞 글자를 본다. 알림을 쓰는 서버의 withRo와 같은 규칙이다 */
export const josaRo = (word: string) => {
  const last = [...word].findLast(char => /[\p{L}\p{Nd}]/u.test(char)) ?? "";
  return word + (hasRoFinal(last) ? "으로" : "로");
};

/** josa("서연", "이", "가") → "서연이" */
export const josa = (word: string, withFinal: string, withoutFinal: string) =>
  word + (hasFinalConsonant(word) ? withFinal : withoutFinal);

/** 이름을 따옴표로 묶고 그 뒤에 조사를 붙인다. quotedJosa("마라탕", "을", "를") → "“마라탕”을" */
export const quotedJosa = (word: string, withFinal: string, withoutFinal: string) =>
  `“${word}”${josa(word, withFinal, withoutFinal).slice(word.length)}`;
