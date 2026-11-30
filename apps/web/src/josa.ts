// 이름 뒤 조사를 받침에 맞춰 고른다. 한글이 아니면 받침이 없는 것으로 본다.
const hasFinalConsonant = (word: string) => {
  const code = word.charCodeAt(word.length - 1);
  if (Number.isNaN(code) || code < 0xac00 || code > 0xd7a3) return false;
  return (code - 0xac00) % 28 !== 0;
};

/** josa("서연", "이", "가") → "서연이" */
export const josa = (word: string, withFinal: string, withoutFinal: string) =>
  word + (hasFinalConsonant(word) ? withFinal : withoutFinal);
