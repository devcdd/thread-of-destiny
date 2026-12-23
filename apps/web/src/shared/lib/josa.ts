/** 숫자를 읽는 소리. 이름이 숫자로 끝나면 이 글자의 받침을 본다 */
const DIGIT_SOUNDS = "영일이삼사오육칠팔구";

/** 한글 받침 번호 가운데 ㄹ. "로"는 받침이 없을 때처럼 ㄹ 뒤에도 그대로 붙는다 */
const RIEUL = 8;

/** 마지막 글자의 받침 번호. 따옴표나 이모지로 끝나면 그 앞 글자를 본다. 받침이 없거나 한글과 숫자가 아니면 0이다. 알림을 쓰는 서버의 core.Josa와 같은 규칙이다 */
const finalOf = (word: string) => {
  const last = [...word].findLast(char => /[\p{L}\p{Nd}]/u.test(char)) ?? "";
  const sound = /[0-9]/.test(last) ? (DIGIT_SOUNDS[Number(last)] ?? "") : last;
  return /[가-힣]/.test(sound) ? (sound.charCodeAt(0) - 0xac00) % 28 : 0;
};

/** josa("서연", "이", "가") → "서연이" */
export const josa = (word: string, withFinal: string, withoutFinal: string) => word + (finalOf(word) === 0 ? withoutFinal : withFinal);

/** 이름을 따옴표로 묶고 그 뒤에 조사를 붙인다. quotedJosa("마라탕", "을", "를") → "“마라탕”을" */
export const quotedJosa = (word: string, withFinal: string, withoutFinal: string) => josa(`“${word}”`, withFinal, withoutFinal);

/** 받침에 맞는 "으로"나 "로"를 붙인다 */
export const josaRo = (word: string) => word + ([0, RIEUL].includes(finalOf(word)) ? "로" : "으로");
