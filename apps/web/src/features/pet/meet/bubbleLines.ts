/**
 * 말풍선에 쓸 글을 폭에 맞춰 여러 줄로 나눈다. 띄어쓴 곳에서 나누고, 한 낱말이 폭보다 길면 글자에서 나눈다.
 * 마지막 줄에 한두 글자만 남지 않게, 줄 수가 늘지 않는 만큼 폭을 좁혀 줄 길이를 고르게 한다
 */
export const bubbleLinesOf = (text: string, widthOf: (text: string) => number, max: number): string[] => {
  const linesWithin = (limit: number) => {
    const lines: string[] = [];
    let line = "";
    for (const word of text.split(/\s+/).filter(Boolean)) {
      const joined = line ? `${line} ${word}` : word;
      if (widthOf(joined) <= limit) {
        line = joined;
        continue;
      }
      if (line) lines.push(line);
      line = "";
      for (const char of word) {
        if (line && widthOf(line + char) > limit) {
          lines.push(line);
          line = "";
        }
        line += char;
      }
    }
    return line ? [...lines, line] : lines;
  };
  const widest = linesWithin(max);
  if (widest.length < 2) return widest;
  let best = widest;
  for (let limit = max * 0.95; limit > max * 0.5; limit -= max * 0.05) {
    const lines = linesWithin(limit);
    if (lines.length > widest.length) break;
    best = lines;
  }
  return best;
};
