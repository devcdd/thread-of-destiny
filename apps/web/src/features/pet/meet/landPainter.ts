import type { ICells } from "@/features/pet/gpu/gl";
import { lineOf, shiftOf } from "@/features/pet/gpu/tint";
import { boxOf, pathOf, type IBox, type IInk } from "@/features/pet/ink";
import { isRidge, paintCity, paintCliff, paintRidge } from "./farPainter";
import { paintForest } from "./forestPainter";
import { seeded } from "./random";

/** 만나기의 길과 먼 언덕을 굽는다. 넓게 깔린 것이라 부풀리지 않고 색과 결로만 깊이를 낸다 */

export interface ISheet {
  /** 칸마다 면이 기운 쪽. 빨강과 초록에 옆과 아래로 기운 정도를 담는다. 굴곡이 없는 그림에는 없다 */
  bumps?: ICells<Uint8Array>;
  box: IBox;
  image: HTMLCanvasElement;
}

const sheetOf = (inks: IInk[], ratio: number, margin: number) => {
  const tight = boxOf(inks);
  const box: IBox = { left: Math.floor(tight.left - margin), top: Math.floor(tight.top - margin), right: Math.ceil(tight.right + margin), bottom: Math.ceil(tight.bottom + margin) };
  const image = document.createElement("canvas");
  image.width = Math.max(1, Math.round((box.right - box.left) * ratio));
  image.height = Math.max(1, Math.round((box.bottom - box.top) * ratio));
  const ctx = image.getContext("2d")!;
  ctx.setTransform(image.width / (box.right - box.left), 0, 0, image.height / (box.bottom - box.top), 0, 0);
  ctx.translate(-box.left, -box.top);
  ctx.lineJoin = "round";
  return { box, image, ctx, pixel: image.width / (box.right - box.left) };
};

/** 선을 따라 늘어선 점과 그 점에서 옆으로 가는 쪽 */
const walk = (ink: IInk, step: number, visit: (x: number, y: number, nx: number, ny: number) => void) => {
  let [px, py] = [ink.points[0]!, ink.points[1]!];
  let left = 0;
  for (let i = 0, at = 0; i < ink.ops.length; i++) {
    const op = ink.ops[i]!;
    if (op === 2) continue;
    at += op === 1 ? 6 : 2;
    const [x, y] = [ink.points[at - 2]!, ink.points[at - 1]!];
    const length = Math.hypot(x - px, y - py);
    if (op === 1 && length > 0) {
      const [nx, ny] = [-(y - py) / length, (x - px) / length];
      for (; left < length; left += step) visit(px + ((x - px) * left) / length, py + ((y - py) * left) / length, nx, ny);
      left -= length;
    } else left = 0;
    [px, py] = [x, y];
  }
};

/** 흙길. 가장자리는 풀이 파고들어 들쭉날쭉하고, 가운데는 밟혀서 밝다 */
export const paveRoad = (inks: IInk[], ratio: number): ISheet => {
  const { box, image, ctx, pixel } = sheetOf(inks, ratio, 14);
  const random = seeded(Math.round(box.right - box.left) + inks.length);
  const lines = inks.filter(ink => ink.stroke && !ink.fill);
  for (const ink of inks) {
    const path = pathOf(ink);
    ctx.lineCap = "round";
    if (ink.fill) {
      ctx.fillStyle = ink.fill;
      ctx.fill(path, ink.rule);
    }
    if (ink.stroke && ink.width > 0) {
      ctx.strokeStyle = ink.stroke;
      ctx.lineWidth = ink.width;
      ctx.stroke(path);
    }
  }
  const wide = lines.filter(ink => ink.width > 20);
  const base = wide.at(-1)?.stroke ?? inks.at(-1)?.fill ?? "#ecd6bb";
  const deep = lineOf(base);

  ctx.globalCompositeOperation = "source-atop";
  for (const ink of wide) {
    const path = pathOf(ink);
    // 밟혀서 단단해진 가운데
    for (const [share, alpha] of [[0.62, 0.16], [0.34, 0.2]] as const) {
      ctx.globalAlpha = alpha;
      ctx.strokeStyle = shiftOf(base, 0.07, 0.8);
      ctx.lineWidth = ink.width * share;
      ctx.stroke(path);
    }
  }
  const area = (box.right - box.left) * (box.bottom - box.top);
  for (let i = 0; i < Math.min(5200, area / 70); i++) {
    const x = box.left + random() * (box.right - box.left);
    const y = box.top + random() * (box.bottom - box.top);
    const roll = random();
    ctx.globalAlpha = 0.14 + roll * 0.22;
    ctx.fillStyle = random() > 0.5 ? deep : "#fffaf0";
    ctx.beginPath();
    ctx.ellipse(x, y, 0.6 + roll * 1.4, 0.4 + roll * 0.8, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  for (let i = 0; i < Math.min(260, area / 1500); i++) {
    // 박힌 조약돌. 위는 밝고 아래로 그늘이 진다.
    const x = box.left + random() * (box.right - box.left);
    const y = box.top + random() * (box.bottom - box.top);
    const r = 1.8 + random() * 3.2;
    ctx.globalAlpha = 0.34;
    ctx.fillStyle = deep;
    ctx.beginPath();
    ctx.ellipse(x, y + 1.1, r * 1.1, r * 0.68, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 0.85;
    ctx.fillStyle = shiftOf(base, -0.02 + random() * 0.08, 0.7);
    ctx.beginPath();
    ctx.ellipse(x, y, r, r * 0.6, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // 풀이 파고든 자리를 파내고, 파낸 둘레를 짙게 눌러 길이 땅보다 낮아 보이게 한다.
  ctx.globalCompositeOperation = "destination-out";
  ctx.globalAlpha = 1;
  ctx.fillStyle = "#000";
  // 갈림목과 광장에서는 한 길의 가장자리가 다른 길의 한가운데라서, 다른 길 안쪽이면 파내지 않는다.
  const paths = new Map(inks.map(ink => [ink, pathOf(ink)]));
  const isInside = (x: number, y: number, own: IInk) => {
    const at = ctx.getTransform().transformPoint({ x, y });
    return inks.some(ink => {
      if (ink === own || (ink.width === own.width && ink.points.length === own.points.length)) return false;
      if (ink.fill) return ctx.isPointInPath(paths.get(ink)!, at.x, at.y, ink.rule);
      if (ink.width <= 20) return false;
      ctx.lineWidth = Math.max(1, ink.width - 5);
      return ctx.isPointInStroke(paths.get(ink)!, at.x, at.y);
    });
  };
  const bite = (x: number, y: number, own: IInk) => {
    if (isInside(x, y, own)) return;
    const r = 1.6 + random() * 4.4;
    ctx.beginPath();
    ctx.ellipse(x, y, r * 1.5, r, 0, 0, Math.PI * 2);
    ctx.fill();
  };
  // 테두리와 속은 같은 길을 굵기만 달리해 두 번 그은 것이라, 바깥 굵기로 한 번만 파낸다.
  const outers = inks.filter(ink => (ink.fill || ink.width > 20) && !inks.some(each => each !== ink && each.points.length === ink.points.length && Math.abs(each.points[0]! - ink.points[0]!) < 12 && (each.fill ? each.area > ink.area : each.width > ink.width)));
  for (const ink of outers)
    walk(ink, 5, (x, y, nx, ny) => {
      if (ink.fill) bite(x + (random() - 0.5) * 3, y + (random() - 0.5) * 3, ink);
      else for (const side of [-1, 1]) {
        const reach = side * (ink.width / 2 + 1.5 - random() * 3);
        bite(x + nx * reach, y + ny * reach, ink);
      }
    });
  const edge = document.createElement("canvas");
  edge.width = image.width;
  edge.height = image.height;
  const pen = edge.getContext("2d")!;
  // 길 바깥에서 안으로 번지는 그늘. 길 모양을 도려낸 판의 그림자만 길 위에 남긴다.
  pen.fillStyle = "#000";
  pen.fillRect(0, 0, edge.width, edge.height);
  pen.globalCompositeOperation = "destination-out";
  pen.drawImage(image, 0, 0);
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalCompositeOperation = "source-atop";
  ctx.shadowColor = "rgba(92, 62, 44, 0.62)";
  ctx.shadowBlur = 5 * pixel;
  ctx.shadowOffsetY = 1.6 * pixel;
  ctx.drawImage(edge, 0, 0);
  ctx.restore();
  edge.width = edge.height = 0;
  return { box, image };
};

/** 고인 물. 가장자리는 얕아서 밝고 가운데로 갈수록 깊다. 하늘빛과 물가의 그늘을 얹고, 둘레에는 젖은 흙을 두른다 */
export const fillWater = (inks: IInk[], ratio: number): ISheet => {
  const { box, image, ctx, pixel } = sheetOf(inks, ratio, 12);
  const pool = inks[0]!;
  const own = boxOf([pool]);
  const path = pathOf(pool);
  const [width, height] = [own.right - own.left, own.bottom - own.top];
  const [cx, cy] = [(own.left + own.right) / 2, (own.top + own.bottom) / 2];
  const random = seeded(Math.round(width));
  ctx.strokeStyle = "rgba(112, 88, 58, 0.55)";
  ctx.lineWidth = 11;
  ctx.shadowColor = "rgba(96, 82, 48, 0.55)";
  ctx.shadowBlur = 6 * pixel;
  ctx.stroke(path);
  ctx.shadowColor = "transparent";
  ctx.strokeStyle = "rgba(196, 172, 120, 0.75)";
  ctx.lineWidth = 6;
  ctx.stroke(path);
  ctx.save();
  ctx.clip(path);
  const depth = ctx.createLinearGradient(0, own.top, 0, own.bottom);
  depth.addColorStop(0, "#7fd0ea");
  depth.addColorStop(0.45, "#4fb2dc");
  depth.addColorStop(1, "#6fd0dd");
  ctx.fillStyle = depth;
  ctx.fillRect(own.left, own.top, width, height);
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(1, height / width);
  const deep = ctx.createRadialGradient(0, 0, width * 0.08, 0, 0, width * 0.52);
  deep.addColorStop(0, "rgba(34, 116, 178, 0.55)");
  deep.addColorStop(0.7, "rgba(52, 144, 194, 0.22)");
  deep.addColorStop(1, "rgba(190, 246, 236, 0.62)");
  ctx.fillStyle = deep;
  ctx.fillRect(-width, -width, width * 2, width * 2);
  ctx.restore();
  // 뒤쪽 물가가 물에 드리우는 그늘
  ctx.strokeStyle = "rgba(24, 78, 96, 0.5)";
  ctx.lineWidth = 9;
  ctx.shadowColor = "rgba(24, 78, 96, 0.6)";
  ctx.shadowBlur = 8 * pixel;
  ctx.translate(0, -5);
  ctx.stroke(path);
  ctx.translate(0, 5);
  ctx.shadowColor = "transparent";
  ctx.lineCap = "round";
  for (let i = 0; i < width / 7; i++) {
    const x = own.left + random() * width;
    const y = own.top + (0.12 + random() * 0.8) * height;
    const wide = (6 + random() * 26) * (0.5 + (y - own.top) / height);
    ctx.strokeStyle = random() > 0.35 ? `rgba(255, 255, 255, ${0.16 + random() * 0.4})` : "rgba(22, 100, 158, 0.2)";
    ctx.lineWidth = 0.8 + random() * 1.5;
    ctx.beginPath();
    ctx.moveTo(x - wide / 2, y);
    ctx.quadraticCurveTo(x, y - 1.6, x + wide / 2, y);
    ctx.stroke();
  }
  ctx.restore();
  return { box, image };
};

/** 능선에 선 작은 나무. 멀어서 잎은 안 보인다. 그늘진 몸통 위에 볕 든 이마만 얹는다 */
export const growTree = (ctx: CanvasRenderingContext2D, { x, y, size, isPointed, shade, light }: { x: number; y: number; size: number; isPointed: boolean; shade: string; light: string }) => {
  ctx.fillStyle = shade;
  ctx.beginPath();
  if (isPointed) {
    ctx.moveTo(x - size * 0.72, y);
    ctx.quadraticCurveTo(x - size * 0.2, y - size * 1.3, x, y - size * 2.7);
    ctx.quadraticCurveTo(x + size * 0.2, y - size * 1.3, x + size * 0.72, y);
  } else ctx.ellipse(x, y - size * 0.8, size, size * 1.1, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = 0.62;
  ctx.fillStyle = light;
  ctx.beginPath();
  ctx.ellipse(x + size * 0.26, y - size * (isPointed ? 1.25 : 1.2), size * (isPointed ? 0.24 : 0.52), size * (isPointed ? 0.72 : 0.46), 0.3, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = 1;
};

/** 옆으로 이어 붙이는 그림은 왼쪽 끝을 흐려서 앞 장과 겹치는 자리에 세로 선이 생기지 않게 한다 */
const SEAM = 72;
const fadeSeam = (ctx: CanvasRenderingContext2D, { left, right, top, bottom }: IBox) => {
  if (right - left < 1200) return;
  const fade = ctx.createLinearGradient(left, 0, left + SEAM, 0);
  fade.addColorStop(0, "rgba(0, 0, 0, 1)");
  fade.addColorStop(0.12, "rgba(0, 0, 0, 1)");
  fade.addColorStop(1, "rgba(0, 0, 0, 0)");
  ctx.save();
  ctx.globalCompositeOperation = "destination-out";
  ctx.fillStyle = fade;
  ctx.fillRect(left, top, SEAM, bottom - top);
  ctx.restore();
};

/** 먼 언덕. 멀수록 하늘색이 섞이고, 능선에는 볕과 작은 숲이 얹힌다 */
export const raiseHills = (inks: IInk[], ratio: number): ISheet => {
  const { box, image, ctx } = sheetOf(inks, ratio, 6);
  const random = seeded(inks.length * 11 + Math.round(box.bottom));
  const hills = inks.filter(ink => ink.fill);
  for (const [index, ink] of hills.entries()) {
    if (isRidge(ink)) {
      paintRidge(ctx, ink, index + 1, ink.material as "peak" | "ridge" | "drift");
      continue;
    }
    const own = boxOf([ink]);
    const path = pathOf(ink);
    const near = hills.length > 1 ? index / (hills.length - 1) : 1;
    const slope = ctx.createLinearGradient(0, own.top, 0, own.top + 150);
    slope.addColorStop(0, shiftOf(ink.fill!, 0.0 - near * 0.05, 1.3, near * -6));
    slope.addColorStop(0.5, shiftOf(ink.fill!, 0.02 - near * 0.02, 1.15));
    slope.addColorStop(1, shiftOf(ink.fill!, 0.055, 0.7));
    ctx.save();
    ctx.clip(path, ink.rule);
    ctx.fillStyle = slope;
    ctx.fillRect(own.left, own.top, own.right - own.left, own.bottom - own.top);
    for (let i = 0; i < 90; i++) {
      const r = 26 + random() * 74;
      const x = own.left + random() * (own.right - own.left);
      const y = own.top + random() * 130;
      ctx.save();
      ctx.translate(x, y);
      ctx.scale(1, 0.38);
      const stain = ctx.createRadialGradient(0, 0, 0, 0, 0, r);
      const color = random() > 0.5 ? "250, 252, 196" : "66, 138, 116";
      stain.addColorStop(0, `rgba(${color}, 0.2)`);
      stain.addColorStop(1, `rgba(${color}, 0)`);
      ctx.fillStyle = stain;
      ctx.fillRect(-r, -r, r * 2, r * 2);
      ctx.restore();
    }
    ctx.restore();
    const tones = [shiftOf(ink.fill!, -0.14 - near * 0.04, 1.25, 18), shiftOf(ink.fill!, -0.09 - near * 0.03, 1.3, 10), shiftOf(ink.fill!, -0.03, 1.3, 0)];
    /** 숲이 우거진 정도. 0보다 작으면 풀밭이다 */
    const woodAt = (x: number) => Math.sin(x * 0.011 + index * 2.3) + Math.sin(x * 0.027 + index) * 0.6 - 0.2;
    const trees: { x: number; y: number; size: number }[] = [];
    walk(ink, 4, (x, y) => {
      const wood = woodAt(x);
      // 아래쪽 밑변은 화면 밖이라 능선에만 심는다. 숲 가장자리로 갈수록 나무가 작아지고 드물어진다.
      if (y > own.top + 135 || wood < 0) return;
      const thick = Math.min(1, wood * 1.6);
      for (let row = 0; row < 4; row++) if (random() < 0.35 + thick * 0.65) trees.push({ x: x + (random() - 0.5) * 7, y: y + row * 5.5 * thick + random() * 3, size: (2.6 + random() * 3.4) * (0.55 + thick * 0.45) * (0.8 + near * 0.35) });
    });
    trees.sort((a, b) => a.y - b.y);
    for (const { x, y, size } of trees) {
      const isPointed = random() > 0.62;
      growTree(ctx, { x, y, size, isPointed, shade: tones[random() > 0.45 ? 0 : 1]!, light: tones[2]! });
    }
  }
  fadeSeam(ctx, box);
  return { box, image };
};

export const raiseCity = (inks: IInk[], ratio: number): ISheet => {
  const { box, image, ctx } = sheetOf(inks, ratio, 20);
  paintCity(ctx, inks);
  return { box, image };
};

export const raiseForest = (inks: IInk[], ratio: number): ISheet => {
  const { box, image, ctx } = sheetOf(inks, ratio, 20);
  paintForest(ctx, inks);
  return { box, image };
};

export const raiseCliff = (inks: IInk[], ratio: number): ISheet => {
  const { box, image, ctx } = sheetOf(inks, ratio, 16);
  paintCliff(ctx, inks);
  return { box, image };
};
