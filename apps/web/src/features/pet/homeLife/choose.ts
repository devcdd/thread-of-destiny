import type { IMindset } from "@/features/pet/actor";

/** 혼자 있을 때 다음에 할 일을 고르는 규칙. 그림도 가구도 모르고, 무게와 최근에 한 것만 본다 */

/** rest는 가만히 쉬는 것, thing은 가구를 쓰는 것, alone은 가구 없이 하는 것이다 */
export type TFamily = "rest" | "thing" | "alone";

/** 때와 기분에 따라 더 하거나 덜 하는 것 */
export type TTag = "wake" | "cozy" | "sleepy" | "lively" | "chore" | "eat" | "drink" | "warm" | "window" | "water" | "comfort" | "light";

export interface IOption {
  /** 같은 key는 얼마 동안 다시 고르지 않는다. 가구를 쓰는 일은 가구와 할 일을 합친 것이다 */
  key: string;
  /** 같은 kind는 잇달아 고르지 않는다. 화분이 둘이어도 물 주기는 하나다 */
  kind: string;
  family: TFamily;
  weight: number;
  tags?: readonly TTag[];
}

export interface IMoment {
  /** 기기의 시각(0~23) */
  hour: number;
  weather?: string;
  mind: Pick<IMindset, "fullness" | "energy" | "happiness">;
}

type TPart = "morning" | "day" | "evening" | "night";
export const partOf = (hour: number): TPart => (hour < 5 || hour >= 22 ? "night" : hour < 11 ? "morning" : hour < 18 ? "day" : "evening");

const BY_PART: Record<TPart, Partial<Record<TTag, number>>> = {
  morning: { wake: 2.6, water: 2.4, drink: 1.6, sleepy: 0.4, light: 0.3 },
  day: { chore: 1.5, lively: 1.2, sleepy: 0.5, light: 0.3 },
  evening: { cozy: 1.5, light: 1.6, warm: 1.4, wake: 0.6 },
  night: { cozy: 1.7, sleepy: 3, light: 1.6, lively: 0.35, chore: 0.3, wake: 0.5, window: 1.4, eat: 0.5 },
};

const isWet = (weather: string | undefined) => weather === "rain" || weather === "snow";

/** 지금 이 꼬리표가 붙은 일을 얼마나 더 하는지 */
const liking = (tag: TTag, { hour, weather, mind }: IMoment) => {
  let k = BY_PART[partOf(hour)][tag] ?? 1;
  if (isWet(weather) && (tag === "window" || tag === "cozy")) k *= 1.9;
  if (weather === "rain" && tag === "water") k *= 0.6;
  if (weather === "snow" && tag === "warm") k *= 2.4;
  if (mind.fullness <= 35 && tag === "eat") k *= 3;
  if (mind.energy <= 35) k *= tag === "sleepy" ? 3.4 : tag === "lively" ? 0.15 : tag === "cozy" ? 1.5 : 1;
  if (mind.happiness <= 35) k *= tag === "comfort" ? 3 : tag === "lively" ? 0.5 : 1;
  return k;
};

const FAMILY: Record<TFamily, number> = { rest: 0.34, thing: 0.42, alone: 0.24 };
/** 이만큼 되짚어서 같은 것을 피한다 */
const KIND_GAP = 3;
const KEY_GAP = 8;
export const HISTORY = KEY_GAP;

/** 고른 것의 key와 kind를 최근 것부터 HISTORY개까지 적는다 */
export type THistory = readonly Pick<IOption, "key" | "kind" | "family">[];

const draw = <T>(list: readonly T[], weightOf: (each: T) => number, random: () => number): T | undefined => {
  const total = list.reduce((sum, each) => sum + weightOf(each), 0);
  let left = random() * total;
  return list.find(each => (left -= weightOf(each)) < 0) ?? list.at(-1);
};

/** 먼저 쉴지 움직일지를 정하고, 그 안에서 고른다. 가구가 많은 방이라고 더 바쁘게 움직이지 않는다 */
export const choose = <T extends IOption>(options: readonly T[], past: THistory, moment: IMoment, random: () => number): T | undefined => {
  const recentKinds = new Set(past.slice(0, KIND_GAP).map(({ kind }) => kind));
  const fresh = options.filter(({ kind, family }) => family === "rest" ? past[0]?.kind !== kind : !recentKinds.has(kind));
  const pool = fresh.length ? fresh : options;
  const families = (Object.keys(FAMILY) as TFamily[]).filter(family => pool.some(each => each.family === family));
  // 일을 둘 잇달아 했으면 쉴 차례에 가깝다.
  const isBusy = past.length > 1 && past.slice(0, 2).every(({ family }) => family !== "rest");
  const family = draw(families, each => FAMILY[each] * (each === "rest" && isBusy ? 2.2 : each === "rest" && past[0]?.family === "rest" ? 0.25 : 1), random);
  const weightOf = (each: T) => {
    const at = past.findIndex(({ key }) => key === each.key);
    const stale = at < 0 ? 1 : 0.12 + (0.5 * at) / KEY_GAP;
    return each.weight * stale * (each.tags ?? []).reduce((k, tag) => k * liking(tag, moment), 1);
  };
  return draw(pool.filter(each => each.family === family), weightOf, random);
};
