import { canvasOf } from "@/features/pet/gpu/lightOnce";
import { faded, PROP_INK, PROP_LINE, PROP_SHADE } from "@/features/pet/gpu/propLook";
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

/** 수평선부터 물가까지 물을 나누는 층 */
const COLORS: Record<TWaterKind, Record<TDaylight, TStops>> = {
  sea: {
    day: [[0, "#8cc0d9"], [0.16, "#7fb9d5"], [0.44, "#8fc8d9"], [0.76, "#aedbdd"]],
    golden: [[0, "#dcae9e"], [0.16, "#b99cb0"], [0.44, "#a79ab8"], [0.76, "#bdb3c4"]],
    cloudy: [[0, "#a3b7c1"], [0.16, "#96aebb"], [0.44, "#a2b9c1"], [0.76, "#bccdce"]],
    night: [[0, "#565e7c"], [0.16, "#48526e"], [0.44, "#52627e"], [0.76, "#6c8094"]],
  },
  lake: {
    day: [[0, "#a3cfc9"], [0.2, "#90c6cb"], [0.5, "#86bfcd"], [0.8, "#a6d5d6"]],
    golden: [[0, "#dcb79e"], [0.2, "#c5a4a6"], [0.5, "#ae9db4"], [0.8, "#bfb5c1"]],
    cloudy: [[0, "#adbfbd"], [0.2, "#a0b5b9"], [0.5, "#9fb5bb"], [0.8, "#b9cbca"]],
    night: [[0, "#556078"], [0.2, "#47566e"], [0.5, "#4c637a"], [0.8, "#67818e"]],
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
  const [bright, dark] = light === "night" ? ["164, 176, 216", "44, 50, 88"] : light === "golden" ? ["250, 226, 194", "122, 102, 142"] : light === "cloudy" ? ["240, 245, 245", "112, 134, 148"] : ["248, 250, 246", "82, 138, 172"];
  const isSea = kind === "sea";
  for (let i = 0; i < (isSea ? 120 : 84); i++) {
    const near = random() ** 1.5;
    const y = 4 + near * (BAND.height - 10);
    const half = (5 + random() * 12) * (0.35 + near * 1.9) * (isSea ? 1 : 1.25);
    const thick = (0.5 + random() * 0.8) * (0.5 + near * 1.9) * (isSea ? 1 : 0.62);
    const x = random() * BAND.width;
    const isDark = random() > 0.56;
    ctx.fillStyle = isDark ? `rgba(${dark}, 0.34)` : `rgba(${bright}, ${light === "night" ? 0.4 : 0.72})`;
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
  for (const [at, color] of COLORS[kind][light]) {
    ctx.fillStyle = color;
    const top = horizon + depth * at;
    if (at === 0) {
      ctx.fillRect(view.left, top, width, depth + 60);
      continue;
    }
    ctx.beginPath();
    ctx.moveTo(view.left, shore + 60);
    for (let x = Math.floor(view.left / 30) * 30; x < view.right + 30; x += 30) ctx.lineTo(x, top + Math.sin(x * 0.013 + time * 0.3 + at * 20) * 4 * at);
    ctx.lineTo(view.right + 30, shore + 60);
    ctx.fill();
  }
  const pace = kind === "sea" ? 1 : 0.35;
  for (const layer of [0, 1]) {
    const shift = (layer ? 1 : -1) * time * (layer ? 7 : 10) * pace + Math.sin(time * 0.5 + layer) * 8 * pace;
    const bob = Math.sin(time * 0.9 * pace + layer * 2.2) * 2 * pace;
    const first = Math.floor((view.left - shift) / BAND.width);
    for (let i = first; i * BAND.width + shift < view.right; i++) ctx.drawImage(bandOf(kind, light, layer), i * BAND.width + shift, horizon + 2 + bob, BAND.width, depth + 14);
  }
  // 해와 달 아래에 부서지는 빛. 물가로 올수록 넓게 퍼진다.
  if (light !== "cloudy") {
    ctx.fillStyle = light === "night" ? "#c9cbe6" : light === "golden" ? "#f8e0b4" : "#fbf7ea";
    for (const { side, near, beat, speed } of GLINTS) {
      const shine = Math.sin(time * speed + beat);
      if (shine < 0.05) continue;
      ctx.globalAlpha = Math.min(0.9, shine * 2);
      ctx.beginPath();
      const [x, y, half] = [orbX + side * (26 + near * 118), horizon + 4 + near * depth * 0.94, (3 + near * 15) * (0.6 + shine * 0.4)];
      crest(ctx, x, y, half, 0.9 + near * 2);
      crest(ctx, x, y - 0.6, half, -0.4 - near * 0.9);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }
  ctx.fillStyle = light === "night" ? "rgba(150, 150, 206, 0.5)" : light === "golden" ? "rgba(250, 226, 188, 0.7)" : "rgba(246, 248, 242, 0.7)";
  ctx.fillRect(view.left, horizon - 1, width, 2);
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
      pixels.data[at] = 230 * Math.min(1, Math.max(0, 3 - (second - first)));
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
  ctx.fillStyle = faded(shallow);
  ctx.fillRect(x - rx, y - ry, rx * 2, ry * 2);
  ctx.fillStyle = faded(deep);
  ctx.beginPath();
  ctx.ellipse(x, y + ry * 0.06, rx * 0.86, ry * 0.8, 0, 0, Math.PI * 2);
  ctx.fill();
  const image = netOf();
  for (const [layer, alpha] of [[0, 0.24]] as const) {
    const [dx, dy] = [(layer ? -1 : 1) * time * 5 + layer * 90, Math.sin(time * 0.4 + layer * 2) * 6 + layer * 40];
    ctx.globalAlpha = alpha * (isNight ? 0.5 : 1);
    // 한 장씩 이어 그리면 맞닿는 자리에 가는 줄이 보여서 무늬로 채운다.
    const net = ctx.createPattern(image, "repeat")!;
    net.setTransform(new DOMMatrix([NET.width / image.width, 0, 0, NET.height / image.height, x + dx, y + dy]));
    ctx.fillStyle = net;
    ctx.fillRect(x - rx, y - ry, rx * 2, ry * 2);
  }
  ctx.globalAlpha = 1;
  // 뒤쪽 물가가 드리우는 그늘
  const shade = new Path2D(shape);
  shade.ellipse(x, y + ry * 0.13, rx, ry, 0, 0, Math.PI * 2);
  ctx.fillStyle = PROP_SHADE.color;
  ctx.globalAlpha = PROP_SHADE.amount;
  ctx.fill(shade, "evenodd");
  ctx.globalAlpha = 1;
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
  for (let i = 0; i < 46; i++) {
    const x = random() * SHEET_FALL.width;
    const y = random() * SHEET_FALL.height;
    const long = 40 + random() * 170;
    const isDark = random() > 0.6;
    ctx.strokeStyle = isDark ? "rgba(120, 172, 196, 0.55)" : "rgba(250, 251, 248, 0.9)";
    ctx.lineWidth = 1.4 + random() * 3;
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
  ctx.fillStyle = "#f8f8f5";
  ctx.beginPath();
  ctx.arc(48, 48, 34, 0, Math.PI * 2);
  ctx.fill();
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
  ctx.fillStyle = isNight ? "#a3b6d0" : "#c8e2e8";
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
  // 물이 꺾여 떨어지는 턱
  ctx.fillStyle = "#f8f8f5";
  ctx.fillRect(left - 4, top - 6, right - left + 8, 9);
  ctx.strokeStyle = PROP_INK;
  ctx.globalAlpha = 0.5;
  ctx.lineWidth = PROP_LINE * 2;
  ctx.stroke(shape);
  ctx.globalAlpha = 1;
  ctx.restore();
  const mist = puffOf();
  // 떨어진 물이 부서져 하얗게 이는 자리
  for (let index = 0; index < 12; index++) {
    const x = left - 34 + ((right - left + 68) * index) / 11;
    const size = 62 + Math.sin(time * 5 + index * 1.9) * 9;
    ctx.globalAlpha = isNight ? 0.6 : 1;
    ctx.drawImage(mist, x - size / 2, bottom + 6 - size * 0.32 + Math.sin((Math.PI * index) / 11) * 12, size, size * 0.62);
  }
  for (let index = 0; index < 12; index++) {
    const t = (time * (0.22 + (index % 4) * 0.05) + index * 0.137) % 1;
    const x = left - 44 + ((index * 83) % (right - left + 88));
    const size = 46 + t * 78;
    ctx.globalAlpha = Math.sin(t * Math.PI) * (isNight ? 0.3 : 0.5);
    ctx.drawImage(mist, x - size / 2, bottom + 12 - t * 58 - size / 2, size, size * 0.8);
  }
  ctx.globalAlpha = 1;
};
