/** 빨랫줄에 거는 집게 9개의 왼쪽 위치(줄 폭의 %). 4, 6, 9번째 뒤를 조금 띄워 컷 수 묶음이 보이게 한다 */
export const PEGS = [0, 10.6, 21.2, 31.8, 45.2, 55.8, 69.2, 79.8, 90.4];

/** 집게에 건 사진 한 장의 폭(줄 폭의 %) */
export const PEG_WIDTH = 9.7;

/** 줄이 가운데로 처져서 집게도 그 곡선을 따라 내려온다. 돌려주는 값은 줄 맨 위에서 잰 px다 */
export const pegTopOf = (index: number) => {
  const t = ((PEGS[index] ?? 0) + PEG_WIDTH / 2) / 100;
  return 1 + 60 * t * (1 - t);
};

const centerOf = (index: number) => (PEGS[index] ?? 0) + PEG_WIDTH / 2;

/** 줄 폭의 x%에서 가장 가까운 집게. 끌어 옮길 자리는 사진이 걸린 집게(count장) 안에서만 고른다 */
export const nearestPeg = (x: number, count: number) => {
  let nearest = 0;
  for (let i = 1; i < Math.min(count, PEGS.length); i++) {
    if (Math.abs(centerOf(i) - x) < Math.abs(centerOf(nearest) - x)) nearest = i;
  }
  return nearest;
};

/** from번째를 빼서 to번째 자리에 끼운 새 배열. 범위를 벗어나면 그대로 둔다 */
export const moveItem = <T>(list: readonly T[], from: number, to: number): T[] => {
  if (from === to || from < 0 || to < 0 || from >= list.length || to >= list.length) return [...list];
  const next = [...list];
  const [item] = next.splice(from, 1);
  next.splice(to, 0, item as T);
  return next;
};
