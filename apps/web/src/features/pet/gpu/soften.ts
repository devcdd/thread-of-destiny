/** 흐리게 겹쳐 찍는 자리. 가운데 한 번과 두 겹의 고리다 */
const TAPS = [[0, 0], ...[6, 12].flatMap((count, ring) => Array.from({ length: count }, (_, i) => [Math.cos((i / count) * Math.PI * 2) * (ring + 1) * 0.5, Math.sin((i / count) * Math.PI * 2) * (ring + 1) * 0.5] as const))] as const;

/** 초점이 맞지 않은 듯 reach만큼 번지게 그린다. canvas의 blur 필터는 iOS가 몰라서 조금씩 어긋나게 겹쳐 찍는다. ctx는 비어 있어야 한다 */
export const drawSoftly = (ctx: CanvasRenderingContext2D, reach: number, draw: (x: number, y: number) => void) => {
  ctx.save();
  // 더하기로 겹쳐야 비치는 가장자리까지 고르게 평균이 난다.
  ctx.globalCompositeOperation = "lighter";
  ctx.globalAlpha = 1 / TAPS.length;
  for (const [x, y] of TAPS) draw(x * reach, y * reach);
  ctx.restore();
};
