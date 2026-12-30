import { canvasOf } from "@/features/pet/gpu/lightOnce";
import { seeded } from "./random";
import type { TDaylight } from "./skyPainter";
import type { ISceneView } from "./venuePieces";

/**
 * 만나기 뒤쪽에 펼쳐진 바다와 호수. 잔물결은 옆으로 이어지는 띠 두 장에 구워 두고 서로 다른 빠르기로 흘린다.
 * 멀리 있는 물결은 작고 촘촘하고, 물가로 올수록 크고 드물다
 */

type TPen = CanvasRenderingContext2D;
type TStops = readonly (readonly [at: number, color: string])[];

export type TWaterKind = "sea" | "lake";

const BAND = { width: 900, height: 150, ratio: 1.4 };

const COLORS: Record<TWaterKind, Record<TDaylight, TStops>> = {
  sea: {
    day: [[0, "#9ed8f2"], [0.07, "#4fa9e0"], [0.4, "#3fa4de"], [0.72, "#5cc3e2"], [1, "#a8ece2"]],
    golden: [[0, "#ffce96"], [0.08, "#e79a8c"], [0.38, "#a77fb4"], [0.72, "#7f8cc4"], [1, "#c3bcd2"]],
    cloudy: [[0, "#b4c8d4"], [0.08, "#7f9fb4"], [0.5, "#7fa6b8"], [1, "#b4d2d2"]],
    night: [[0, "#5d679f"], [0.08, "#2c3b78"], [0.5, "#2f4b86"], [1, "#5a86a4"]],
  },
  lake: {
    day: [[0, "#a9dcc8"], [0.12, "#6fc0c8"], [0.45, "#56b4d2"], [0.78, "#74cbd8"], [1, "#b4ebdd"]],
    golden: [[0, "#f3c492"], [0.12, "#d99a94"], [0.45, "#a084b0"], [0.78, "#8a92be"], [1, "#c2bfce"]],
    cloudy: [[0, "#a9bfbc"], [0.15, "#86a7ae"], [0.6, "#8fb2ba"], [1, "#b8d2cc"]],
    night: [[0, "#4a5a80"], [0.12, "#2b4470"], [0.55, "#2f5480"], [1, "#58889c"]],
  },
};

const bands = new Map<string, HTMLCanvasElement>();

/** 초승달처럼 가운데가 도톰한 물결 하나 */
const crest = (ctx: TPen, x: number, y: number, half: number, thick: number) => {
  ctx.moveTo(x - half, y);
  ctx.quadraticCurveTo(x, y - thick * 2.4, x + half, y);
  ctx.quadraticCurveTo(x, y - thick * 0.4, x - half, y);
};

const bandOf = (kind: TWaterKind, light: TDaylight, layer: number) => {
  const key = `${kind} ${light} ${layer}`;
  const made = bands.get(key);
  if (made) return made;
  const canvas = canvasOf(BAND.width * BAND.ratio, BAND.height * BAND.ratio);
  const ctx = canvas.getContext("2d")!;
  ctx.scale(BAND.ratio, BAND.ratio);
  const random = seeded(layer * 41 + (kind === "sea" ? 7 : 19));
  const [bright, dark] = light === "night" ? ["176, 200, 255", "18, 26, 74"] : light === "golden" ? ["255, 226, 178", "92, 66, 132"] : light === "cloudy" ? ["244, 250, 252", "76, 104, 126"] : ["255, 255, 255", "22, 98, 172"];
  const isSea = kind === "sea";
  for (let i = 0; i < (isSea ? 420 : 300); i++) {
    const near = random() ** 1.5;
    const y = 4 + near * (BAND.height - 10);
    const half = (5 + random() * 12) * (0.35 + near * 1.9) * (isSea ? 1 : 1.25);
    const thick = (0.5 + random() * 0.8) * (0.5 + near * 1.9) * (isSea ? 1 : 0.62);
    const x = random() * BAND.width;
    const isDark = random() > 0.56;
    ctx.fillStyle = isDark ? `rgba(${dark}, ${0.1 + random() * 0.16})` : `rgba(${bright}, ${(0.18 + random() * 0.5) * (light === "night" ? 0.6 : 1)})`;
    ctx.beginPath();
    for (const dx of [0, -BAND.width, BAND.width]) if (x + dx > -80 && x + dx < BAND.width + 80) crest(ctx, x + dx, y, half, thick);
    ctx.fill();
  }
  bands.set(key, canvas);
  return canvas;
};

const GLINTS = (() => {
  const random = seeded(83);
  return Array.from({ length: 120 }, () => ({ side: (random() + random() - 1) * 1, near: random() ** 0.8, beat: random() * 6.3, speed: 1.6 + random() * 2.6 }));
})();

export const paintWater = (ctx: TPen, view: ISceneView, { kind, light, horizon, shore, time, orbX }: { kind: TWaterKind; light: TDaylight; horizon: number; shore: number; time: number; orbX: number }) => {
  const depth = shore - horizon;
  const width = view.right - view.left;
  const fill = ctx.createLinearGradient(0, horizon, 0, shore);
  for (const [at, color] of COLORS[kind][light]) fill.addColorStop(at, color);
  ctx.fillStyle = fill;
  ctx.fillRect(view.left, horizon, width, depth + 60);
  const pace = kind === "sea" ? 1 : 0.35;
  for (const layer of [0, 1]) {
    const shift = (layer ? 1 : -1) * time * (layer ? 7 : 10) * pace + Math.sin(time * 0.5 + layer) * 8 * pace;
    const bob = Math.sin(time * 0.9 * pace + layer * 2.2) * 2 * pace;
    const first = Math.floor((view.left - shift) / BAND.width);
    for (let i = first; i * BAND.width + shift < view.right; i++) ctx.drawImage(bandOf(kind, light, layer), i * BAND.width + shift, horizon + 2 + bob, BAND.width, depth + 14);
  }
  // 해와 달 아래에 부서지는 빛. 물가로 올수록 넓게 퍼진다.
  if (light !== "cloudy") {
    const path = ctx.createLinearGradient(orbX - 150, 0, orbX + 150, 0);
    const glow = light === "night" ? "210, 220, 255" : light === "golden" ? "255, 206, 120" : "255, 250, 222";
    path.addColorStop(0, `rgba(${glow}, 0)`);
    path.addColorStop(0.5, `rgba(${glow}, ${light === "night" ? 0.42 : light === "golden" ? 0.78 : 0.34})`);
    path.addColorStop(1, `rgba(${glow}, 0)`);
    ctx.fillStyle = path;
    ctx.fillRect(orbX - 150, horizon, 300, depth + 20);
    ctx.fillStyle = light === "night" ? "#e6ebff" : light === "golden" ? "#ffe9b0" : "#fffdf0";
    for (const { side, near, beat, speed } of GLINTS) {
      const shine = Math.sin(time * speed + beat);
      if (shine < 0.05) continue;
      ctx.globalAlpha = shine * 0.95;
      ctx.beginPath();
      const [x, y, half] = [orbX + side * (26 + near * 118), horizon + 4 + near * depth * 0.94, (3 + near * 15) * (0.6 + shine * 0.4)];
      crest(ctx, x, y, half, 0.9 + near * 2);
      crest(ctx, x, y - 0.6, half, -0.4 - near * 0.9);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }
  // 수평선은 하늘과 섞여 흐려진다.
  const mist = ctx.createLinearGradient(0, horizon - 5, 0, horizon + 9);
  const pale = light === "night" ? "150, 150, 206" : light === "golden" ? "255, 220, 164" : "244, 250, 246";
  mist.addColorStop(0, `rgba(${pale}, 0)`);
  mist.addColorStop(0.4, `rgba(${pale}, 0.7)`);
  mist.addColorStop(1, `rgba(${pale}, 0)`);
  ctx.fillStyle = mist;
  ctx.fillRect(view.left, horizon - 5, width, 14);
};

const NET = { width: 260, height: 150, ratio: 1 };
let net: HTMLCanvasElement | undefined;

/** 물 밑에 어른거리는 빛그물. 흩어 놓은 점까지의 거리 차이가 작은 자리가 그물코의 줄이 된다 */
const netOf = () => {
  if (net) return net;
  net = canvasOf(NET.width * NET.ratio, NET.height * NET.ratio);
  const ctx = net.getContext("2d")!;
  const random = seeded(61);
  const points = Array.from({ length: 26 }, () => [random() * NET.width, random() * NET.height] as const);
  const pixels = ctx.createImageData(net.width, net.height);
  for (let row = 0, at = 3; row < net.height; row++)
    for (let column = 0; column < net.width; column++, at += 4) {
      let [first, second] = [1e9, 1e9];
      for (const [px, py] of points) {
        // 네 변이 맞은편과 이어지게 가까운 쪽으로 돌려 잰다.
        const dx = Math.abs(px - column) > NET.width / 2 ? NET.width - Math.abs(px - column) : Math.abs(px - column);
        const dy = (Math.abs(py - row) > NET.height / 2 ? NET.height - Math.abs(py - row) : Math.abs(py - row)) * 1.7;
        const far = Math.hypot(dx, dy);
        if (far < first) [first, second] = [far, first];
        else if (far < second) second = far;
      }
      pixels.data[at - 3] = pixels.data[at - 2] = pixels.data[at - 1] = 255;
      pixels.data[at] = 230 * Math.max(0, 1 - (second - first) / 6) ** 1.6;
    }
  ctx.putImageData(pixels, 0, 0);
  return net;
};

export interface IPool {
  x: number;
  y: number;
  rx: number;
  ry: number;
  /** 가장자리의 얕은 물색과 가운데의 깊은 물색 */
  shallow: string;
  deep: string;
}

/** 웅덩이와 온천의 물. 테두리 그림 위에 덮어 그린다 */
export const paintPool = (ctx: TPen, { x, y, rx, ry, shallow, deep }: IPool, time: number, isNight: boolean) => {
  ctx.save();
  const shape = new Path2D();
  shape.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  ctx.clip(shape);
  ctx.save();
  ctx.translate(x, y - ry * 0.12);
  ctx.scale(1, ry / rx);
  const fill = ctx.createRadialGradient(0, 0, rx * 0.1, 0, 0, rx * 1.04);
  fill.addColorStop(0, deep);
  fill.addColorStop(0.62, deep);
  fill.addColorStop(1, shallow);
  ctx.fillStyle = fill;
  ctx.fillRect(-rx * 1.1, -rx * 1.3, rx * 2.2, rx * 2.6);
  ctx.restore();
  const image = netOf();
  for (const [layer, alpha] of [[0, 0.32], [1, 0.22]] as const) {
    const [dx, dy] = [(layer ? -1 : 1) * time * 5 + layer * 90, Math.sin(time * 0.4 + layer * 2) * 6 + layer * 40];
    ctx.globalAlpha = alpha * (isNight ? 0.5 : 1);
    const [startX, startY] = [x - rx - NET.width + (((dx % NET.width) + NET.width) % NET.width), y - ry - NET.height + (((dy % NET.height) + NET.height) % NET.height)];
    for (let left = startX; left < x + rx; left += NET.width) for (let top = startY; top < y + ry; top += NET.height) ctx.drawImage(image, left, top, NET.width, NET.height);
  }
  ctx.globalAlpha = 1;
  // 뒤쪽 물가가 드리우는 그늘과 앞쪽 물가에 비치는 하늘
  const shade = ctx.createLinearGradient(0, y - ry, 0, y + ry);
  shade.addColorStop(0, "rgba(18, 66, 92, 0.42)");
  shade.addColorStop(0.26, "rgba(18, 66, 92, 0)");
  shade.addColorStop(0.7, "rgba(255, 255, 255, 0)");
  shade.addColorStop(1, `rgba(255, 255, 255, ${isNight ? 0.08 : 0.34})`);
  ctx.fillStyle = shade;
  ctx.fillRect(x - rx, y - ry, rx * 2, ry * 2);
  ctx.lineCap = "round";
  for (let index = 0; index < 7; index++) {
    const drift = Math.sin(time * 0.7 + index * 2.1);
    const at = { x: x + rx * (-0.66 + ((index * 0.37) % 1.34)) + drift * 12, y: y + ry * (-0.3 + ((index * 0.29) % 1.05)) };
    ctx.strokeStyle = `rgba(255, 255, 255, ${(0.3 + drift * 0.16) * (isNight ? 0.5 : 1)})`;
    ctx.lineWidth = 1.6 + (index % 3) * 0.6;
    ctx.beginPath();
    ctx.moveTo(at.x - 16 - index, at.y);
    ctx.quadraticCurveTo(at.x, at.y - 3.4, at.x + 16 + index, at.y);
    ctx.stroke();
  }
  ctx.restore();
};

const SHEET_FALL = { width: 260, height: 300 };
let fall: HTMLCanvasElement | undefined;
/** 떨어지는 물줄기 한 장. 위아래가 이어진다 */
const fallOf = () => {
  if (fall) return fall;
  fall = canvasOf(SHEET_FALL.width, SHEET_FALL.height);
  const ctx = fall.getContext("2d")!;
  const random = seeded(37);
  ctx.lineCap = "round";
  for (let i = 0; i < 230; i++) {
    const x = random() * SHEET_FALL.width;
    const y = random() * SHEET_FALL.height;
    const long = 40 + random() * 170;
    const isDark = random() > 0.6;
    ctx.strokeStyle = isDark ? `rgba(74, 150, 196, ${0.1 + random() * 0.2})` : `rgba(255, 255, 255, ${0.2 + random() * 0.6})`;
    ctx.lineWidth = 0.8 + random() * 3.4;
    for (const dy of [0, -SHEET_FALL.height]) {
      ctx.beginPath();
      ctx.moveTo(x, y + dy);
      ctx.quadraticCurveTo(x + (random() - 0.5) * 3, y + dy + long / 2, x, y + dy + long);
      ctx.stroke();
    }
  }
  return fall;
};

let puff: HTMLCanvasElement | undefined;
const puffOf = () => {
  if (puff) return puff;
  puff = canvasOf(96, 96);
  const ctx = puff.getContext("2d")!;
  const soft = ctx.createRadialGradient(48, 48, 2, 48, 48, 48);
  soft.addColorStop(0, "rgba(255, 255, 255, 0.95)");
  soft.addColorStop(0.45, "rgba(255, 255, 255, 0.5)");
  soft.addColorStop(1, "rgba(255, 255, 255, 0)");
  ctx.fillStyle = soft;
  ctx.fillRect(0, 0, 96, 96);
  return puff;
};

/** 폭포 한 줄기와 발치에 이는 물보라 */
export const paintFalls = (ctx: TPen, { left, right, top, bottom }: ISceneView, time: number, isNight: boolean) => {
  const height = bottom - top;
  const shape = new Path2D();
  shape.moveTo(left, top - 4);
  shape.bezierCurveTo(left - 5, top + height * 0.34, left - 16, top + height * 0.68, left - 32, bottom);
  shape.quadraticCurveTo((left + right) / 2, bottom + 26, right + 32, bottom);
  shape.bezierCurveTo(right + 16, top + height * 0.68, right + 5, top + height * 0.34, right, top - 4);
  shape.closePath();
  ctx.save();
  ctx.clip(shape);
  const base = ctx.createLinearGradient(0, top, 0, bottom);
  for (const [at, color] of isNight ? ([[0, "#6f8fc0"], [0.1, "#8fb0d8"], [0.7, "#a9c6e4"], [1, "#d6e6f6"]] as const) : ([[0, "#7cc6e4"], [0.08, "#b4e2f2"], [0.6, "#cdeef8"], [1, "#ffffff"]] as const)) base.addColorStop(at, color);
  ctx.fillStyle = base;
  ctx.fillRect(left - 40, top - 6, right - left + 80, height + 22);
  const image = fallOf();
  for (const [layer, speed, alpha] of [[0, 330, 0.9], [1, 470, 0.7]] as const) {
    ctx.globalAlpha = alpha;
    const wide = right - left + 72;
    const shift = (time * speed) % SHEET_FALL.height;
    for (let y = top - SHEET_FALL.height + shift; y < bottom; y += SHEET_FALL.height)
      if (layer) ctx.drawImage(image, left - 36, y, wide, SHEET_FALL.height);
      else {
        ctx.save();
        ctx.translate(right + 36, y);
        ctx.scale(-1, 1);
        ctx.drawImage(image, 0, 0, wide, SHEET_FALL.height);
        ctx.restore();
      }
  }
  ctx.globalAlpha = 1;
  // 가운데가 앞으로 불룩하게 보이도록 양옆을 누른다.
  const round = ctx.createLinearGradient(left - 26, 0, right + 26, 0);
  round.addColorStop(0, "rgba(40, 96, 140, 0.5)");
  round.addColorStop(0.2, "rgba(40, 96, 140, 0.05)");
  round.addColorStop(0.62, "rgba(255, 255, 255, 0.22)");
  round.addColorStop(0.86, "rgba(40, 96, 140, 0.04)");
  round.addColorStop(1, "rgba(40, 96, 140, 0.4)");
  ctx.fillStyle = round;
  ctx.fillRect(left - 40, top - 6, right - left + 80, height + 8);
  // 물이 꺾여 떨어지는 턱
  const lip = ctx.createLinearGradient(0, top - 4, 0, top + 26);
  lip.addColorStop(0, "rgba(255, 255, 255, 0.85)");
  lip.addColorStop(0.35, "rgba(44, 120, 170, 0.4)");
  lip.addColorStop(1, "rgba(44, 120, 170, 0)");
  ctx.fillStyle = lip;
  ctx.fillRect(left - 4, top - 6, right - left + 8, 34);
  ctx.restore();
  const mist = puffOf();
  // 떨어진 물이 부서져 하얗게 이는 자리
  for (let index = 0; index < 12; index++) {
    const x = left - 34 + ((right - left + 68) * index) / 11;
    const size = 62 + Math.sin(time * 5 + index * 1.9) * 9;
    ctx.globalAlpha = isNight ? 0.5 : 0.85;
    ctx.drawImage(mist, x - size / 2, bottom + 6 - size * 0.32 + Math.sin((Math.PI * index) / 11) * 12, size, size * 0.62);
  }
  for (let index = 0; index < 22; index++) {
    const t = (time * (0.22 + (index % 4) * 0.05) + index * 0.137) % 1;
    const x = left - 44 + ((index * 83) % (right - left + 88));
    const size = 46 + t * 78;
    ctx.globalAlpha = Math.sin(t * Math.PI) * (isNight ? 0.36 : 0.62);
    ctx.drawImage(mist, x - size / 2, bottom + 12 - t * 58 - size / 2, size, size * 0.8);
  }
  ctx.globalAlpha = 1;
};
