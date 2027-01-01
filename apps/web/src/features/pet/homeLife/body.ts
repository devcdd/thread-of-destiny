import { GROUND, M } from "@/features/pet/body.js";
import type { IPoint } from "@/features/pet/ink";
import type { IHeldArt } from "@/features/pet/heldProp";
import type { ICarry, IMoves, IRoutine, IStance, THand, TPathKey } from "@/features/pet/routine";
import { clamp, ease, easeOut } from "@/features/pet/timing";

/** 혼자 하는 안무들이 같이 쓰는 몸짓. 가구의 높이가 저마다 달라서, 손이 닿을 높이를 보고 몸을 낮추거나 발돋움한다 */

/** 안무에 넘기는 가구 */
export interface IGrip {
  /** 손이 닿거나 바라볼 자리(방 좌표) */
  at: IPoint;
  /** 가구가 흔들리거나 연주하며 답한다 */
  poke: () => void;
  /** 들고 있는 동안 프레임마다 부른다. 부르지 않으면 가구가 제자리로 돌아온다 */
  lift: () => void;
  /** 불을 바꿔 둔 동안 프레임마다 부른다. 부르지 않으면 원래대로 돌아간다 */
  light: (isOn: boolean) => void;
  /** 시작할 때 불이 켜져 있었는지 */
  isLit: boolean;
  /** 가구를 놓은 배율 */
  k: number;
}

/** 편히 선 채로 손이 닿는 가장 낮은 높이와 가장 높은 높이(그림판) */
const [EASY_LOW, EASY_HIGH] = [122, 16];
const CROUCH_MAX = 44;
const BOW_MAX = 24;
const RISE_MAX = 9;
/** 팔을 다 들고 발돋움했을 때 손이 닿는 높이(그림판) */
export const REACH_TOP = -4;

/** 방의 높이를 선 자세의 그림판 높이로 바꾼다. 몸을 낮추는 동안에도 값이 그대로다 */
const heightOf = (m: IMoves, y: number) => GROUND - (m.stood.ground - y) / m.scale;

/** at에 손이 닿게 몸을 낮추거나 발돋움하는 자세 */
export const levelAt = (m: IMoves, at: IPoint, k: number): Pick<IStance, "crouch" | "bow" | "knees" | "rise"> => {
  const y = heightOf(m, at.y);
  const low = clamp(y - EASY_LOW, 0, 80);
  const crouch = Math.min(CROUCH_MAX, low * 0.66);
  return { crouch: crouch * k, knees: (crouch / CROUCH_MAX) * 0.5 * k, bow: Math.min(BOW_MAX, low * 0.4) * k, rise: clamp(EASY_HIGH - y, 0, RISE_MAX) * k };
};

/** 손을 내린 데에서 몸 앞으로 돌아 나가는 길목. 곧게 가면 팔꿈치가 몸을 가로지른다 */
const aside = (m: IMoves, hand: THand, to: IPoint): IPoint => {
  const hang = m.hang(hand);
  const out = hand === "near" ? 34 : -28;
  return { x: m.body(out, 0).x * 0.6 + to.x * 0.4, y: (hang.y + to.y) / 2 + 4 };
};

/** from초에 손을 떼어 touch초에 닿고 leave초에 떠나 back초에 제자리로 돌아온다. keys는 닿아 있는 동안 지날 자리다 */
export const visit = (m: IMoves, hand: THand, [from, touch, leave, back]: readonly [number, number, number, number], to: IPoint, keys: readonly TPathKey[] = []): IPoint =>
  m.path([[from, m.hang(hand)], [from + (touch - from) * 0.45, aside(m, hand, to)], [touch, to, easeOut], ...keys, [leave, keys.at(-1)?.[1] ?? to], [leave + (back - leave) * 0.55, aside(m, hand, to)], [back, m.hang(hand)]]);

/** 가슴 앞에 모은 손. out은 가운데에서 놀 것 쪽으로 잰 거리다 */
export const clasp = (m: IMoves, hand: THand, y = 90) => m.body(hand === "near" ? 4 : -4, y);
/** 앉아서 무릎에 얹은 손 */
export const lap = (m: IMoves, hand: THand) => m.body((hand === "near" ? 1 : -1) * M.hipX * 1.4, M.yc);
/** 턱을 괸 손 */
export const chin = (m: IMoves, side = 1) => m.body(side * 6, M.chin + 7);

/** 손을 내린 데에서 to로 갔다가 돌아온다. rest를 주면 그 자리에서 떠나고 그 자리로 돌아온다 */
export const raise = (m: IMoves, hand: THand, [from, up, down, back]: readonly [number, number, number, number], to: IPoint, rest = m.hang(hand)): IPoint => {
  const out = (hand === "near" ? 1 : -1) * 15;
  const way = (k: number): IPoint => ({ x: rest.x + (to.x - rest.x) * k + m.side * out, y: rest.y + (to.y - rest.y) * k });
  return m.path([[from, rest], [from + (up - from) * 0.5, way(0.42)], [up, to, easeOut], [down, to], [down + (back - down) * 0.5, way(0.42)], [back, rest]]);
};

/** 처음과 끝에서 0이고 그 사이에서 1이다 */
export const during = (m: IMoves, seconds: number, rise = 0.45, fall = 0.55) => ease(m.t / rise) * ease((seconds - m.t) / fall);

/** 물건을 몸 옆에서 꺼내고 넣는 동안의 크기. 손이 허리 뒤에 가 있는 사이에 나타나고 사라진다 */
export const shown = (m: IMoves, from: number, to: number) => m.span(from, from + 0.16) * (1 - m.span(to - 0.16, to));
/** 물건을 꺼내고 넣는 허리 뒤 */
export const pocket = (m: IMoves, hand: THand) => m.body(hand === "near" ? -13 : 13, 122);

/** 손에 쥔 것의 가운데를 그림판의 at에 둔다. carry의 x와 y는 손을 따라 돌아서 그만큼 되돌려 넘긴다 */
export const carryAt = (m: IMoves, hand: THand, art: IHeldArt, at: IPoint, how: Omit<ICarry, "x" | "y" | "follow"> = {}) => {
  const palm = m.palm(hand);
  const [dx, dy] = [at.x - palm.x, at.y - palm.y];
  const [cos, sin] = [Math.cos(palm.angle), Math.sin(palm.angle)];
  m.carry(hand, art, { grip: "cover", ...how, follow: 0, x: (hand === "near" ? -1 : 1) * m.side * (dx * cos + dy * sin), y: dy * cos - dx * sin });
};

/** 가구 쪽으로 돌아선 정도 */
export const TOWARD = 0.92;

/** 안무의 길이를 안에서도 쓰게 감싼다 */
export const routine = (seconds: number, play: (m: IMoves, seconds: number) => void, more: Partial<Omit<IRoutine, "seconds" | "play">> = {}): IRoutine => ({ seconds, hit: 0, ...more, play: m => play(m, seconds) });
