import { bakeInks } from "@/features/pet/gpu/bake";
import { canvasOf, lightOnce, smoothstep, type TSunFrom } from "@/features/pet/gpu/lightOnce";
import type { ICells } from "@/features/pet/gpu/gl";
import { isGreen, lineOf, shiftOf } from "@/features/pet/gpu/tint";
import { boxOf, pathOf, type IBox, type IInk } from "@/features/pet/ink";
import { fillWater, paveRoad, raiseCity, raiseCliff, raiseForest, raiseHills, type ISheet } from "./landPainter";
import { seeded } from "./random";

/**
 * 만나기 배경의 그림을 입체로 굽는다. GPU로 캐릭터를 그릴 때처럼 조각마다 부풀려 기울기를 재고, 빛은 굽는 동안 한 번만 비춘다.
 * 구운 뒤에는 그림 한 장이라서 GPU가 없는 기기에서도 매 프레임 드는 값이 늘지 않는다. GPU로 그릴 때는 남겨 둔 굴곡(bumps)을 reliefLight가 매 프레임 다시 비춘다
 */

/** 해가 있는 쪽. 캐릭터를 비추는 빛(light의 PARK_LIGHT)과 같다 */
const SUN: TSunFrom = [0.46, -0.62, 0.635];
const INK = "#2d2b28";
/** 그림 조각들이 같은 재료에 같은 색을 써서, 재질을 따로 적지 않은 면은 칠한 색으로 알아본다. 잎과 지붕은 색이 여러 가지라 그림에 data-mat으로 적는다 */
const MATERIAL_OF: Record<string, string> = {
  "#c9966b": "wood",
  "#dcae86": "wood",
  "#b98a62": "wood",
  "#8a6a55": "wood",
  "#b8845a": "wood",
  "#d9a878": "wood",
  "#c5cad6": "stone",
  "#d9dde6": "stone",
  "#a9afc0": "stone",
  "#b9c2b0": "stone",
  "#a3ae9c": "stone",
};
const materialOf = (ink: IInk) => ink.material || MATERIAL_OF[ink.fill ?? ""];
const LINE = 1.1;
/** 넓은 조각의 가장자리를 둥글리는 반지름 */
const ROUNDNESS = 17;
/** 이보다 작은 그림은 칸을 촘촘히 나눠야 둥근 면이 각져 보이지 않는다 */
const SMALL = 130;

type TToneAt = (x: number, y: number) => number;

/** 끊어 가며 하는 일. 다 끝나면 T를 준다 */
export type TSteps<T = void> = Generator<undefined, T, undefined>;

/** 한 번에 그리는 잎 뭉치의 수. 느린 휴대폰에서도 몇 ms 안에 끝난다 */
const CLUMPS_AT_ONCE = 120;

const clumpOf = (ctx: CanvasRenderingContext2D, x: number, y: number, size: number, random: () => number) => {
  const turn = random() * Math.PI;
  ctx.beginPath();
  for (let k = 0; k < 4; k++) {
    const angle = turn + (k * Math.PI * 2) / 4 + random() * 0.7;
    const px = x + Math.cos(angle) * size * 0.46;
    const py = y + Math.sin(angle) * size * 0.4;
    ctx.moveTo(px, py);
    ctx.ellipse(px, py, size * (0.46 + random() * 0.18), size * (0.26 + random() * 0.1), angle, 0, Math.PI * 2);
  }
  ctx.fill();
};

/** 잎. 넓은 초록 면을 볕과 그늘이 갈린 잎 뭉치로 채우고, 가장자리도 잎 모양으로 흩트린다 */
function* paintLeaves(ctx: CanvasRenderingContext2D, ink: IInk, path: Path2D, toneAt: TToneAt, random: () => number, isSnowy: boolean): TSteps {
  const fill = ink.fill!;
  const box = boxOf([ink]);
  const [width, height] = [box.right - box.left, box.bottom - box.top];
  const size = Math.min(11.5, Math.max(3, Math.min(width, height) * 0.066));
  const isLeafy = isGreen(fill);
  const tones = [
    shiftOf(fill, -0.2, isLeafy ? 1.12 : 1.5, isLeafy ? 20 : -8),
    shiftOf(fill, -0.12, isLeafy ? 1.2 : 1.35, isLeafy ? 12 : -4),
    shiftOf(fill, -0.045, isLeafy ? 1.25 : 1.15, isLeafy ? 3 : 0),
    ...(isSnowy
      ? ["#d3e0f3", "#eef4fd", "#ffffff"]
      : [shiftOf(fill, 0.02, isLeafy ? 1.3 : 1, isLeafy ? -8 : 0), shiftOf(fill, 0.075, isLeafy ? 1.25 : 0.8, isLeafy ? -18 : 4), shiftOf(fill, 0.125, isLeafy ? 1.1 : 0.55, isLeafy ? -26 : 8)]),
  ];
  ctx.fillStyle = tones[2]!;
  ctx.fill(path);
  // 나무갓은 둥근 가지 뭉치 여럿이 겹친 덩어리다. 뭉치마다 볕 드는 쪽과 그늘진 쪽을 따로 둬야 솜사탕처럼 고르게 보이지 않는다.
  const reach = Math.max(10, Math.min(width, height) * 0.27);
  const lobes: { x: number; y: number; r: number }[] = [];
  for (let tries = 0; lobes.length < 15 && tries < 200; tries++) {
    const at = { x: box.left + random() * width, y: box.top + random() * height, r: reach * (0.72 + random() * 0.5) };
    if (!ctx.isPointInPath(path, ...onCanvas(ctx, at.x, at.y))) continue;
    if (lobes.every(each => Math.hypot(each.x - at.x, each.y - at.y) > reach * 0.82)) lobes.push(at);
  }
  lobes.sort((a, b) => a.y - b.y);
  const lobeTone = (x: number, y: number) => {
    const lift = 0.5 - (y - box.top) / height;
    // 앞쪽(아래쪽) 뭉치가 뒤쪽 뭉치를 가린다.
    const lobe = lobes.findLast(each => Math.hypot(each.x - x, each.y - y) < each.r) ?? { x: box.left + width / 2, y: box.top + height / 2, r: Math.max(width, height) * 0.7 };
    const facing = ((x - lobe.x) * 0.42 - (y - lobe.y) * 0.84) / lobe.r;
    return 0.43 + facing * 0.56 + lift * 0.34;
  };
  const clumps: { x: number; y: number; tone: number }[] = [];
  const step = size * 0.6;
  for (let y = box.top; y < box.bottom; y += step)
    for (let x = box.left; x < box.right; x += step) {
      const at = { x: x + (random() - 0.5) * step * 1.3, y: y + (random() - 0.5) * step * 1.3 };
      if (!ctx.isPointInPath(path, ...onCanvas(ctx, at.x, at.y))) continue;
      clumps.push({ ...at, tone: lobeTone(at.x, at.y) + (toneAt(at.x, at.y) - 0.7) * 0.5 + (random() - 0.5) * 0.17 });
      if (clumps.length % CLUMPS_AT_ONCE === 0) yield;
    }
  // 그늘진 잎부터 깔고 볕 든 잎을 위에 얹는다.
  clumps.sort((a, b) => a.tone - b.tone);
  for (const [index, { x, y, tone }] of clumps.entries()) {
    ctx.fillStyle = tones[Math.min(tones.length - 1, Math.max(0, Math.floor(tone * tones.length)))]!;
    clumpOf(ctx, x, y, size * (1.12 - tone * 0.42), random);
    if (index % CLUMPS_AT_ONCE === 0) yield;
  }
  for (let i = 0; i < ink.points.length; i += 6) {
    const x = ink.points[i]!;
    const y = ink.points[i + 1]!;
    if (random() > 0.72) continue;
    const isUp = y < box.top + height * 0.55;
    ctx.fillStyle = tones[isUp ? 3 + Math.floor(random() * 2) : 1 + Math.floor(random() * 2)]!;
    clumpOf(ctx, x, y, size * (0.5 + random() * 0.3), random);
  }
}

const onCanvas = (ctx: CanvasRenderingContext2D, x: number, y: number): [number, number] => {
  const { a, b, c, d, e, f } = ctx.getTransform();
  return [a * x + c * y + e, b * x + d * y + f];
};

/** 나뭇결. 긴 쪽을 따라 가는 줄을 긋는다 */
const paintWood = (ctx: CanvasRenderingContext2D, ink: IInk, random: () => number) => {
  const box = boxOf([ink]);
  const [width, height] = [box.right - box.left, box.bottom - box.top];
  const isTall = height > width;
  const [long, across] = isTall ? [height, width] : [width, height];
  const count = Math.min(60, Math.ceil(across / 2.6));
  ctx.lineCap = "round";
  for (let i = 0; i < count; i++) {
    const at = random() * across;
    const from = random() * long * 0.8;
    const to = from + long * (0.12 + random() * 0.4);
    const bend = (random() - 0.5) * 4;
    ctx.strokeStyle = random() > 0.42 ? lineOf(ink.fill!) : shiftOf(ink.fill!, 0.1, 0.9);
    ctx.globalAlpha = 0.1 + random() * 0.2;
    ctx.lineWidth = 0.6 + random() * 1.1;
    ctx.beginPath();
    if (isTall) {
      ctx.moveTo(box.left + at, box.top + from);
      ctx.quadraticCurveTo(box.left + at + bend, box.top + (from + to) / 2, box.left + at, box.top + to);
    } else {
      ctx.moveTo(box.left + from, box.top + at);
      ctx.quadraticCurveTo(box.left + (from + to) / 2, box.top + at + bend, box.left + to, box.top + at);
    }
    ctx.stroke();
  }
};

/** 돌. 얼룩과 이끼, 잔 알갱이를 흩뿌린다 */
const paintStone = (ctx: CanvasRenderingContext2D, ink: IInk, random: () => number) => {
  const box = boxOf([ink]);
  const [width, height] = [box.right - box.left, box.bottom - box.top];
  const count = Math.min(420, Math.ceil((width * height) / 26));
  for (let i = 0; i < count; i++) {
    const isBlotch = random() > 0.86;
    ctx.globalAlpha = isBlotch ? 0.1 : 0.22;
    ctx.fillStyle = random() > 0.5 ? lineOf(ink.fill!) : shiftOf(ink.fill!, 0.12, 0.8);
    const r = isBlotch ? 3 + random() * 7 : 0.4 + random() * 0.9;
    ctx.beginPath();
    ctx.ellipse(box.left + random() * width, box.top + random() * height, r, r * 0.7, 0, 0, Math.PI * 2);
    ctx.fill();
  }
};

/** 눈과 털, 천처럼 포근한 것. 옅은 얼룩만 얹는다 */
const paintSoft = (ctx: CanvasRenderingContext2D, ink: IInk, random: () => number) => {
  const box = boxOf([ink]);
  const [width, height] = [box.right - box.left, box.bottom - box.top];
  for (let i = 0; i < 70; i++) {
    const r = 5 + random() * 16;
    const x = box.left + random() * width;
    const y = box.top + random() * height;
    const stain = ctx.createRadialGradient(x, y, 0, x, y, r);
    const color = random() > 0.5 ? "255, 255, 255" : "128, 140, 190";
    stain.addColorStop(0, `rgba(${color}, 0.12)`);
    stain.addColorStop(1, `rgba(${color}, 0)`);
    ctx.fillStyle = stain;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }
};

/** 쌓인 눈. 볕 드는 오른쪽 위는 희고 그늘진 쪽은 푸르다. 군데군데 반짝인다 */
const paintSnow = (ctx: CanvasRenderingContext2D, ink: IInk, random: () => number) => {
  const box = boxOf([ink]);
  const [width, height] = [box.right - box.left, box.bottom - box.top];
  const shade = ctx.createLinearGradient(box.left + width * 0.3, box.bottom, box.left + width * 0.62, box.top);
  shade.addColorStop(0, "#a9c0e6");
  shade.addColorStop(0.42, "#dbe7f9");
  shade.addColorStop(0.8, "#ffffff");
  ctx.fillStyle = shade;
  ctx.fillRect(box.left, box.top, width, height);
  for (let i = 0; i < Math.min(9, width / 14); i++) {
    const r = height * (0.24 + random() * 0.3);
    const [x, y] = [box.left + random() * width, box.top + height * (0.35 + random() * 0.55)];
    const puff = ctx.createRadialGradient(x + r * 0.3, y - r * 0.4, 0, x, y, r);
    puff.addColorStop(0, "rgba(255, 255, 255, 0.85)");
    puff.addColorStop(0.75, "rgba(226, 237, 252, 0.4)");
    puff.addColorStop(1, "rgba(150, 178, 224, 0)");
    ctx.fillStyle = puff;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }
  ctx.fillStyle = "#ffffff";
  for (let i = 0; i < (width * height) / 190; i++) {
    ctx.globalAlpha = 0.4 + random() * 0.6;
    ctx.beginPath();
    ctx.arc(box.left + random() * width, box.top + random() * height, 0.5 + random() * 0.8, 0, Math.PI * 2);
    ctx.fill();
  }
};

/** 지붕. 볕이 드는 기와를 줄마다 어긋나게 얹는다 */
const paintTiles = (ctx: CanvasRenderingContext2D, ink: IInk, random: () => number) => {
  const box = boxOf([ink]);
  const width = 26;
  const height = 17;
  let row = 0;
  for (let y = box.top - 4; y < box.bottom + height; y += height * 0.74, row++)
    for (let x = box.left - width + (row % 2) * width * 0.5; x < box.right + width; x += width) {
      ctx.globalAlpha = 0.9;
      ctx.fillStyle = shiftOf(ink.fill!, (random() - 0.5) * 0.055 + 0.012, 1.08);
      ctx.beginPath();
      ctx.moveTo(x + 0.8, y);
      ctx.lineTo(x + 0.8, y + height * 0.5);
      ctx.quadraticCurveTo(x + width / 2, y + height * 1.28, x + width - 0.8, y + height * 0.5);
      ctx.lineTo(x + width - 0.8, y);
      ctx.fill();
      ctx.globalAlpha = 0.42;
      ctx.strokeStyle = lineOf(ink.fill!);
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.moveTo(x + 0.8, y + height * 0.5);
      ctx.quadraticCurveTo(x + width / 2, y + height * 1.28, x + width - 0.8, y + height * 0.5);
      ctx.stroke();
    }
};

/** 재질마다 결을 그려 넣는다. 뒤에 그린 조각이 덮은 자리는 비켜 간다 */
function* paintMaterials(paint: HTMLCanvasElement, box: IBox, inks: IInk[], toneAt: TToneAt, isSnowy: boolean): TSteps {
  const random = seeded(inks.length * 31 + Math.round(box.right - box.left));
  const ctx = paint.getContext("2d")!;
  let sheet: CanvasRenderingContext2D | undefined;
  for (const [index, ink] of inks.entries()) {
    const material = materialOf(ink);
    if (!material || !ink.fill || ink.fillOpacity < 0.9 || ink.area < 90) continue;
    sheet ??= canvasOf(paint.width, paint.height).getContext("2d")!;
    sheet.setTransform(1, 0, 0, 1, 0, 0);
    sheet.globalCompositeOperation = "source-over";
    sheet.globalAlpha = 1;
    sheet.clearRect(0, 0, paint.width, paint.height);
    sheet.setTransform(paint.width / (box.right - box.left), 0, 0, paint.height / (box.bottom - box.top), 0, 0);
    sheet.translate(-box.left, -box.top);
    const path = pathOf(ink);
    if (material === "leaf") yield* paintLeaves(sheet, ink, path, toneAt, random, isSnowy);
    else {
      sheet.save();
      sheet.clip(path, ink.rule);
      if (material === "wood") paintWood(sheet, ink, random);
      else if (material === "stone") paintStone(sheet, ink, random);
      else if (material === "roof") paintTiles(sheet, ink, random);
      else if (material === "soft") paintSoft(sheet, ink, random);
      else if (material === "snow") paintSnow(sheet, ink, random);
      sheet.restore();
    }
    sheet.globalAlpha = 1;
    sheet.globalCompositeOperation = "destination-out";
    for (const later of inks.slice(index + 1)) {
      const over = pathOf(later);
      sheet.fillStyle = sheet.strokeStyle = "#000";
      if (later.fill && later.fillOpacity > 0.9) sheet.fill(over, later.rule);
      if (later.stroke && later.strokeOpacity > 0.6) {
        sheet.lineWidth = later.fill ? 1 : later.width;
        sheet.lineCap = later.cap;
        sheet.stroke(over);
      }
    }
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = "source-over";
    ctx.drawImage(sheet.canvas, 0, 0);
    ctx.restore();
    yield;
  }
  if (sheet) sheet.canvas.width = sheet.canvas.height = 0;
}

/** 색 한 가지로 칠한 그림의 모양 */
const silhouetteOf = (image: HTMLCanvasElement, color: string) => {
  const canvas = canvasOf(image.width, image.height);
  const ctx = canvas.getContext("2d")!;
  ctx.drawImage(image, 0, 0);
  ctx.globalCompositeOperation = "source-in";
  ctx.fillStyle = color;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  return canvas;
};

/** 눈을 얹는다. 그림의 모양에서 아래로 내린 모양을 빼면 위를 보는 가장자리만 남아서, 지붕이든 나무든 벤치든 같은 방법으로 쌓인다 */
const layOnSnow = (paint: HTMLCanvasElement, unit: number) => {
  const { width, height } = paint;
  const shape = silhouetteOf(paint, "#fbfdff");
  const cap = canvasOf(width, height);
  const ctx = cap.getContext("2d")!;
  ctx.drawImage(shape, 0, 0);
  ctx.globalCompositeOperation = "destination-out";
  const thick = Math.min(14, Math.max(2.2, (height / unit) * 0.06)) * unit;
  const slice = Math.max(1, Math.round(unit * 0.8));
  for (let x = 0; x < width; x += slice) {
    const at = x / unit;
    // 군데군데 흘러내리다 멈춘 자락
    const drip = 0.62 + 0.38 * Math.abs(Math.sin(at * 0.16 + Math.sin(at * 0.05) * 1.7)) ** 0.7;
    ctx.drawImage(shape, x, 0, slice, height, x, thick * drip, slice, height);
  }
  const shade = silhouetteOf(cap, "#9db5dd");
  const pen = paint.getContext("2d")!;
  pen.save();
  pen.setTransform(1, 0, 0, 1, 0, 0);
  pen.globalAlpha = 1;
  // 눈 밑의 그늘은 그림 밖으로 나가지 않게 한다.
  pen.globalCompositeOperation = "source-atop";
  pen.globalAlpha = 0.75;
  pen.drawImage(shade, 0, Math.max(1, unit * 1.3));
  pen.globalAlpha = 1;
  pen.globalCompositeOperation = "source-over";
  pen.drawImage(cap, 0, 0);
  pen.restore();
  for (const canvas of [shape, cap, shade]) canvas.width = canvas.height = 0;
};

/** 멀리 있는 언덕과 숲이 눈에 덮인 모습 */
const frosted = (inks: IInk[]): IInk[] =>
  inks.map(ink => (ink.material === "pines" ? { ...ink, material: "snowpines" } : ink.fill && (ink.material === "hill" || ink.material === "road") ? { ...ink, fill: ink.material === "hill" ? shiftOf(ink.fill, 0.12, 0.28, 40) : shiftOf(ink.fill, 0.05, 0.4) } : ink));

/** 아직 굽지 못한 그림을 빛 없이 그린다. 구운 그림으로 바뀔 때 튀지 않게 테두리도 같은 색 계열로 가늘게 긋는다 */
export const sketch = (ctx: CanvasRenderingContext2D, inks: IInk[]) => {
  let under: string | undefined;
  ctx.lineJoin = "round";
  for (const ink of inks) {
    const path = pathOf(ink);
    if (ink.fill) {
      ctx.globalAlpha = ink.fillOpacity;
      ctx.fillStyle = ink.fill;
      ctx.fill(path, ink.rule);
      if (ink.fillOpacity > 0.9) under = ink.fill;
    }
    if (!ink.stroke) continue;
    const isInk = ink.stroke === INK;
    ctx.globalAlpha = ink.strokeOpacity;
    ctx.strokeStyle = isInk ? lineOf(ink.fill ?? under ?? "#8a6a5a") : ink.stroke;
    ctx.lineWidth = isInk ? Math.max(1.2, ink.width * 0.5) : ink.width;
    ctx.lineCap = ink.cap;
    ctx.stroke(path);
  }
  ctx.globalAlpha = 1;
};

interface ISculptOptions {
  /** 바닥에 깔린 것이라 부풀리지 않고 가장자리만 살짝 눌러 준다 */
  isFlat?: boolean;
  sunFrom?: TSunFrom;
  /** 넓은 조각의 가장자리를 둥글리는 반지름. 아이콘처럼 그림판이 작으면 줄인다 */
  roundness?: number;
  /** 나뭇결이나 잎 같은 결을 넣지 않는다 */
  isPlain?: boolean;
  /** 눈이 내린다. 먼 언덕과 길은 눈에 덮인 색으로 굽는다 */
  isSnowy?: boolean;
  /** 눈이 내리면 윗변에 눈을 얹는다 */
  catchesSnow?: boolean;
  /** GPU가 다시 비출 수 있게 굴곡도 남긴다 */
  keepsBumps?: boolean;
}

/** 잎 뭉치의 가장자리가 받는 가장 가파른 기울기. 더 가파르면 유리구슬처럼 테두리에 빛이 맺힌다 */
const LEAF_SLOPE = 0.72;

const softenRim = (data: Float32Array) => {
  for (let at = 0; at < data.length; at += 4) {
    const slope = Math.hypot(data[at]!, data[at + 1]!);
    if (slope <= 0) continue;
    const eased = (LEAF_SLOPE * slope) / (LEAF_SLOPE + slope);
    data[at] = (data[at]! / slope) * eased;
    data[at + 1] = (data[at + 1]! / slope) * eased;
  }
};

/** 잎 뭉치의 굴곡을 번지게 하는 폭(칸) */
const LEAF_BLUR = 6;

/** 기울기를 옆이나 아래로 고르게 번지게 한다. step은 다음 칸까지, lines는 다음 줄까지의 거리다 */
const spreadSlopes = (data: Float32Array, count: number, step: number, rows: number, lines: number) => {
  const wide = LEAF_BLUR * 2 + 1;
  const line = new Float32Array(count + wide);
  for (let row = 0; row < rows; row++)
    for (const channel of [0, 1]) {
      const at = row * lines * 4 + channel;
      line.fill(0);
      for (let i = 0; i < count; i++) line[i + LEAF_BLUR] = data[at + i * step * 4]!;
      let sum = 0;
      for (let i = 0; i < wide - 1; i++) sum += line[i]!;
      for (let i = 0; i < count; i++) {
        sum += line[i + wide - 1]!;
        data[at + i * step * 4] = sum / wide;
        sum -= line[i]!;
      }
    }
};

/** 기울기를 면이 보는 쪽으로 바꿔 8비트에 담는다. 잎은 둥근 면 밖으로도 흩어져 있어서, isLeafy면 면의 끝에서 굴곡이 끊겨 테가 보이지 않게 번지게 한다 */
const bumpsOf = ({ width, height, data }: ICells<Float32Array>, isLeafy: boolean): ICells<Uint8Array> => {
  if (isLeafy)
    for (let i = 0; i < 2; i++) {
      spreadSlopes(data, width, 1, height, width);
      spreadSlopes(data, height, width, width, 1);
    }
  const bumps = new Uint8Array(width * height * 4);
  for (let at = 0; at < bumps.length; at += 4) {
    const [sx, sy] = [data[at]!, data[at + 1]!];
    const size = Math.hypot(sx, sy, 1);
    bumps[at] = Math.round((0.5 - (sx / size) * 0.5) * 255);
    bumps[at + 1] = Math.round((0.5 - (sy / size) * 0.5) * 255);
    bumps[at + 3] = 255;
  }
  return { width, height, data: bumps };
};

/** 부풀리지 않고 통째로 칠하는 넓은 그림 */
const SPREADS: Record<string, (inks: IInk[], ratio: number) => ISheet> = { road: paveRoad, hill: raiseHills, peak: raiseHills, ridge: raiseHills, drift: raiseHills, water: fillWater, city: raiseCity, cliff: raiseCliff, pines: raiseForest, snowpines: raiseForest };

/** 그림 한 묶음을 빛까지 비춰 굽는다. next를 부를 때마다 조금씩 구워서, 걷는 동안 여러 프레임에 나눠 구울 수 있다 */
export function* sculptSlowly(inks: IInk[], ratio: number, { isFlat = false, sunFrom = SUN, roundness = ROUNDNESS, isPlain = false, isSnowy = false, catchesSnow = false, keepsBumps = false }: ISculptOptions = {}): TSteps<ISheet> {
  const spread = SPREADS[inks[0]?.material ?? ""];
  if (spread) return spread(isSnowy ? frosted(inks) : inks, ratio);
  const tight = boxOf(inks);
  const isSmall = Math.max(tight.right - tight.left, tight.bottom - tight.top) < SMALL;
  // 잎은 가장자리를 잎 모양으로 흩트려서 매끈한 바깥선이 남으면 테두리가 겹쳐 보인다.
  const bare = inks.map(ink => (ink.material === "leaf" ? { ...ink, stroke: undefined } : ink));
  const { box, paint, relief } = bakeInks(bare, { ratio, roundness: isFlat ? 5 : roundness, line: LINE, hasSeams: true, cells: isSmall ? 2 : 1 });
  const cells = relief.width / (box.right - box.left);
  const toneAt: TToneAt = (x, y) => {
    const at = (Math.min(relief.height - 1, Math.max(0, Math.round((y - box.top) * cells))) * relief.width + Math.min(relief.width - 1, Math.max(0, Math.round((x - box.left) * cells)))) * 4;
    const sx = relief.data[at]!;
    const sy = relief.data[at + 1]!;
    return smoothstep(-0.35, 0.95, (-sx * sunFrom[0] - sy * sunFrom[1] + sunFrom[2]) / Math.hypot(sx, sy, 1));
  };
  yield;
  if (!isPlain) yield* paintMaterials(paint, box, inks, toneAt, isSnowy && catchesSnow);
  if (isSnowy && catchesSnow) {
    layOnSnow(paint, paint.width / (box.right - box.left));
    yield;
  }

  const isLeafy = !isPlain && inks.some(ink => ink.material === "leaf");
  if (isLeafy) softenRim(relief.data);
  const image = lightOnce(paint, relief, { sunFrom });
  if (!keepsBumps) return { box, image };
  yield;
  return { box, image, bumps: bumpsOf(relief, isLeafy) };
}

/** 남은 일을 한 번에 마친다 */
export const finish = <T,>(steps: TSteps<T>): T => {
  for (;;) {
    const step = steps.next();
    if (step.done) return step.value;
  }
};

export const sculpt = (inks: IInk[], ratio: number, options?: ISculptOptions) => finish(sculptSlowly(inks, ratio, options));
