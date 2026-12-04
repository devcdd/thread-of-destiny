const EMPTY = "var(--color-line)";

/** 실 양 끝의 색. 한 사람만 썼으면 실 전체를 그 사람 색으로, 둘 다 썼으면 두 색을 잇는다 */
export const threadStops = (left: string, right: string, written: { left: boolean; right: boolean }) => {
  if (written.left && written.right) return [left, right] as const;
  if (written.left) return [left, left] as const;
  if (written.right) return [right, right] as const;
  return [EMPTY, EMPTY] as const;
};
