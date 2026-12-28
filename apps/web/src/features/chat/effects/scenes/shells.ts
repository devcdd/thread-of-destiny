import { random, TAU, times, type TRgb } from "./scene";

/** 강물이 시작하는 높이. 보이는 높이의 비율이다 */
export const WATERLINE = 0.8;

export type TKind = "peony" | "chrysanthemum" | "willow" | "palm" | "ring" | "core" | "split" | "heart" | "mine";

/** 터지는 폭죽 하나 */
export interface IShell {
  /** 터지는 때(초) */
  at: number;
  /** 터지는 자리. 화면 너비와 보이는 높이의 비율이다 */
  x: number;
  y: number;
  /** 다 퍼졌을 때의 반지름. 1이면 휴대폰 너비를 거의 채운다 */
  size: number;
  kind: TKind;
  from: TRgb;
  to: TRgb;
  ember?: TRgb;
  /** 쏘아 올리는 꼬리 없이 터진다. 한자리에서 겹쳐 터지는 것에 쓴다 */
  isSilent?: boolean;
  /** 가로로 넓은 화면에서만 쏜다 */
  isWide?: boolean;
}

export interface IKind {
  /** 별마다 방향(xyz)과 빠르기, 난수, 수명 배율, 색이 바뀌는 때의 차이, 밝기, 갈라져 나갈 방향(xyz) */
  stars: () => number[][];
  segments: number;
  /** 별이 타는 시간(초), 공기에 막히는 정도, 처지는 정도 */
  life: number;
  drag: number;
  fall: number;
  /** 꼬리의 길이(초)와 식는 빠르기 */
  tail: number;
  cool: number;
  width: number;
  power: number;
  flash: number;
  /** 꼬리가 가루처럼 끊겨 보이는 정도, 머리의 밝기, 꼬리에 ember 색을 섞는 정도 */
  grain: number;
  cap: number;
  ember: number;
  split?: number;
  /** 터질 때마다 어떻게 돌려 놓을지. 위아래가 있는 모양은 옆으로만 돌리고, 하트는 화면을 바라보게 둔다 */
  turn: "any" | "upright" | "tilted" | "facing";
  /** 꼬리에서 떨어져 나와 반짝이는 가루 */
  glitter?: { count: number; light: number; from: number; to: number; seconds: readonly [number, number] };
}

const GOLDEN = Math.PI * (3 - Math.sqrt(5));
/** 구 겉면에 고르게 흩은 방향. 무작위로 뽑으면 뭉친 곳이 생겨 동그랗게 보이지 않는다 */
const sphere = (count: number) =>
  times(count, index => {
    const y = 1 - (2 * (index + 0.5)) / count;
    const r = Math.sqrt(1 - y * y);
    const turn = index * GOLDEN + random(-0.12, 0.12);
    return [Math.cos(turn) * r, y + random(-0.03, 0.03), Math.sin(turn) * r];
  });

const star = (dir: readonly number[], speed: number, { life = random(0.86, 1.08), bright = random(0.75, 1.2), child = [0, 0, 0] }: { life?: number; bright?: number; child?: readonly number[] } = {}) => [dir[0]!, dir[1]!, dir[2]!, speed, Math.random(), life, random(-0.07, 0.07), bright, ...child];

/** 하트 곡선 위에 같은 간격으로 놓은 점. 가로세로 -1~1이고 가운데가 원점이다 */
export const heartOutline = (count: number): [number, number][] => {
  const at = (turn: number): [number, number] => [(16 * Math.sin(turn) ** 3) / 16.5, (13 * Math.cos(turn) - 5 * Math.cos(2 * turn) - 2 * Math.cos(3 * turn) - Math.cos(4 * turn) + 2.5) / 16.5];
  const fine = times(721, index => at((index / 720) * TAU));
  const lengths = [0];
  for (let index = 1; index < fine.length; index += 1) lengths.push(lengths[index - 1]! + Math.hypot(fine[index]![0] - fine[index - 1]![0], fine[index]![1] - fine[index - 1]![1]));
  let from = 0;
  return times(count, index => {
    const goal = (index / count) * lengths.at(-1)!;
    while (lengths[from + 1]! < goal) from += 1;
    return fine[from]!;
  });
};

export const KINDS: Record<TKind, IKind> = {
  peony: {
    stars: () => sphere(150).map(dir => star(dir, random(0.94, 1.03))),
    turn: "any", segments: 7, life: 1.55, drag: 2.5, fall: 0.3, tail: 0.17, cool: 9, width: 1.25, power: 5, flash: 16, grain: 0, cap: 1.5, ember: 0,
  },
  core: {
    stars: () => sphere(46).map(dir => star(dir, random(0.9, 1.05))),
    turn: "any", segments: 6, life: 1.25, drag: 2.6, fall: 0.28, tail: 0.14, cool: 9, width: 1.25, power: 6, flash: 14, grain: 0, cap: 1.6, ember: 0,
  },
  chrysanthemum: {
    stars: () => sphere(132).map(dir => star(dir, random(0.9, 1.05))),
    turn: "any", segments: 14, life: 1.95, drag: 2, fall: 0.34, tail: 0.72, cool: 2.9, width: 1.05, power: 3.6, flash: 14, grain: 0.75, cap: 1.7, ember: 0.85,
    glitter: { count: 500, light: 5, from: 0.2, to: 0.95, seconds: [0.25, 0.7] },
  },
  willow: {
    stars: () => sphere(150).filter(([, y]) => y! > -0.55).map(dir => star(dir, random(0.72, 1.06), { life: random(0.8, 1.1) })),
    turn: "upright", segments: 26, life: 2.7, drag: 1.55, fall: 0.52, tail: 2, cool: 1.15, width: 0.95, power: 2.3, flash: 12, grain: 0.82, cap: 1.2, ember: 0.9,
    glitter: { count: 1500, light: 6, from: 0.25, to: 1.05, seconds: [0.3, 1] },
  },
  palm: {
    stars: () => sphere(13).filter(([, y]) => y! > -0.7).flatMap(dir => times(6, () => star([dir[0]! + random(-0.05, 0.05), dir[1]! + random(-0.05, 0.05), dir[2]! + random(-0.05, 0.05)], random(0.84, 1.04)))),
    turn: "upright", segments: 20, life: 2, drag: 1.8, fall: 0.5, tail: 1.15, cool: 2, width: 1.3, power: 3.4, flash: 12, grain: 0.8, cap: 1.3, ember: 0.8,
    glitter: { count: 600, light: 6, from: 0.15, to: 1, seconds: [0.25, 0.8] },
  },
  ring: {
    stars: () => times(64, index => star([Math.cos((index / 64) * TAU), 0, Math.sin((index / 64) * TAU)], random(0.985, 1.015))),
    turn: "tilted", segments: 8, life: 1.6, drag: 2.3, fall: 0.28, tail: 0.1, cool: 8, width: 1.35, power: 6, flash: 12, grain: 0, cap: 1.6, ember: 0,
  },
  split: {
    stars: () =>
      sphere(16).flatMap(dir => {
        const spin = Math.random() * TAU;
        const side = [Math.cos(spin), Math.sin(spin), random(-0.4, 0.4)];
        const other = [-Math.sin(spin), Math.cos(spin), random(-0.4, 0.4)];
        return [side, side.map(value => -value), other, other.map(value => -value)].map(child => star(dir, 0.86, { life: 1, bright: 0.7, child: child.map(value => value * 0.34) }));
      }),
    turn: "any", segments: 14, life: 1.45, drag: 2.2, fall: 0.3, tail: 0.42, cool: 4.5, width: 1.2, power: 5, flash: 9, grain: 0.45, cap: 1.8, ember: 0.3, split: 0.52,
  },
  heart: {
    stars: () => [
      ...heartOutline(104).map(([x, y]) => star([x, y, random(-0.04, 0.04)], random(0.985, 1.015), { life: random(0.94, 1.06), bright: random(0.85, 1.15) })),
      ...heartOutline(58).map(([x, y]) => star([x, y, random(-0.04, 0.04)], random(0.6, 0.62), { life: random(0.8, 0.95), bright: random(0.5, 0.8) })),
    ],
    turn: "facing", segments: 8, life: 2, drag: 2.5, fall: 0.13, tail: 0.2, cool: 6.5, width: 1.45, power: 6, flash: 14, grain: 0, cap: 1.7, ember: 0,
    glitter: { count: 260, light: 4, from: 0.45, to: 1, seconds: [0.3, 0.8] },
  },
  mine: {
    stars: () => times(34, () => { const lean = random(-0.32, 0.32); return star([lean, 1, random(-0.2, 0.2)], random(1.1, 2), { life: random(0.7, 1.1) }); }),
    turn: "upright", segments: 14, life: 1.5, drag: 1.5, fall: 0.9, tail: 0.5, cool: 3.6, width: 1.05, power: 4, flash: 7, grain: 0.7, cap: 1.5, ember: 0.7,
    glitter: { count: 220, light: 5, from: 0.2, to: 1, seconds: [0.2, 0.6] },
  },
};

const GOLD: TRgb = [1, 0.5, 0.13];
const HONEY: TRgb = [1, 0.68, 0.3];
const SILVER: TRgb = [0.74, 0.84, 1];
const PINK: TRgb = [1, 0.13, 0.4];
const RED: TRgb = [1, 0.07, 0.07];
const ROSE: TRgb = [1, 0.32, 0.5];
const VIOLET: TRgb = [0.46, 0.14, 1];
const BLUE: TRgb = [0.1, 0.27, 1];
const MINT: TRgb = [0.08, 0.95, 0.55];
const SKY: TRgb = [0.16, 0.68, 1];

/** 쏘는 차례. 하나로 열고, 색을 바꿔 가며 이어 가다가, 하늘을 비워 하트 하나만 띄우고, 금빛 버드나무로 닫는다 */
export const SHOW: readonly IShell[] = [
  { at: 0.55, x: 0.5, y: 0.34, size: 1, kind: "chrysanthemum", from: PINK, to: ROSE, ember: GOLD },
  { at: 0.55, x: 0.5, y: 0.34, size: 0.36, kind: "core", from: SKY, to: SILVER, isSilent: true },
  { at: 1.15, x: 0.23, y: 0.23, size: 0.78, kind: "peony", from: VIOLET, to: SKY },
  { at: 1.2, x: 1.02, y: 0.3, size: 0.7, kind: "peony", from: MINT, to: SILVER, isWide: true },
  { at: 1.5, x: 0.77, y: 0.2, size: 0.72, kind: "ring", from: MINT, to: SKY },
  { at: 1.5, x: 0.77, y: 0.2, size: 0.4, kind: "core", from: GOLD, to: HONEY, isSilent: true },
  { at: 1.95, x: 0.42, y: 0.18, size: 0.95, kind: "palm", from: HONEY, to: GOLD, ember: GOLD },
  { at: 2.2, x: -0.05, y: 0.3, size: 0.8, kind: "split", from: SILVER, to: PINK, ember: GOLD, isWide: true },
  { at: 2.35, x: 0.74, y: 0.4, size: 0.62, kind: "split", from: SKY, to: SILVER, ember: SILVER },
  { at: 2.62, x: 0.21, y: 0.42, size: 0.52, kind: "peony", from: RED, to: GOLD },
  { at: 2.82, x: 0.68, y: 0.22, size: 0.62, kind: "peony", from: BLUE, to: VIOLET },
  { at: 4, x: 0.5, y: 0.33, size: 0.98, kind: "heart", from: PINK, to: ROSE, ember: ROSE },
  { at: 5.5, x: 0.18, y: WATERLINE, size: 0.8, kind: "mine", from: HONEY, to: PINK, ember: GOLD, isSilent: true },
  { at: 5.5, x: 0.82, y: WATERLINE, size: 0.8, kind: "mine", from: HONEY, to: PINK, ember: GOLD, isSilent: true },
  { at: 5.65, x: 0.39, y: WATERLINE, size: 0.95, kind: "mine", from: HONEY, to: SKY, ember: GOLD, isSilent: true },
  { at: 5.65, x: 0.61, y: WATERLINE, size: 0.95, kind: "mine", from: HONEY, to: SKY, ember: GOLD, isSilent: true },
  { at: 5.75, x: 0.27, y: 0.25, size: 0.95, kind: "willow", from: HONEY, to: GOLD, ember: GOLD },
  { at: 5.87, x: 1.06, y: 0.22, size: 0.95, kind: "willow", from: HONEY, to: GOLD, ember: GOLD, isWide: true },
  { at: 5.95, x: 0.76, y: 0.2, size: 1.02, kind: "willow", from: HONEY, to: GOLD, ember: GOLD },
  { at: 6, x: -0.08, y: 0.2, size: 0.95, kind: "willow", from: HONEY, to: GOLD, ember: GOLD, isWide: true },
  { at: 6.2, x: 0.5, y: 0.4, size: 0.52, kind: "peony", from: PINK, to: ROSE },
  { at: 6.3, x: 0.5, y: 0.14, size: 1.12, kind: "willow", from: HONEY, to: HONEY, ember: HONEY },
];
