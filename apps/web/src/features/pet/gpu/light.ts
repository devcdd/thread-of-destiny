import type { IWeather } from "@/features/map/api";
import type { IStageFrame } from "@/features/pet/painter";
import { TWINKLING, type TWhen } from "@/features/pet/stageRoom";
import type { TUniforms } from "./gl";
import { faded } from "./propLook";
import { LAMP_LIMIT } from "./shaders";
import { linearOf, type TRgb } from "./tint";

/** 날씨와 시각, 켜 둔 조명에 따라 장면을 비추는 빛 */

export interface ILamp {
  x: number;
  y: number;
  r: number;
  color: TRgb;
  strength: number;
}

const mix = (a: TRgb, b: TRgb, k: number): TRgb => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
const clamp01 = (v: number) => Math.min(1, Math.max(0, v));

type TKind = IWeather["kind"];

/** 낮에 방을 채우는 빛의 색과 창으로 드는 햇살의 세기 */
const DAYS: Record<TKind, { sun: TRgb; beam: number }> = {
  clear: { sun: [1, 0.985, 0.955], beam: 1 },
  partly: { sun: [0.985, 0.985, 0.98], beam: 0.62 },
  cloudy: { sun: [0.915, 0.935, 0.98], beam: 0.06 },
  rain: { sun: [0.82, 0.86, 0.94], beam: 0 },
  snow: { sun: [0.93, 0.955, 1.02], beam: 0.1 },
};
const NIGHT: TRgb = [0.185, 0.212, 0.445];
/** 밤에 캐릭터를 비추는 빛. 방이 어두워도 표정이 보이고 배경에서 떠오르게 더 밝다 */
const NIGHT_FIGURE: TRgb = [0.465, 0.445, 0.6];
const DEEP_NIGHT: TRgb = [0.165, 0.182, 0.345];
const SUNBEAM: TRgb = [1, 0.88, 0.62];
const GOLDEN_BEAM: TRgb = [1.1, 0.6, 0.3];
/** 노을이 질 때 방을 채우는 빛 */
const GOLDEN_SUN: TRgb = [1, 0.885, 0.8];
const MOONBEAM: TRgb = [0.5, 0.62, 1];
/** petStage가 밤에 맞추는 어둠. 재우면 1까지 간다 */
const NIGHT_DARKNESS = 0.34;

const nightOf = (darkness: number) => clamp01(darkness / NIGHT_DARKNESS);
const deepOf = (darkness: number) => clamp01((darkness - NIGHT_DARKNESS) / (1 - NIGHT_DARKNESS));

/** 창밖 하늘. weather는 해나 달이 보이는 정도, 구름 양, 비, 눈이다 */
interface ISkyLook {
  top: string;
  low: string;
  cloud: string;
  weather: readonly number[];
}
const SKIES: Record<"day" | "night", Record<TKind, ISkyLook>> = {
  day: {
    clear: { top: "#6fb7f2", low: "#dcf1ff", cloud: "#ffffff", weather: [1, 0.3, 0, 0] },
    partly: { top: "#7dbcf0", low: "#e2f2fd", cloud: "#ffffff", weather: [0.9, 0.56, 0, 0] },
    cloudy: { top: "#a9b7c9", low: "#dde4ec", cloud: "#eff3f8", weather: [0, 1, 0, 0] },
    rain: { top: "#75849a", low: "#afbccb", cloud: "#a5b1c2", weather: [0, 1, 1, 0] },
    snow: { top: "#aebccd", low: "#e6edf5", cloud: "#dce4ee", weather: [0, 1, 0, 1] },
  },
  night: {
    clear: { top: "#1c2548", low: "#546094", cloud: "#818ab4", weather: [1, 0, 0, 0] },
    partly: { top: "#1f284b", low: "#576190", cloud: "#8991b6", weather: [0.9, 0.56, 0, 0] },
    cloudy: { top: "#252c43", low: "#4a526d", cloud: "#6b7495", weather: [0, 1, 0, 0] },
    rain: { top: "#1e2536", low: "#414a62", cloud: "#59637f", weather: [0, 1, 0.8, 0] },
    snow: { top: "#2a3350", low: "#5c6789", cloud: "#77819f", weather: [0, 1, 0, 1] },
  },
};

const GOLDEN_SKY = { top: "#7d7fc4", low: "#ffc58c", cloud: "#ffd3bd" };

/** 창밖과 산책길 하늘의 위쪽 색과 지평선 색 */
export const skyColors = (kind: TKind, when: TWhen): ISkyLook => {
  // 밤은 바래게 하면 흰색이 섞여 들떠서 그대로 둔다.
  if (when === "night") return SKIES.night[kind];
  const look = when === "golden" ? { ...SKIES.day[kind], ...GOLDEN_SKY } : SKIES.day[kind];
  return { ...look, top: faded(look.top), low: faded(look.low) };
};

export const skyUniforms = (kind: TKind, when: TWhen): TUniforms => {
  const { top, low, cloud, weather } = skyColors(kind, when);
  return { u_top: linearOf(top), u_low: linearOf(low), u_cloud: linearOf(cloud), u_weather: weather, u_night: when === "night" ? 1 : 0, u_golden: when === "golden" ? 1 : 0 };
};

const WARM: TRgb = [1, 0.7, 0.34];
const TINTS: Record<string, TRgb> = { "255, 140, 178": [1, 0.3, 0.5], "140, 190, 255": [0.35, 0.58, 1] };

/** 불빛이 겹친 자리가 하얗게 타지 않게, 가까이에 다른 불이 많을수록 하나하나를 약하게 켠다 */
const shareLight = (lamps: ILamp[]): ILamp[] =>
  lamps.map(lamp => {
    const crowd = lamps.reduce((sum, other) => (other === lamp ? sum : sum + Math.max(0, 1 - Math.hypot(other.x - lamp.x, other.y - lamp.y) / other.r)), 0);
    return { ...lamp, strength: lamp.strength / (1 + crowd * 0.45) };
  });

/** 켜 둔 조명. 어두울수록 세게 빛난다 */
export const lampsIn = ({ placed = [], time, darkness }: Pick<IStageFrame, "placed" | "time" | "darkness">): ILamp[] =>
  shareLight(
    placed.flatMap(({ item, isLit, lights = [] }) =>
      (isLit ? lights : []).map(({ x, y, r, tint }, i) => ({
        x,
        y: y - item.drop.p,
        r: r * (1 + nightOf(darkness) * 0.85),
        color: tint ? (TINTS[tint] ?? WARM) : WARM,
        strength: (0.3 + nightOf(darkness) * 1.05 + deepOf(darkness) * 0.1) * (TWINKLING.has(item.name) ? 0.72 + Math.sin(time * 3 + i * 1.9) * 0.28 : 0.95 + Math.sin(time * 1.7) * 0.05),
      })),
    ),
  );

/** 셰이더가 한 번에 셀 수 있는 만큼만 큰 조명부터 넘긴다 */
export const lampUniforms = (lamps: ILamp[]): TUniforms => {
  const lampAt = new Float32Array(LAMP_LIMIT * 4);
  const lampColors = new Float32Array(LAMP_LIMIT * 3);
  const lit = lamps.length > LAMP_LIMIT ? [...lamps].sort((a, b) => b.r * b.strength - a.r * a.strength).slice(0, LAMP_LIMIT) : lamps;
  for (const [i, { x, y, r, color, strength }] of lit.entries()) {
    lampAt.set([x, y, r, strength], i * 4);
    lampColors.set(color, i * 3);
  }
  return { u_lamps: lampAt, u_lampColors: lampColors, u_lampCount: lit.length };
};

/** 방을 비추는 빛이 오는 쪽. 창이 왼쪽에 있다 */
export const FROM_WINDOW = [-0.46, -0.62, 0.635] as const;

export const roomLight = ({ room, darkness }: Pick<IStageFrame, "room" | "darkness">) => {
  const isGolden = room.when === "golden";
  const { beam } = DAYS[room.state.kind];
  const sun = isGolden ? GOLDEN_SUN : DAYS[room.state.kind].sun;
  const [night, deep] = [nightOf(darkness), deepOf(darkness)];
  const sunColor = mix(sun, NIGHT, night);
  const moon = room.isNight && (room.state.kind === "clear" || room.state.kind === "partly") ? 0.42 : 0;
  return {
    /** 창으로 드는 빛의 세기와 색. 해가 지면 달빛으로 바뀐다 */
    beam: room.isNight ? moon * night : beam * (1 - night),
    beamColor: room.isNight ? MOONBEAM : isGolden ? GOLDEN_BEAM : SUNBEAM,
    /** 재울 때도 얼굴은 보이게 캐릭터는 방보다 덜 어둡게 비춘다 */
    figure: { u_sunColor: mix(mix(sun, NIGHT_FIGURE, night), DEEP_NIGHT, deep * 0.35) } satisfies TUniforms,
    uniforms: { u_sunColor: mix(sunColor, DEEP_NIGHT, deep), u_shade: mix([0.62, 0.54, 0.74], [0.5, 0.46, 0.74], night), u_sunFrom: FROM_WINDOW } satisfies TUniforms,
  };
};

const PARK_SUN: TRgb = [1.04, 1.01, 0.95];
const PARK_SHADE: TRgb = [0.6, 0.62, 0.8];
export const PARK_LIGHT = { u_sunColor: PARK_SUN, u_shade: PARK_SHADE, u_sunFrom: [0.46, -0.62, 0.635] } satisfies TUniforms;

/** 날씨에 따라 산책길의 땅과 나무가 받는 빛. 흐릴수록 어둡고 푸르다 */
const PARK_TINTS: Record<TKind, TRgb> = { clear: [1, 1, 1], partly: [0.96, 0.97, 0.99], cloudy: [0.74, 0.79, 0.86], rain: [0.52, 0.58, 0.68], snow: [0.84, 0.88, 0.96] };
const NIGHT_PARK: TRgb = [0.168, 0.226, 0.41];
const GOLDEN_PARK: TRgb = [1.02, 0.77, 0.6];

/** 산책길을 비추는 빛. tint는 배경에 곱하고 나머지는 캐릭터에 쓴다 */
export const parkLight = (kind: TKind, when: TWhen) => {
  const isOvercast = kind !== "clear" && kind !== "partly";
  if (when !== "night") return { tint: when === "golden" ? GOLDEN_PARK : PARK_TINTS[kind], figure: { ...outdoorLight(kind, when) } satisfies TUniforms };
  return { tint: mix([0, 0, 0], NIGHT_PARK, isOvercast ? 0.8 : 1), figure: { ...PARK_LIGHT, u_sunColor: NIGHT_FIGURE, u_shade: [0.5, 0.46, 0.74] } satisfies TUniforms };
};

export const parkLamp = (x: number, y: number): ILamp => ({ x, y, r: 92, color: WARM, strength: 1.15 });

/** 만나기의 바깥 장소를 비추는 빛. 해가 산책길처럼 오른쪽 위에 떠 있다 */
export const outdoorLight = (kind: TKind, when: TWhen) =>
  (when === "golden" ? { ...PARK_LIGHT, u_sunColor: [1.12, 0.89, 0.72], u_shade: [0.64, 0.52, 0.74] } : { ...PARK_LIGHT, u_sunColor: kind === "clear" ? PARK_SUN : DAYS[kind].sun }) satisfies TUniforms;
export const HALL_LIGHT = { u_sunColor: [0.78, 0.7, 0.84], u_shade: [0.44, 0.36, 0.62], u_sunFrom: [-0.2, -0.78, 0.593] } satisfies TUniforms;
