const URL_PATTERN = /https?:\/\/[^\s<>]+/gi;
const HAS_HOST = /^https?:\/\/[^/]/i;
const TRAILING_MARKS = /[.,!?;:'"’”…]+$/;

/** 문장 끝의 부호와 주소를 감싼 괄호는 주소에서 뺀다 */
const trimUrl = (raw: string) => {
  const url = raw.replace(TRAILING_MARKS, "");
  return url.endsWith(")") && !url.includes("(") ? url.slice(0, -1).replace(TRAILING_MARKS, "") : url;
};

/** 대화 글을 주소(href)와 그 밖의 글로 나눈다. http와 https 주소만 눌러서 연다 */
export const messagePartsOf = (body: string) => {
  const parts: { text: string; href?: string }[] = [];
  let end = 0;
  for (const match of body.matchAll(URL_PATTERN)) {
    const url = trimUrl(match[0]);
    if (!HAS_HOST.test(url)) continue;
    if (match.index > end) parts.push({ text: body.slice(end, match.index) });
    parts.push({ text: url, href: url });
    end = match.index + url.length;
  }
  if (end < body.length) parts.push({ text: body.slice(end) });
  return parts;
};
