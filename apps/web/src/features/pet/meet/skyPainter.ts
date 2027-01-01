import { PROP_INK, PROP_LINE } from "@/features/pet/gpu/propLook";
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

/** 위에서부터 하늘을 나누는 층. 이웃한 층은 한 톤 차이라 경계가 선으로 보이지 않는다 */
const SKIES: Record<TDaylight, TStops> = {
  day: [[0, "#8fc2e2"], [0.34, "#a3cfe8"], [0.58, "#b9dcec"], [0.78, "#cfe7ee"], [0.92, "#e4f0ec"]],
  golden: [[0, "#a9abcf"], [0.28, "#bdb0cb"], [0.5, "#d6bcc4"], [0.68, "#eac9b7"], [0.84, "#f4d6b0"], [0.95, "#f8e4c2"]],
  cloudy: [[0, "#a9b8c3"], [0.4, "#bac7cf"], [0.68, "#cbd5d9"], [0.88, "#dce2e2"]],
  night: [[0, "#313759"], [0.34, "#3c4267"], [0.6, "#4c4f76"], [0.8, "#605e85"], [0.94, "#777094"]],
};

/** 층의 경계를 완만하게 굽은 선으로 잇는다 */
const bandPath = (view: ISceneView, y: number, bottom: number) => {
  const path = new Path2D();
  path.moveTo(view.left, bottom);
  for (let x = Math.floor(view.left / 40) * 40; x < view.right + 40; x += 40) path.lineTo(x, y + Math.sin(x * 0.0052 + y * 0.02) * 7);
  path.lineTo(view.right + 40, bottom);
  path.closePath();
  return path;
};

export const paintSky = (ctx: TPen, view: ISceneView, horizon: number, light: TDaylight) => {
  const [top, bottom] = [Math.min(view.top, horizon - 620), horizon + 40];
  for (const [at, color] of SKIES[light]) {
    ctx.fillStyle = color;
    if (at === 0) ctx.fillRect(view.left, view.top, view.right - view.left, horizon + 60 - view.top);
    else ctx.fill(bandPath(view, top + (bottom - top) * at, horizon + 60));
  }
};

/** 해와 달. 평평한 원을 그리고 둘레에 옅은 고리를 두른다 */
const paintOrb = (ctx: TPen, x: number, y: number, r: number, color: string, rings: readonly (readonly [reach: number, tint: string])[]) => {
  const circle = (reach: number, fill: string) => {
    ctx.fillStyle = fill;
    ctx.beginPath();
    ctx.arc(x, y, reach, 0, Math.PI * 2);
    ctx.fill();
  };
  for (const [reach, tint] of rings) circle(reach, tint);
  if (!color) return;
  circle(r, color);
  ctx.strokeStyle = PROP_INK;
  ctx.lineWidth = PROP_LINE;
  ctx.globalAlpha = 0.6;
  ctx.stroke();
  ctx.globalAlpha = 1;
};

/** 지평선에 걸린 해. 낮의 해보다 크고 붉다 */
export const paintLowSun = (ctx: TPen, x: number, y: number, time: number) => {
  const breath = 1 + Math.sin(time * 0.7) * 0.02;
  paintOrb(ctx, x, y, 50, "#fbdc9c", [[250 * breath, "rgba(255, 226, 170, 0.16)"], [158 * breath, "rgba(255, 226, 170, 0.22)"], [88 * breath, "rgba(255, 232, 180, 0.4)"]]);
};

/** 낮의 해. 구름이 끼면 해는 가려지고 밝은 고리만 비친다 */
export const paintSun = (ctx: TPen, x: number, y: number, time: number, isHazy: boolean) => {
  const breath = 1 + Math.sin(time * 0.8) * 0.02;
  if (isHazy) return paintOrb(ctx, x, y, 0, "", [[120 * breath, "rgba(250, 244, 222, 0.22)"], [66 * breath, "rgba(250, 244, 222, 0.34)"]]);
  paintOrb(ctx, x, y, 38, "#f8e2a2", [[128 * breath, "rgba(252, 243, 212, 0.2)"], [74 * breath, "rgba(252, 243, 212, 0.36)"]]);
};

export const paintMoon = (ctx: TPen, x: number, y: number, path: Path2D) => {
  paintOrb(ctx, x, y, 0, "", [[132, "rgba(206, 208, 240, 0.1)"], [76, "rgba(214, 214, 240, 0.16)"]]);
  ctx.fillStyle = "#f7ecc9";
  ctx.fill(path);
  ctx.strokeStyle = PROP_INK;
  ctx.lineWidth = PROP_LINE;
  ctx.stroke(path);
};

const CLOUD = { width: 300, height: 150, kinds: 3, ratio: 1.4 };
const clouds = new Map<string, HTMLCanvasElement>();

/** 뭉게구름. 둥근 덩어리를 겹친 평평한 면 하나에 밑그늘 한 톤을 두고 옅은 선을 두른다 */
const cloudOf = (kind: number, light: TDaylight) => {
  const key = `${light}${kind}`;
  const made = clouds.get(key);
  if (made) return made;
  const canvas = canvasOf(CLOUD.width * CLOUD.ratio, CLOUD.height * CLOUD.ratio);
  const ctx = canvas.getContext("2d")!;
  ctx.scale(CLOUD.ratio, CLOUD.ratio);
  const random = seeded(kind * 97 + 5);
  const base = CLOUD.height * 0.76;
  const [body, under, line] = ({ night: ["#8f93ab", "#787c96", "#585c78"], golden: ["#fbe6d3", "#e9c3bd", "#b3898f"], cloudy: ["#eef0ef", "#d3dadf", "#9ba6ae"], day: ["#fbfaf6", "#dbe7ee", "#9fb0bd"] } as const)[light];
  const lobes = Array.from({ length: 8 }, (_, index) => {
    const across = (index / 7) * 2 - 1;
    const dome = Math.sqrt(Math.max(0, 1 - across * across * 0.86));
    const r = 13 + dome * 25 * (0.5 + random() * 0.6);
    return { x: CLOUD.width / 2 + across * (CLOUD.width / 2 - 34), y: base - r * 0.7 - dome ** 3 * 30, r };
  });
  const shape = (shift: number, lift: number, shrink: number) => {
    const path = new Path2D();
    for (const { x, y, r } of lobes) {
      path.moveTo(x + shift + r - shrink, y - lift);
      path.arc(x + shift, y - lift, r - shrink, 0, Math.PI * 2);
    }
    path.rect(lobes[0]!.x, base - 30 - lift, lobes.at(-1)!.x - lobes[0]!.x, 30);
    path.rect(lobes[2]!.x, base - 52 - lift, lobes[5]!.x - lobes[2]!.x, 30);
    return path;
  };
  // 밑변은 한 줄로 가지런히 자른다.
  const clipped = (height: number, draw: () => void) => {
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, CLOUD.width, height);
    ctx.clip();
    draw();
    ctx.restore();
  };
  clipped(base + 1.4, () => {
    ctx.fillStyle = ctx.strokeStyle = line;
    ctx.lineWidth = 2.8;
    ctx.fill(shape(0, 0, 0));
    ctx.stroke(shape(0, 0, 0));
  });
  clipped(base, () => {
    ctx.fillStyle = under;
    ctx.fill(shape(0, 0, 0));
    ctx.clip(shape(0, 0, 0));
    ctx.fillStyle = body;
    ctx.fill(shape(3, 11, 0));
  });
  clouds.set(key, canvas);
  return canvas;
};

export const paintCloud = (ctx: TPen, x: number, y: number, scale: number, kind: number, light: TDaylight) => {
  const [width, height] = [CLOUD.width * scale, CLOUD.height * scale];
  ctx.drawImage(cloudOf(kind % CLOUD.kinds, light), x - width / 2, y - height * 0.76, width, height);
};

/** 지평선에 깔린 옅은 띠. 먼 언덕과 땅이 만나는 줄을 가른다 */
export const paintHaze = (ctx: TPen, view: ISceneView, y: number, light: TDaylight) => {
  ctx.fillStyle = light === "night" ? "rgba(136, 134, 170, 0.18)" : light === "golden" ? "rgba(247, 223, 180, 0.3)" : "rgba(240, 242, 232, 0.3)";
  ctx.fillRect(view.left, y - 20, view.right - view.left, 22);
};
