import type { ICells } from "@/features/pet/gpu/gl";
import { PROP_INK, PROP_LINE, PROP_SHADE } from "@/features/pet/gpu/propLook";
import { shiftOf } from "@/features/pet/gpu/tint";
import { boxOf, pathOf, type IBox, type IInk } from "@/features/pet/ink";
import { FAR_LINE, isRidge, paintCity, paintCliff, paintRidge } from "./farPainter";
import { paintForest } from "./forestPainter";
import { seeded } from "./random";

/** 만나기의 길과 먼 언덕을 굽는다. 넓게 깔린 것이라 부풀리지 않고 평평한 면과 한 톤 그늘, 잉크 선으로 그린다 */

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

/** 흙길. 가장자리는 풀이 파고들어 들쭉날쭉하고, 뒤쪽 가장자리에는 땅보다 낮아 보이게 그늘 한 톤을 둔다 */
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
  const base = lines.findLast(ink => ink.width > 20)?.stroke ?? inks.at(-1)?.fill ?? "#ecd6bb";

  ctx.globalCompositeOperation = "source-atop";
  const area = (box.right - box.left) * (box.bottom - box.top);
  const tones = [shiftOf(base, -0.05), shiftOf(base, 0.035)];
  for (let i = 0; i < Math.min(150, area / 2600); i++) {
    const [x, y, r] = [box.left + random() * (box.right - box.left), box.top + random() * (box.bottom - box.top), 1.6 + random() * 3];
    ctx.fillStyle = tones[i % 2]!;
    ctx.beginPath();
    ctx.ellipse(x, y, r, r * 0.55, 0, 0, Math.PI * 2);
    ctx.fill();
  }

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
  // 길 모양을 도려낸 판을 조금 내려 찍으면 길의 뒤쪽 가장자리에만 그늘이 남는다.
  pen.fillStyle = PROP_SHADE.color;
  pen.fillRect(0, 0, edge.width, edge.height);
  pen.globalCompositeOperation = "destination-out";
  pen.drawImage(image, 0, 0);
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalCompositeOperation = "source-atop";
  for (const [drop, alpha] of [[3.2, PROP_SHADE.amount], [PROP_LINE, 0.5]] as const) {
    ctx.globalAlpha = alpha;
    ctx.drawImage(edge, 0, drop * pixel);
  }
  ctx.restore();
  edge.width = edge.height = 0;
  return { box, image };
};

/** 고인 물. 가운데 깊은 면과 둘레의 얕은 면을 가르고, 뒤쪽 물가의 그늘과 잔물결 몇 줄을 얹는다 */
export const fillWater = (inks: IInk[], ratio: number): ISheet => {
  const { box, image, ctx } = sheetOf(inks, ratio, 12);
  const pool = inks[0]!;
  const own = boxOf([pool]);
  const path = pathOf(pool);
  const [width, height] = [own.right - own.left, own.bottom - own.top];
  const [cx, cy] = [(own.left + own.right) / 2, (own.top + own.bottom) / 2];
  const random = seeded(Math.round(width));
  for (const [color, wide] of [[PROP_INK, 9 + PROP_LINE * 2], ["#dccba6", 9]] as const) {
    ctx.strokeStyle = color;
    ctx.lineWidth = wide;
    ctx.stroke(path);
  }
  ctx.save();
  ctx.clip(path);
  ctx.fillStyle = "#a9d9dd";
  ctx.fillRect(own.left, own.top, width, height);
  const scaled = (share: number, dy: number, color: string) => {
    ctx.save();
    ctx.translate(cx, cy + dy);
    ctx.scale(share, share);
    ctx.translate(-cx, -cy);
    ctx.fillStyle = color;
    ctx.fill(path);
    ctx.restore();
  };
  scaled(0.9, height * 0.01, "#8ecad8");
  scaled(0.66, height * 0.03, "#7cbdd2");
  ctx.strokeStyle = PROP_SHADE.color;
  ctx.globalAlpha = PROP_SHADE.amount;
  ctx.lineWidth = 9;
  ctx.translate(0, -3);
  ctx.stroke(path);
  ctx.translate(0, 3);
  ctx.globalAlpha = 1;
  ctx.lineCap = "round";
  ctx.strokeStyle = "#e9f4f2";
  ctx.lineWidth = 1.3;
  for (let i = 0; i < width / 26; i++) {
    const x = own.left + random() * width;
    const y = own.top + (0.2 + random() * 0.7) * height;
    const wide = (10 + random() * 20) * (0.5 + (y - own.top) / height);
    ctx.beginPath();
    ctx.moveTo(x - wide / 2, y);
    ctx.quadraticCurveTo(x, y - 1.6, x + wide / 2, y);
    ctx.stroke();
  }
  ctx.restore();
  ctx.strokeStyle = PROP_INK;
  ctx.lineWidth = PROP_LINE;
  ctx.stroke(path);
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
  ctx.fillStyle = light;
  ctx.beginPath();
  ctx.ellipse(x + size * 0.26, y - size * (isPointed ? 1.25 : 1.2), size * (isPointed ? 0.24 : 0.52), size * (isPointed ? 0.72 : 0.46), 0.3, 0, Math.PI * 2);
  ctx.fill();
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

/** 먼 언덕. 겹마다 한 가지 색이고, 한 톤 짙은 풀밭 몇 덩이와 능선의 작은 숲이 얹힌다 */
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
    const color = shiftOf(ink.fill!, 0.02 - near * 0.03, 1.05);
    ctx.save();
    ctx.clip(path, ink.rule);
    ctx.fillStyle = color;
    ctx.fillRect(own.left, own.top, own.right - own.left, own.bottom - own.top);
    for (let i = 0, count = Math.round((own.right - own.left) / 130); i < count; i++) {
      ctx.fillStyle = shiftOf(color, i % 2 ? 0.02 : -0.025);
      ctx.beginPath();
      ctx.ellipse(own.left + random() * (own.right - own.left), own.top + 34 + random() * 96, 40 + random() * 70, 9 + random() * 12, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
    ctx.strokeStyle = PROP_INK;
    ctx.globalAlpha = FAR_LINE;
    ctx.lineWidth = PROP_LINE;
    ctx.stroke(path);
    ctx.globalAlpha = 1;
    const [shade, light] = [shiftOf(color, -0.1, 1.05, 6), shiftOf(color, -0.055, 1.05, 2)];
    /** 숲이 우거진 정도. 0보다 작으면 풀밭이다 */
    const woodAt = (x: number) => Math.sin(x * 0.011 + index * 2.3) + Math.sin(x * 0.027 + index) * 0.6 - 0.2;
    const trees: { x: number; y: number; size: number }[] = [];
    walk(ink, 9, (x, y) => {
      const wood = woodAt(x);
      // 아래쪽 밑변은 화면 밖이라 능선에만 심는다. 숲 가장자리로 갈수록 나무가 작아지고 드물어진다.
      if (y > own.top + 135 || wood < 0) return;
      const thick = Math.min(1, wood * 1.6);
      for (let row = 0; row < 2; row++) if (random() < 0.35 + thick * 0.65) trees.push({ x: x + (random() - 0.5) * 7, y: y + row * 8 * thick + random() * 3, size: (4 + random() * 3.4) * (0.55 + thick * 0.45) * (0.8 + near * 0.35) });
    });
    trees.sort((a, b) => a.y - b.y);
    for (const { x, y, size } of trees) growTree(ctx, { x, y, size, isPointed: random() > 0.62, shade, light });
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
