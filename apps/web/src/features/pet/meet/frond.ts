type TPoint = readonly [x: number, y: number];

/**
 * 야자와 고사리의 깃털 모양 잎 하나. 잎줄기(from, bend, to를 지나는 곡선)를 따라 작은 잎을 양쪽에 단다.
 * 겹친 조각이 서로 지우지 않게 모두 같은 방향으로 돌려 그린다
 */
export const frondPath = (from: TPoint, bend: TPoint, to: TPoint, width: number, count = 11) => {
  const at = (t: number): TPoint => [(1 - t) ** 2 * from[0] + 2 * (1 - t) * t * bend[0] + t * t * to[0], (1 - t) ** 2 * from[1] + 2 * (1 - t) * t * bend[1] + t * t * to[1]];
  const aim = (t: number) => Math.atan2((1 - t) * (bend[1] - from[1]) + t * (to[1] - bend[1]), (1 - t) * (bend[0] - from[0]) + t * (to[0] - bend[0]));
  const spot = (x: number, y: number) => `${x.toFixed(1)} ${y.toFixed(1)}`;
  const half = Math.hypot(to[0] - from[0], to[1] - from[1]) / count / 1.7;
  const leaves = Array.from({ length: count }, (_, index) => {
    const t = 0.1 + (index / (count - 1)) * 0.86;
    const [x, y] = at(t);
    const along = aim(t);
    const reach = width * Math.sin(Math.PI * (0.16 + t * 0.78)) ** 0.8;
    return [-1, 1].map(side => {
      const turn = along + side * (1.15 - t * 0.62);
      // 잎 끝은 제 무게로 조금 처진다.
      const [tipX, tipY] = [x + Math.cos(turn) * reach, y + Math.sin(turn) * reach + reach * 0.2];
      const [midX, midY] = [x + Math.cos(turn) * reach * 0.5, y + Math.sin(turn) * reach * 0.5];
      const [ox, oy] = [Math.cos(turn + Math.PI / 2) * half, Math.sin(turn + Math.PI / 2) * half];
      return `M${spot(x - ox * 0.6, y - oy * 0.6)} Q${spot(midX - ox, midY - oy)} ${spot(tipX, tipY)} Q${spot(midX + ox, midY + oy)} ${spot(x + ox * 0.6, y + oy * 0.6)} Z`;
    });
  });
  const [px, py] = [Math.cos(aim(0) + Math.PI / 2) * 3, Math.sin(aim(0) + Math.PI / 2) * 3];
  const stem = `M${spot(from[0] - px, from[1] - py)} Q${spot(bend[0] - px * 0.7, bend[1] - py * 0.7)} ${spot(to[0], to[1])} Q${spot(bend[0] + px * 0.7, bend[1] + py * 0.7)} ${spot(from[0] + px, from[1] + py)} Z`;
  return [stem, ...leaves.flat()].join(" ");
};
