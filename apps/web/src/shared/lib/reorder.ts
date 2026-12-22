export const moveItem = <T>(items: readonly T[], from: number, to: number): T[] => {
  const next = [...items];
  const [moved] = next.splice(from, 1);
  if (moved !== undefined) next.splice(to, 0, moved);
  return next;
};

/** keys 차례대로 늘어놓는다. keys에 없는 것은 원래 차례대로 뒤에 온다 */
export const sortByKeys = <T extends { key: string }>(items: readonly T[], keys: readonly string[]): T[] => {
  const rank = new Map(keys.map((key, index) => [key, index]));
  return [...items].sort((a, b) => (rank.get(a.key) ?? keys.length) - (rank.get(b.key) ?? keys.length));
};

/** from번째 칸을 offset(px)만큼 끌었을 때 들어갈 자리. step은 칸 하나의 폭과 사이 간격이다 */
export const dropIndexOf = (from: number, offset: number, step: number, count: number) =>
  Math.min(count - 1, Math.max(0, from + Math.round(offset / step)));

/** from번째 칸을 to로 끄는 동안 index번째 칸이 비켜 설 칸 수 */
export const shiftOf = (index: number, from: number, to: number) => {
  if (index > from && index <= to) return -1;
  if (index < from && index >= to) return 1;
  return 0;
};
