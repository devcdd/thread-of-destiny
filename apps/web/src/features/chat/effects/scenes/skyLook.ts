import type { IGrade } from "@/features/chat/effects/gl/post";
import { keyed, lerp, smooth, type TRgb } from "./scene";

export interface ILook {
  zenith: TRgb;
  middle: TRgb;
  low: TRgb;
  glow: TRgb;
  /** 구름에 닿는 빛과 하늘에서 고루 내려오는 빛 */
  light: TRgb;
  ambientHigh: TRgb;
  ambientLow: TRgb;
  /** 가까운 구름을 얼마나 밝게 둘지. 낮을수록 시선이 멀리 간다 */
  front: number;
  orb: TRgb;
  veil: TRgb;
  shaft: TRgb;
  flare: TRgb;
  bird: TRgb;
  mote: TRgb;
  stars: number;
  milky: number;
  tilt: number;
  angle: number;
  grade: Omit<IGrade, "shade" | "sweep">;
}

const NONE: TRgb = [0, 0, 0];
const tint = (color: TRgb, by: TRgb | number): TRgb => (typeof by === "number" ? [color[0] * by, color[1] * by, color[2] * by] : [color[0] * by[0], color[1] * by[1], color[2] * by[2]]);

/** 달밤의 색. height는 달이 지평선에서 얼마나 올라왔는지다 */
export const moonLook = (time: number, height: number): ILook => {
  const color = keyed(smooth(-0.05, 0.34, height), [
    [0, [1, 0.62, 0.32]],
    [0.5, [1, 0.86, 0.64]],
    [1, [1, 0.96, 0.88]],
  ]);
  const power = smooth(-0.12, 0.1, height);
  return {
    zenith: [0.0012, 0.0026, 0.0105],
    middle: [0.0032, 0.0085, 0.031],
    low: [0.0175, 0.0265, 0.078],
    glow: tint(tint(color, [0.05, 0.062, 0.088]), power),
    light: tint(tint(color, [0.105, 0.132, 0.182]), power),
    ambientHigh: [0.0062, 0.0128, 0.043],
    ambientLow: [0.0008, 0.0021, 0.0098],
    front: 0.34,
    orb: tint(color, 4.9),
    veil: tint(tint(color, [0.3, 0.4, 0.55]), power),
    shaft: NONE,
    flare: NONE,
    bird: NONE,
    mote: NONE,
    stars: 1,
    milky: lerp(0.06, 0.012, smooth(0.6, 3.2, time)),
    tilt: lerp(0.62, 0.38, smooth(0, 5, time)),
    angle: lerp(0.72, 0.17, smooth(0, 4.6, time)),
    grade: { exposure: 1.9, bloom: 0.15, threshold: 0.3, contrast: 1.34, saturation: 1.42, vignette: 0.5 },
  };
};

/** 해가 뜨는 동안의 색. height는 해가 지평선에서 얼마나 올라왔는지다 */
export const sunLook = (height: number): ILook => {
  const day = smooth(-0.08, 0.3, height);
  const up = smooth(-0.075, 0.03, height);
  const light = keyed(day, [
    [0, [1, 0.3, 0.16]],
    [0.3, [1, 0.44, 0.2]],
    [0.65, [1, 0.62, 0.32]],
    [1, [1, 0.74, 0.46]],
  ]);
  return {
    zenith: keyed(day, [
      [0, [0.01, 0.014, 0.062]],
      [0.35, [0.036, 0.05, 0.18]],
      [0.65, [0.036, 0.1, 0.4]],
      [1, [0.034, 0.19, 0.72]],
    ]),
    middle: keyed(day, [
      [0, [0.07, 0.036, 0.13]],
      [0.35, [0.3, 0.13, 0.27]],
      [0.65, [0.4, 0.27, 0.52]],
      [1, [0.24, 0.47, 0.98]],
    ]),
    low: keyed(day, [
      [0, [0.36, 0.09, 0.08]],
      [0.35, [0.86, 0.29, 0.14]],
      [0.65, [1.05, 0.43, 0.2]],
      [1, [1.2, 0.68, 0.38]],
    ]),
    glow: tint(light, lerp(0.35, 0.55, up)),
    light: tint(light, lerp(0.25, 1.9, up)),
    ambientHigh: keyed(day, [
      [0, [0.05, 0.04, 0.13]],
      [0.35, [0.15, 0.1, 0.26]],
      [1, [0.34, 0.39, 0.92]],
    ]),
    ambientLow: keyed(day, [
      [0, [0.02, 0.012, 0.05]],
      [0.35, [0.075, 0.035, 0.11]],
      [1, [0.21, 0.2, 0.55]],
    ]),
    front: 0.7,
    orb: tint(light, 34),
    veil: tint(light, 1.25),
    shaft: tint(light, lerp(0.08, 0.34, up) * lerp(1, 0.6, day)),
    flare: tint(light, 0.8 * up * lerp(1, 0.62, day)),
    bird: [0.045, 0.022, 0.06],
    mote: tint(light, 5 * up),
    stars: 0.8 * (1 - smooth(0, 0.3, day)),
    milky: 0,
    tilt: 0,
    angle: 0,
    grade: { exposure: lerp(1.5, 1.05, smooth(0.1, 0.8, day)), bloom: 0.05, threshold: 1, contrast: 1.3, saturation: 1.5, vignette: 0.32 },
  };
};
