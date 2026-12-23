/** 지우기 전에 묻는 창에 적을 말. 지금 들어 있어서 함께 지워지는 것만 lost에 이름으로 넘긴다 */
export const removalText = (lost: (string | false)[]) => {
  const names = lost.filter(Boolean).join(", ");
  return names === "" ? "지우면 되돌릴 수 없어요." : `${names}도 함께 지워지고 되돌릴 수 없어요.`;
};
