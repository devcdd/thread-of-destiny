const LEAD = 20;

const indexIn = (text: string, q: string, from = 0) => text.toLowerCase().indexOf(q.toLowerCase(), from);

export const hasMatch = (text: string, q: string) => indexIn(text, q) >= 0;

/** 긴 글에서 찾은 곳이 목록에 보이게 그 조금 앞부터 자른다 */
export const snippetOf = (text: string, q: string) => {
  const at = indexIn(text, q);
  return at > LEAD * 2 ? `…${text.slice(at - LEAD)}` : text;
};

/** 찾은 말을 굵게 칠하려고 나눈다 */
export const markMatches = (text: string, q: string) => {
  const parts: { text: string; isMatch: boolean }[] = [];
  let from = 0;
  while (q) {
    const at = indexIn(text, q, from);
    if (at < 0) break;
    if (at > from) parts.push({ text: text.slice(from, at), isMatch: false });
    from = at + q.length;
    parts.push({ text: text.slice(at, from), isMatch: true });
  }
  if (from < text.length) parts.push({ text: text.slice(from), isMatch: false });
  return parts;
};
