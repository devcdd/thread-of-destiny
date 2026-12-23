/** text를 query와 맞는 토막과 아닌 토막으로 나눈다. 대소문자는 가리지 않는다. 이어 붙이면 text 그대로다 */
export const splitByQuery = (text: string, query: string) => {
  const parts: { text: string; isMatch: boolean }[] = [];
  const lowerText = text.toLowerCase();
  const lowerQuery = query.toLowerCase();
  let start = 0;
  // 소문자로 바꾸면 길이가 달라지는 글자가 있으면 자리가 어긋나서 칠하지 않는다.
  while (lowerQuery && lowerText.length === text.length) {
    const at = lowerText.indexOf(lowerQuery, start);
    if (at < 0) break;
    if (at > start) parts.push({ text: text.slice(start, at), isMatch: false });
    start = at + lowerQuery.length;
    parts.push({ text: text.slice(at, start), isMatch: true });
  }
  if (start < text.length) parts.push({ text: text.slice(start), isMatch: false });
  return parts;
};
