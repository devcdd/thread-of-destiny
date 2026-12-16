/**
 * 돌려 놓은 각도 previous에서 next(0~360도)로 가장 짧게 도는 각도. 359도에서 1도로 바뀌면 361도를 돌려줘서
 * CSS transition이 거꾸로 한 바퀴 돌지 않는다. previous가 없으면 next 그대로다
 */
export const continueHeading = (previous: number | undefined, next: number) => {
  if (previous === undefined) return next;
  const turn = ((((next - previous) % 360) + 540) % 360) - 180;
  return previous + turn;
};
