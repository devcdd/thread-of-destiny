const EMPTY = "var(--color-line)";

/** 실 양 끝의 색. 한 사람만 썼으면 실 전체를 그 사람 색으로, 둘 다 썼으면 두 색을 잇는다 */
export const threadStops = (left: string, right: string, written: { left: boolean; right: boolean }) => {
  if (written.left && written.right) return [left, right] as const;
  if (written.left) return [left, left] as const;
  if (written.right) return [right, right] as const;
  return [EMPTY, EMPTY] as const;
};

/** 실의 색이 무엇을 뜻하는지 알리는 한 줄 */
export const threadNote = (written: { mine: boolean; partner: boolean }, partnerName: string) => {
  if (written.mine && written.partner) return "둘 다 써서 두 사람의 색이 이어졌어요";
  if (written.mine) return `${partnerName}도 쓰면 두 사람의 색이 이어져요`;
  if (written.partner) return "나도 쓰면 두 사람의 색이 이어져요";
  return "글을 쓰면 실이 쓴 사람의 색으로 물들어요";
};
