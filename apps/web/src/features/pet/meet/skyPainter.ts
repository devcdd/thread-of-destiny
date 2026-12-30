import { whenOf, type TSky } from "@/features/pet/stageRoom";
import { seeded } from "./random";
import type { ISceneView } from "./venuePieces";

/**
 * 만나기 바깥 장소의 하늘. 구름은 처음 그릴 때 한 번 구워 두고 이어 찍는다.
 * 색과 무늬를 고르는 일은 장면(venueScene)이 한다
 */

type TPen = CanvasRenderingContext2D;
type TStops = readonly (readonly [at: number, color: string])[];

/** 휴대폰에서 화면 위 끝에 걸리는 높이. 하늘에 뜨는 것을 이보다 위에 두면 잘린다. meetStage의 zoomOf가 정하는 배율에서 나온 값이다 */
export const SKY_TOP = 150;

export const canvasOf = (width: number, height: number) => {
  const canvas = document.createElement("canvas");
  canvas.width = Math.ceil(width);
  canvas.height = Math.ceil(height);
  return canvas;
};

export const fillWith = (gradient: CanvasGradient, stops: TStops) => {
  for (const [at, color] of stops) gradient.addColorStop(at, color);
  return gradient;
};

export const daylightOf = (sky: TSky | null | undefined): TDaylight => {
  const when = whenOf(sky);
  return when === "day" && sky && sky.kind !== "clear" ? "cloudy" : when;
};

export type TDaylight = "day" | "golden" | "cloudy" | "night";

const SKIES: Record<TDaylight, TStops> = {
  day: [[0, "#4fa8ec"], [0.38, "#7cc4f5"], [0.72, "#b9e4fb"], [0.9, "#e6f6fb"], [1, "#fdf6e2"]],
  golden: [[0, "#5f6cb8"], [0.3, "#9a86c8"], [0.55, "#e79aa8"], [0.78, "#ffb27a"], [0.93, "#ffd58c"], [1, "#fff0c4"]],
  cloudy: [[0, "#8fa5b8"], [0.45, "#b4c5d2"], [0.8, "#d9e3e8"], [1, "#eef0ec"]],
  night: [[0, "#141a45"], [0.4, "#283170"], [0.75, "#4b4f97"], [0.93, "#7a6fae"], [1, "#a487b4"]],
};

export const paintSky = (ctx: TPen, view: ISceneView, horizon: number, light: TDaylight) => {
  ctx.fillStyle = fillWith(ctx.createLinearGradient(0, Math.min(view.top, horizon - 620), 0, horizon + 40), SKIES[light]);
  ctx.fillRect(view.left, view.top, view.right - view.left, horizon + 60 - view.top);
};

/** 지평선에 걸린 해. 낮의 해보다 크고 붉고, 빛이 옆으로 길게 번진다 */
export const paintLowSun = (ctx: TPen, x: number, y: number, time: number) => {
  const breath = 1 + Math.sin(time * 0.7) * 0.02;
  ctx.save();
  ctx.translate(x, y);
  ctx.save();
  ctx.scale(1.7 * breath, 1);
  const halo = ctx.createRadialGradient(0, 0, 0, 0, 0, 380);
  fillWith(halo, [[0, "rgba(255, 236, 170, 0.95)"], [0.16, "rgba(255, 196, 112, 0.62)"], [0.42, "rgba(255, 142, 96, 0.26)"], [1, "rgba(255, 130, 110, 0)"]]);
  ctx.fillStyle = halo;
  ctx.fillRect(-380, -380, 760, 760);
  ctx.restore();
  const disc = ctx.createRadialGradient(0, -8, 4, 0, 0, 58);
  fillWith(disc, [[0, "#fffbe6"], [0.5, "#ffe9a4"], [0.86, "#ffb45c"], [1, "rgba(255, 158, 84, 0)"]]);
  ctx.fillStyle = disc;
  ctx.beginPath();
  ctx.arc(0, 0, 58, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
};

/** 해. 테두리 없이 가운데가 하얗게 타고 둘레로 빛이 번진다 */
export const paintSun = (ctx: TPen, x: number, y: number, time: number, isHazy: boolean) => {
  const breath = 1 + Math.sin(time * 0.8) * 0.02;
  const halo = ctx.createRadialGradient(x, y, 0, x, y, 330 * breath);
  const strength = isHazy ? 0.5 : 1;
  fillWith(halo, [[0, `rgba(255, 246, 206, ${0.95 * strength})`], [0.13, `rgba(255, 238, 178, ${0.6 * strength})`], [0.34, `rgba(255, 232, 170, ${0.22 * strength})`], [1, "rgba(255, 236, 190, 0)"]]);
  ctx.fillStyle = halo;
  ctx.fillRect(x - 330, y - 330, 660, 660);
  if (isHazy) return;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(time * 0.035);
  for (let i = 0; i < 12; i++) {
    ctx.rotate((Math.PI * 2) / 12);
    const length = (i % 2 ? 128 : 176) * (1 + Math.sin(time * 0.7 + i * 1.7) * 0.07);
    const ray = ctx.createLinearGradient(0, 0, length, 0);
    fillWith(ray, [[0, "rgba(255, 247, 214, 0)"], [0.3, "rgba(255, 247, 214, 0.26)"], [1, "rgba(255, 247, 214, 0)"]]);
    ctx.fillStyle = ray;
    ctx.beginPath();
    ctx.moveTo(30, -4);
    ctx.lineTo(length, -13);
    ctx.lineTo(length, 13);
    ctx.lineTo(30, 4);
    ctx.fill();
  }
  ctx.restore();
  const disc = ctx.createRadialGradient(x - 8, y - 10, 2, x, y, 42);
  fillWith(disc, [[0, "#ffffff"], [0.55, "#fff6cf"], [0.88, "#ffe48f"], [1, "rgba(255, 224, 130, 0)"]]);
  ctx.fillStyle = disc;
  ctx.beginPath();
  ctx.arc(x, y, 42, 0, Math.PI * 2);
  ctx.fill();
};

export const paintMoon = (ctx: TPen, x: number, y: number, path: Path2D) => {
  const halo = ctx.createRadialGradient(x, y, 10, x, y, 210);
  fillWith(halo, [[0, "rgba(222, 226, 255, 0.5)"], [0.3, "rgba(196, 204, 255, 0.2)"], [1, "rgba(180, 190, 255, 0)"]]);
  ctx.fillStyle = halo;
  ctx.fillRect(x - 210, y - 210, 420, 420);
  const face = ctx.createLinearGradient(x - 34, y - 20, x + 24, y + 34);
  fillWith(face, [[0, "#fffdf0"], [0.6, "#fff1c2"], [1, "#f3d79a"]]);
  ctx.fillStyle = face;
  ctx.fill(path);
};

const CLOUD = { width: 300, height: 150, kinds: 3, ratio: 1.4 };
const clouds = new Map<string, HTMLCanvasElement>();

/** 뭉게구름. 둥근 덩어리를 겹쳐 모양을 잡고, 덩어리마다 볕이 든 이마만 희게 띄운다. 그늘은 한 덩어리로 칠해야 비눗방울처럼 보이지 않는다 */
const cloudOf = (kind: number, light: TDaylight) => {
  const key = `${light}${kind}`;
  const made = clouds.get(key);
  if (made) return made;
  const canvas = canvasOf(CLOUD.width * CLOUD.ratio, CLOUD.height * CLOUD.ratio);
  const ctx = canvas.getContext("2d")!;
  ctx.scale(CLOUD.ratio, CLOUD.ratio);
  const random = seeded(kind * 97 + 5);
  const base = CLOUD.height * 0.76;
  const [lit, body, under] = light === "night" ? ["176, 184, 232", "120, 128, 194", "82, 88, 156"] : light === "golden" ? ["255, 232, 196", "250, 190, 176", "168, 122, 186"] : light === "cloudy" ? ["252, 253, 254", "224, 231, 237", "184, 197, 210"] : ["255, 255, 255", "240, 247, 255", "188, 214, 243"];
  const puffs = Array.from({ length: 30 }, (_, index) => {
    const across = (index / 29) * 2 - 1 + (random() - 0.5) * 0.16;
    const dome = Math.sqrt(Math.max(0, 1 - across * across));
    const r = 13 + dome * 25 * (0.6 + random() * 0.5);
    return { x: CLOUD.width / 2 + across * (CLOUD.width / 2 - 40), y: base - r * 0.55 - dome * 46 * random(), r };
  }).sort((a, b) => a.y - b.y);
  const soften = (x: number, y: number, r: number, color: string, alpha: number, core: number) => {
    ctx.fillStyle = fillWith(ctx.createRadialGradient(x, y, r * core, x, y, r), [[0, `rgba(${color}, ${alpha})`], [1, `rgba(${color}, 0)`]]);
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  };
  for (const { x, y, r } of puffs) soften(x, y, r * 1.06, body, 1, 0.78);
  ctx.globalCompositeOperation = "source-atop";
  ctx.fillStyle = fillWith(ctx.createLinearGradient(0, base - 66, 0, base + 4), [[0, `rgba(${under}, 0)`], [0.55, `rgba(${under}, 0.34)`], [1, `rgba(${under}, 0.95)`]]);
  ctx.fillRect(0, 0, CLOUD.width, CLOUD.height);
  for (const { x, y, r } of puffs) {
    soften(x - r * 0.1, y + r * 0.5, r * 0.95, under, 0.26, 0);
    soften(x + r * 0.2, y - r * 0.34, r * 0.82, lit, 0.92, 0.1);
  }
  ctx.globalCompositeOperation = "destination-out";
  ctx.fillStyle = fillWith(ctx.createLinearGradient(0, base - 12, 0, base + 16), [[0, "rgba(0, 0, 0, 0)"], [1, "#000"]]);
  ctx.fillRect(0, base - 12, CLOUD.width, CLOUD.height);
  clouds.set(key, canvas);
  return canvas;
};

export const paintCloud = (ctx: TPen, x: number, y: number, scale: number, kind: number, light: TDaylight) => {
  const [width, height] = [CLOUD.width * scale, CLOUD.height * scale];
  ctx.drawImage(cloudOf(kind % CLOUD.kinds, light), x - width / 2, y - height * 0.76, width, height);
};

/** 지평선에 깔린 옅은 안개. 먼 언덕과 땅이 만나는 줄을 푼다 */
export const paintHaze = (ctx: TPen, view: ISceneView, y: number, light: TDaylight) => {
  const color = light === "night" ? "126, 122, 190" : light === "golden" ? "255, 206, 150" : light === "cloudy" ? "226, 233, 236" : "240, 248, 236";
  ctx.fillStyle = fillWith(ctx.createLinearGradient(0, y - 90, 0, y + 70), [[0, `rgba(${color}, 0)`], [0.55, `rgba(${color}, 0.5)`], [1, `rgba(${color}, 0)`]]);
  ctx.fillRect(view.left, y - 90, view.right - view.left, 160);
};
