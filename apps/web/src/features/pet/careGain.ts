import type { IPet, TPetAction } from "./api";
import { CARE_RULES, gainOf } from "./careRules";
import type { TGaugeKey } from "./gauges";

/** 수치가 위로 뜨며 사라지는 시간 */
export const GAIN_LEAVE_MS = 360;

/** 돌보면 캐릭터 위에 잠깐 떠오르는 오른 수치 */
export interface ICareGain {
  /** 이어서 누르는 동안 그대로다. 바뀌면 처음부터 다시 떠오른다 */
  key: number;
  action: TPetAction;
  gauge: TGaugeKey;
  /** 이어서 누르는 동안 쌓인 게이지. 이미 가득 차서 오르지 않았으면 0이다 */
  amount: number;
  /** 서버가 답한 애정 경험치. 답이 오기 전에는 0이다 */
  xp: number;
  /** 다 보여 줘서 사라지는 중인지 */
  isLeaving: boolean;
}

/** 눌러서 올렸지만 서버 답이 오지 않아 stats에 아직 없는 양 */
export type TOwed = Partial<Record<TGaugeKey, number>>;

/** 지금 한 번 누르면 실제로 오르는 양. 연타는 모아서 보내서, 앞서 누른 것(owed)까지 더해야 100에서 멈춘다 */
export const raiseOf = (action: TPetAction, stats: IPet["stats"], owed: TOwed) => {
  const { gauge } = CARE_RULES[action];
  return gainOf(action, { ...stats, [gauge]: Math.min(100, stats[gauge] + (owed[gauge] ?? 0)) });
};

/** 안무에서 효과가 나는 때까지 화면에서만 붙들어 둔 게이지 */
export interface IHeldGauge {
  gauge: TGaugeKey;
  /** 돌보기 전의 값 */
  value: number;
}

/** 화면에 그릴 게이지. 서버 답이 먼저 와도 붙든 값보다 높게 그리지 않는다 */
export const heldStats = (stats: IPet["stats"], held: IHeldGauge | undefined): IPet["stats"] => (held ? { ...stats, [held.gauge]: Math.min(stats[held.gauge], held.value) } : stats);

export const withOwed = (owed: TOwed, action: TPetAction, amount: number): TOwed => {
  const { gauge } = CARE_RULES[action];
  return { ...owed, [gauge]: Math.max(0, (owed[gauge] ?? 0) + amount) };
};

/** 떠 있는 수치에 새로 오른 것을 더한다. 같은 돌보기를 잇는 동안에는 쌓고, 오른 것이 없으면 떠 있던 것을 그대로 둔다 */
export const withGain = (prev: ICareGain | undefined, action: TPetAction, rise: { amount?: number; xp?: number }, key: number): ICareGain | undefined => {
  const { amount = 0, xp = 0 } = rise;
  if (amount <= 0 && xp <= 0) return prev;
  const kept = prev?.action === action && !prev.isLeaving ? prev : undefined;
  return { key: kept?.key ?? key, action, gauge: CARE_RULES[action].gauge, amount: (kept?.amount ?? 0) + amount, xp: (kept?.xp ?? 0) + xp, isLeaving: false };
};
