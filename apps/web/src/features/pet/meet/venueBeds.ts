import { scatter } from "./venuePieces";

/** 공원 꽃밭. 한 송이씩 캐릭터와 앞뒤를 가려서, 꽃 사이로 들어가면 꽃에 발이 묻힌다 */
export const FLOWER_BED = scatter(26, 5, { left: 196, right: 444, top: 652, bottom: 748 }, (x, y) => ((x - 320) / 124) ** 2 + ((y - 700) / 48) ** 2 < 1);
export const bloomScale = (roll: number) => 0.85 + roll * 0.4;
export const SUNFLOWERS = scatter(20, 9, { left: 206, right: 454, top: 668, bottom: 764 }, (x, y) => ((x - 330) / 124) ** 2 + ((y - 716) / 48) ** 2 < 1);
export const sunflowerScale = (roll: number) => 0.8 + roll * 0.35;

interface IBloomSpot {
  x: number;
  y: number;
  roll: number;
  /** 밭에서 몇 번째 꽃인지 */
  index: number;
}

/** 다가가서 볼 꽃. 앞줄에서 큰 것을 골라야 다른 꽃에 가리지 않고 손이 닿는다. 잇달아 볼 때 옆으로 옮겨 가게 왼쪽과 오른쪽을 번갈아 놓는다 */
const picksOf = (bed: readonly { x: number; y: number; roll: number }[], from: number, to: number): IBloomSpot[] => {
  const front = bed.map((each, index) => ({ ...each, index })).filter(({ y }) => y > from && y < to).sort((a, b) => b.roll - a.roll).slice(0, 6).sort((a, b) => a.x - b.x);
  return [0, 3, 1, 4, 2, 5].flatMap(at => front[at] ?? []);
};
export const FLOWER_PICKS = picksOf(FLOWER_BED, 692, 728);
export const SUNFLOWER_PICKS = picksOf(SUNFLOWERS, 736, 770);
export const pickAt = (picks: readonly IBloomSpot[], value: number) => picks[((Math.round(value) % picks.length) + picks.length) % picks.length]!;

/** 꽃 가게 양옆에 놓인 양동이. 놀 것의 가운데에서 잰 x와 꽃대를 쥐는 높이다 */
export const BOUQUET_BUCKETS = [-108, 110] as const;
export const BOUQUET_STEM = 58;
