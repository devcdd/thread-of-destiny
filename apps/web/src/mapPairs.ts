import type { ILatLng } from "./api";

// 같은 가게를 깃발로도 꽂고 먹도감에도 붙이면 카카오 좌표가 같거나 몇 m 차이다. 옆 가게까지 묶지 않을 만큼만 넉넉히 잡는다.
export const PAIR_METERS = 15;

/** 묶였을 때 두 동그라미를 좌표에서 비켜 놓는 거리(px). 깃발은 왼쪽 위 뒤에, 먹도감은 오른쪽 아래 앞에 겹친다 */
export const FLAG_PAIR_NUDGE = { x: -9, y: -5 } as const;
export const FOOD_PAIR_NUDGE = { x: 8, y: 3 } as const;
export type TNudge = { x: number; y: number };

export const metersBetween = (a: ILatLng, b: ILatLng) => {
  const toRad = Math.PI / 180;
  const dLat = (b.lat - a.lat) * toRad;
  const dLng = (b.lng - a.lng) * toRad * Math.cos(((a.lat + b.lat) / 2) * toRad);
  return 6_371_000 * Math.hypot(dLat, dLng);
};

/** 같은 자리에 있는 깃발과 먹도감을 하나씩 짝짓는다. 가까운 쌍부터 고르고, 이미 짝이 있으면 건너뛴다. 돌려주는 값은 깃발 id에서 먹도감 id로 가는 표다 */
export const pairFlagsWithFoods = (flags: readonly ({ id: string } & ILatLng)[], foods: readonly { id: string; place: ILatLng }[]) => {
  const candidates: { flagId: string; foodId: string; meters: number }[] = [];
  for (const flag of flags) {
    for (const food of foods) {
      const meters = metersBetween(flag, food.place);
      if (meters <= PAIR_METERS) candidates.push({ flagId: flag.id, foodId: food.id, meters });
    }
  }
  candidates.sort((a, b) => a.meters - b.meters);
  const pairs = new Map<string, string>();
  const pairedFoods = new Set<string>();
  for (const { flagId, foodId } of candidates) {
    if (pairs.has(flagId) || pairedFoods.has(foodId)) continue;
    pairs.set(flagId, foodId);
    pairedFoods.add(foodId);
  }
  return pairs;
};
