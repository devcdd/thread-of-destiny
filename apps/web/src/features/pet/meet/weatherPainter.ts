import { canvasOf } from "@/features/pet/gpu/lightOnce";
import type { TSky } from "@/features/pet/stageRoom";
import { seeded } from "./random";
import type { ISceneView } from "./venuePieces";

/** 바깥 장소에 내리는 비와 눈, 궂은 날의 빛. 비와 눈은 캐릭터보다 앞에 내린다 */

type TPen = CanvasRenderingContext2D;
export type TKind = TSky["kind"];

/** 해가 가려진 날 장면에 곱하는 색. 맑은 날에는 곱하지 않는다 */
const GLOOMS: Partial<Record<TKind, string>> = { cloudy: "#e4e8f0", rain: "#a6b4ce", snow: "#dfe6f4" };
/** 곱할 수 없는 위 canvas에는 비슷하게 어두워지는 막을 그림 위에만 덮는다 */
const VEILS: Partial<Record<TKind, string>> = { cloudy: "rgba(70, 84, 120, 0.08)", rain: "rgba(46, 60, 98, 0.24)", snow: "rgba(90, 104, 150, 0.1)" };

/** 불을 켜 두는 궂은 날에 곱하는 색 */
export const GLOOM_WITH_LAMPS: Partial<Record<TKind, string>> = { rain: GLOOMS.rain, snow: GLOOMS.snow };

export const dimWeather = (ctx: TPen, view: ISceneView, kind: TKind, isOver: boolean) => {
  const color = (isOver ? VEILS : GLOOMS)[kind];
  if (!color) return;
  ctx.save();
  ctx.globalCompositeOperation = isOver ? "source-atop" : "multiply";
  ctx.fillStyle = color;
  ctx.fillRect(view.left, view.top, view.right - view.left, view.bottom - view.top);
  ctx.restore();
};

/** 노을빛을 장면에 입힌다. 해에 가까운 쪽은 불그스름하게 달아오르고 먼 쪽은 보랏빛으로 가라앉는다 */
export const warmGolden = (ctx: TPen, view: ISceneView, sun: { x: number; y: number }, isSnow: boolean, isOver: boolean) => {
  const [width, height] = [view.right - view.left, view.bottom - view.top];
  const reach = Math.hypot(width, height);
  const wash = ctx.createRadialGradient(sun.x, sun.y, 0, sun.x, sun.y, reach);
  ctx.save();
  if (isOver) {
    wash.addColorStop(0, "rgba(255, 150, 70, 0.2)");
    wash.addColorStop(1, "rgba(120, 70, 130, 0.2)");
    ctx.globalCompositeOperation = "source-atop";
  } else {
    // 눈에 주황을 곱하면 모래처럼 보인다.
    const [near, middle, far] = isSnow ? ["#ffeee6", "#ffd3dc", "#cdb9ea"] : ["#fff0dc", "#ffd6b4", "#d9b4c4"];
    wash.addColorStop(0, near!);
    wash.addColorStop(0.45, middle!);
    wash.addColorStop(1, far!);
    ctx.globalCompositeOperation = "multiply";
  }
  ctx.fillStyle = wash;
  ctx.fillRect(view.left, view.top, width, height);
  if (!isOver) {
    const flare = ctx.createRadialGradient(sun.x, sun.y, 0, sun.x, sun.y, reach * 0.7);
    flare.addColorStop(0, "rgba(255, 170, 90, 0.34)");
    flare.addColorStop(1, "rgba(255, 130, 90, 0)");
    ctx.globalCompositeOperation = "screen";
    ctx.fillStyle = flare;
    ctx.fillRect(view.left, view.top, width, height);
  }
  ctx.restore();
};

/** 겹마다 가까울수록 크고 빠르며, 화면을 움직이면 더 많이 밀린다 */
const LAYERS = [
  { count: 72, k: 0.55, drag: 0.5, alpha: 0.34 },
  { count: 56, k: 0.85, drag: 0.8, alpha: 0.5 },
  { count: 30, k: 1.35, drag: 1.15, alpha: 0.66 },
] as const;
const DROPS = (() => {
  const random = seeded(47);
  return LAYERS.map(({ count }) => Array.from({ length: count }, () => ({ x: random(), y: random(), pace: 0.82 + random() * 0.36, turn: random() * 6.3 })));
})();

const wrap = (value: number, size: number) => ((value % size) + size) % size;

const drawRain = (ctx: TPen, view: ISceneView, time: number, isNight: boolean) => {
  const [width, height] = [view.right - view.left + 120, view.bottom - view.top + 160];
  ctx.lineCap = "round";
  for (const [index, { k, drag, alpha }] of LAYERS.entries()) {
    ctx.strokeStyle = isNight ? `rgba(150, 176, 240, ${alpha * 0.72})` : `rgba(232, 244, 255, ${alpha})`;
    ctx.lineWidth = 1.1 + k * 1.1;
    ctx.beginPath();
    for (const { x, y, pace } of DROPS[index]!) {
      const top = view.top - 80 + wrap(y * height + time * 1150 * (0.7 + k * 0.4) * pace, height);
      const left = view.left - 60 + wrap(x * width - view.left * drag - (top - view.top) * 0.12, width);
      ctx.moveTo(left, top);
      ctx.lineTo(left - 5 * k, top + 40 * k);
    }
    ctx.stroke();
  }
};

/** 땅에 떨어진 빗방울이 튀는 자리. 장소에 붙어 있어서 화면을 움직여도 밀리지 않는다 */
const drawSplashes = (ctx: TPen, view: ISceneView, time: number, isNight: boolean) => {
  const CELL = 84;
  ctx.strokeStyle = isNight ? "#8fa6e0" : "#f4faff";
  ctx.lineWidth = 1.6;
  for (let column = Math.floor(view.left / CELL); column * CELL < view.right; column++)
    for (let row = 0; row < 5; row++) {
      const seed = column * 7.13 + row * 3.71;
      const beat = time * (1.5 + (Math.abs(Math.sin(seed * 5.3)) % 1) * 0.7) + seed;
      const round = Math.floor(beat);
      const t = beat - round;
      if (t > 0.5) continue;
      const x = (column + Math.abs(Math.sin(seed + round * 12.7))) * CELL;
      const y = 632 + row * 78 + Math.abs(Math.sin(seed * 2.1 + round * 4.1)) * 70;
      const near = 0.6 + row * 0.16;
      ctx.globalAlpha = (1 - t * 2) * 0.7;
      ctx.beginPath();
      ctx.ellipse(x, y, (3 + t * 24) * near, (1.2 + t * 8) * near, 0, 0, Math.PI * 2);
      if (t < 0.24) {
        const up = Math.sin((t / 0.24) * Math.PI) * 11 * near;
        ctx.moveTo(x - 4 * near, y - up * 0.4);
        ctx.lineTo(x - 7 * near, y - up);
        ctx.moveTo(x + 4 * near, y - up * 0.4);
        ctx.lineTo(x + 7 * near, y - up);
      }
      ctx.stroke();
    }
  ctx.globalAlpha = 1;
};

/** 눈송이의 크기와 흐린 정도. 카메라에 가까운 것은 크고 초점이 맞지 않는다 */
const FLAKES = [
  { size: 1.5, alpha: 0.6, isSoft: false },
  { size: 2.7, alpha: 0.88, isSoft: false },
  { size: 8.5, alpha: 0.62, isSoft: true },
] as const;
const SOFT_FLAKE = 40;
const softFlakes = new Map<string, HTMLCanvasElement>();

const softFlakeOf = (tint: string) => {
  const made = softFlakes.get(tint);
  if (made) return made;
  const canvas = canvasOf(SOFT_FLAKE, SOFT_FLAKE);
  const pen = canvas.getContext("2d")!;
  const middle = SOFT_FLAKE / 2;
  const light = pen.createRadialGradient(middle, middle, 0, middle, middle, middle);
  for (const [at, alpha] of [[0, 0.95], [0.4, 0.8], [0.72, 0.3], [1, 0]] as const) light.addColorStop(at, `rgba(${tint}, ${alpha})`);
  pen.fillStyle = light;
  pen.fillRect(0, 0, SOFT_FLAKE, SOFT_FLAKE);
  softFlakes.set(tint, canvas);
  return canvas;
};

const drawSnow = (ctx: TPen, view: ISceneView, time: number, isNight: boolean, share: number) => {
  const [width, height] = [view.right - view.left + 120, view.bottom - view.top + 60];
  const tint = isNight ? "212, 222, 255" : "255, 255, 255";
  for (const [index, { k, drag }] of LAYERS.entries()) {
    const { size, alpha, isSoft } = FLAKES[index]!;
    ctx.fillStyle = `rgba(${tint}, ${alpha})`;
    ctx.globalAlpha = isSoft ? alpha : 1;
    ctx.beginPath();
    const drops = DROPS[index]!;
    for (const { x, y, pace, turn } of drops.slice(0, drops.length * share)) {
      const top = view.top - 30 + wrap(y * height + time * 62 * (0.6 + k * 0.6) * pace, height);
      const left = view.left - 60 + wrap(x * width - view.left * drag + Math.sin(time * 0.9 * pace + turn) * 22 * k, width);
      const r = size * (0.2 + pace * 0.8);
      if (isSoft) ctx.drawImage(softFlakeOf(tint), left - r, top - r, r * 2, r * 2);
      else {
        ctx.moveTo(left + r, top);
        ctx.arc(left, top, r, 0, Math.PI * 2);
      }
    }
    ctx.fill();
  }
  ctx.globalAlpha = 1;
};

/** share는 내리는 눈의 양이다. 1이면 펑펑 온다 */
export const drawWeather = (ctx: TPen, view: ISceneView, kind: TKind, time: number, isNight: boolean, share = 1) => {
  if (kind !== "rain" && kind !== "snow") return;
  ctx.save();
  if (kind === "rain") {
    drawSplashes(ctx, view, time, isNight);
    drawRain(ctx, view, time, isNight);
  } else drawSnow(ctx, view, time, isNight, share);
  ctx.restore();
};
