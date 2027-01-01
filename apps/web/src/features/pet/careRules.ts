import type { IPet, TPetAction } from "./api";
import { GAUGES, type TGaugeKey } from "./gauges";

interface ICareRule {
  gauge: TGaugeKey;
  /** 한 번에 오르는 양 */
  gain: number;
  /** 다시 할 수 있을 때까지 걸리는 시간(초) */
  cooldown: number;
}

/** 돌보기마다 정해진 값. 서버 pets.go의 petStatsOf, petActions와 같다 */
export const CARE_RULES: Record<TPetAction, ICareRule> = {
  feed: { gauge: "fullness", gain: 100, cooldown: 30 * 60 },
  snack: { gauge: "fullness", gain: 12, cooldown: 10 * 60 },
  sleep: { gauge: "energy", gain: 100, cooldown: 2 * 60 * 60 },
  walk: { gauge: "happiness", gain: 25, cooldown: 60 * 60 },
  hug: { gauge: "happiness", gain: 20, cooldown: 0 },
  pat: { gauge: "happiness", gain: 1, cooldown: 0 },
  sing: { gauge: "happiness", gain: 15, cooldown: 5 * 60 },
  love: { gauge: "happiness", gain: 1, cooldown: 0 },
};

/** 지금 돌보면 실제로 오르는 양. 게이지는 100에서 멈춰서 거의 찼으면 정해진 값보다 적다 */
export const gainOf = (action: TPetAction, stats: IPet["stats"]) => {
  const { gauge, gain } = CARE_RULES[action];
  return Math.max(0, Math.min(gain, 100 - stats[gauge]));
};

/**
 * 서버가 준 남은 초(seconds)를 받은 시각(loadedAt)부터 세어 지금 남은 초를 돌려준다.
 * now는 1초마다 바뀌어서 돌본 직후에는 방금 받은 loadedAt보다 이르다. 그때 흐른 시간을 음수로 두면 기다릴 것이 없는 칸까지 1초 남은 것으로 나온다
 */
export const waitLeftOf = (seconds: number, loadedAt: number, now: number) => Math.max(0, seconds - Math.max(0, Math.floor((now - loadedAt) / 1000)));

/** 다시 돌볼 수 있을 때까지 남은 시간. 1분이 안 남아도 1분으로 올려 적는다 */
export const waitTextOf = (seconds: number) => {
  const minutes = Math.max(1, Math.ceil(seconds / 60));
  const hours = Math.floor(minutes / 60);
  if (hours === 0) return `${minutes}분 뒤`;
  return minutes % 60 > 0 ? `${hours}시간 ${minutes % 60}분 뒤` : `${hours}시간 뒤`;
};

/** 좁은 칸에 적는 남은 시간. 한 시간이 넘으면 시간만 올려 적는다 */
export const waitShortOf = (seconds: number) => {
  const minutes = Math.max(1, Math.ceil(seconds / 60));
  return minutes < 60 ? `${minutes}분 뒤` : `${Math.ceil(minutes / 60)}시간 뒤`;
};

// 게이지를 차례로 채우는 동안 먼저 채운 것이 조금 빠져도 다 채운 것으로 본다.
const FILLED = 95;

/** 세 게이지가 모두 차서 더 돌보지 않아도 되는지 */
export const isAllFilled = (stats: IPet["stats"]) => GAUGES.every(({ key }) => stats[key] >= FILLED);

/** 게이지가 이 값보다 낮으면 캐릭터가 배고프거나 졸리거나 심심하다고 한다 */
export const WANTS_CARE = 60;

/** 가장 모자란 게이지를 지금 가장 많이 채우는 돌보기. 다 넉넉하거나 기다려야 하면 없다 */
export const suggestCare = (stats: IPet["stats"], waitOf: (action: TPetAction) => number): TPetAction | undefined => {
  const lacking = GAUGES.map(({ key }) => key)
    .filter(key => stats[key] < WANTS_CARE)
    .sort((a, b) => stats[a] - stats[b]);
  for (const gauge of lacking) {
    const [best] = (Object.keys(CARE_RULES) as TPetAction[])
      .filter(action => CARE_RULES[action].gauge === gauge && waitOf(action) <= 0)
      .sort((a, b) => gainOf(b, stats) - gainOf(a, stats));
    if (best) return best;
  }
  return undefined;
};
