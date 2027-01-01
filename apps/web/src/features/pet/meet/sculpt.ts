import { bakeInks } from "@/features/pet/gpu/bake";
import { canvasOf, lightOnce, shadeOnce, type TSunFrom } from "@/features/pet/gpu/lightOnce";
import type { ICells } from "@/features/pet/gpu/gl";
import { fadeInks, PROP_FINE, PROP_INK, PROP_LINE } from "@/features/pet/gpu/propLook";
import { isGreen, shiftOf } from "@/features/pet/gpu/tint";
import { boxOf, pathOf, type IBox, type IInk } from "@/features/pet/ink";
import { fillWater, paveRoad, raiseCity, raiseCliff, raiseForest, raiseHills, type ISheet } from "./landPainter";
import { seeded } from "./random";

/**
 * 만나기 배경의 그림을 잉크 선과 두 톤 그늘로 굽는다. 조각마다 부풀려 잰 기울기로 그늘이 지는 쪽을 가르고, 그늘은 굽는 동안 한 번만 넣는다.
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
const materialOf = (ink: IInk) => ink.material || MATERIAL_OF[ink.fill ?? ""] || "";
/** 표시(stageMarks)에 두르는 선의 굵기 */
const MARK_LINE = 1.1;
const SNOW = "#f7f6f6";
const SNOW_SHADE = "#c3cbe0";
/** 넓은 조각의 가장자리를 둥글리는 반지름 */
const ROUNDNESS = 17;
/** 이보다 작은 그림은 칸을 촘촘히 나눠야 둥근 면이 각져 보이지 않는다 */
const SMALL = 130;

/** 끊어 가며 하는 일. 다 끝나면 T를 준다 */
export type TSteps<T = void> = Generator<undefined, T, undefined>;

/** 잎 하나의 모양으로 둘레를 두른 둥근 덩이 */
const tuftOf = (x: number, y: number, r: number, size: number, random: () => number) => {
  const path = new Path2D();
  const count = Math.max(6, Math.round((r * Math.PI * 2) / (size * 1.5)));
  const turn = random() * Math.PI;
  path.ellipse(x, y, r, r * 0.92, 0, 0, Math.PI * 2);
  for (let i = 0; i < count; i++) {
    const angle = turn + (i / count) * Math.PI * 2;
    const [px, py] = [x + Math.cos(angle) * r * 0.94, y + Math.sin(angle) * r * 0.86];
    const reach = size * (0.72 + random() * 0.3);
    path.moveTo(px + reach, py);
    path.arc(px, py, reach, 0, Math.PI * 2);
  }
  return path;
};

const onCanvas = (ctx: CanvasRenderingContext2D, x: number, y: number): [number, number] => {
  const { a, b, c, d, e, f } = ctx.getTransform();
  return [a * x + c * y + e, b * x + d * y + f];
};

/** 잎. 가장자리를 잎 모양으로 두르고, 그늘 한 톤 위에 볕 든 덩이를 얹는다. 덩이 사이로 남은 그늘이 가지 뭉치를 가른다 */
function* paintLeaves(ctx: CanvasRenderingContext2D, ink: IInk, path: Path2D, random: () => number, isSnowy: boolean): TSteps {
  const fill = ink.fill!;
  const box = boxOf([ink]);
  const [width, height] = [box.right - box.left, box.bottom - box.top];
  const size = Math.min(9, Math.max(2, Math.min(width, height) * 0.07));
  const isLeafy = isGreen(fill);
  const [shade, light] = [shiftOf(fill, -0.07, 1.05, isLeafy ? 8 : -4), isSnowy ? "#f4f5f8" : shiftOf(fill, 0.028, 1, isLeafy ? -5 : 0)];
  const rim = new Path2D(path);
  for (let i = 0, from: readonly [number, number] | undefined; i < ink.points.length; i += 2) {
    const to = [ink.points[i]!, ink.points[i + 1]!] as const;
    // 조절점이 모양 밖으로 나간 곡선도 있어서, 모양 가까이에 있는 점에만 잎을 단다.
    const steps = from ? Math.min(6, Math.ceil(Math.hypot(to[0] - from[0], to[1] - from[1]) / (size * 1.5))) : 1;
    for (let step = 1; step <= steps; step++) {
      const [x, y] = from ? [from[0] + ((to[0] - from[0]) * step) / steps, from[1] + ((to[1] - from[1]) * step) / steps] : to;
      ctx.lineWidth = size * 1.3;
      if (!ctx.isPointInStroke(path, ...onCanvas(ctx, x, y))) continue;
      const reach = size * (0.62 + random() * 0.4);
      rim.moveTo(x + reach, y);
      rim.arc(x, y, reach, 0, Math.PI * 2);
    }
    from = to;
  }
  ctx.lineJoin = "round";
  ctx.strokeStyle = PROP_INK;
  ctx.lineWidth = PROP_LINE * 2;
  ctx.stroke(rim);
  ctx.fillStyle = shade;
  ctx.fill(rim);
  yield;
  const reach = Math.max(6, Math.min(width, height) * 0.25);
  const lobes: { x: number; y: number; r: number }[] = [];
  for (let tries = 0; lobes.length < 18 && tries < 240; tries++) {
    const at = { x: box.left + random() * width, y: box.top + random() * height, r: reach * (0.74 + random() * 0.4) };
    if (!ctx.isPointInPath(path, ...onCanvas(ctx, at.x, at.y))) continue;
    if (lobes.every(each => Math.hypot(each.x - at.x, each.y - at.y) > reach * 0.86)) lobes.push(at);
  }
  lobes.sort((a, b) => b.y - a.y);
  ctx.save();
  ctx.globalCompositeOperation = "source-atop";
  for (const { x, y, r } of lobes) {
    // 밑으로 갈수록 그늘이 넓게 남아 나무갓이 둥글어 보인다.
    const low = (y - box.top) / height;
    ctx.fillStyle = fill;
    ctx.fill(tuftOf(x + r * 0.16, y - r * (0.16 + low * 0.3), r * (1.02 - low * 0.16), size, random));
  }
  yield;
  for (const { x, y, r } of lobes) {
    if (y > box.top + height * (isSnowy ? 0.8 : 0.46)) continue;
    ctx.fillStyle = light;
    ctx.fill(tuftOf(x + r * 0.34, y - r * 0.44, r * (isSnowy ? 0.5 : 0.4), size * 0.7, random));
  }
  ctx.restore();
}

/** 나뭇결. 긴 쪽을 따라 가는 잉크 선을 몇 줄만 긋는다 */
const paintWood = (ctx: CanvasRenderingContext2D, ink: IInk, random: () => number) => {
  const box = boxOf([ink]);
  const [width, height] = [box.right - box.left, box.bottom - box.top];
  const isTall = height > width;
  const [long, across] = isTall ? [height, width] : [width, height];
  ctx.lineCap = "round";
  ctx.strokeStyle = PROP_INK;
  ctx.globalAlpha = 0.34;
  ctx.lineWidth = PROP_FINE * 0.8;
  for (let i = 0, count = Math.min(9, Math.round(across / 9)); i < count; i++) {
    const at = ((i + 0.3 + random() * 0.4) / count) * across;
    const from = random() * long * 0.6;
    const to = from + long * (0.14 + random() * 0.26);
    ctx.beginPath();
    if (isTall) {
      ctx.moveTo(box.left + at, box.top + from);
      ctx.lineTo(box.left + at, box.top + to);
    } else {
      ctx.moveTo(box.left + from, box.top + at);
      ctx.lineTo(box.left + to, box.top + at);
    }
    ctx.stroke();
  }
};

/** 돌. 한 톤 다른 얼룩 몇 개만 얹는다 */
const paintStone = (ctx: CanvasRenderingContext2D, ink: IInk, random: () => number) => {
  const box = boxOf([ink]);
  const [width, height] = [box.right - box.left, box.bottom - box.top];
  const tones = [shiftOf(ink.fill!, -0.045), shiftOf(ink.fill!, 0.035)];
  for (let i = 0, count = Math.min(16, Math.round((width * height) / 520)); i < count; i++) {
    const r = 1.6 + random() * 3.4;
    ctx.fillStyle = tones[i % 2]!;
    ctx.beginPath();
    ctx.ellipse(box.left + random() * width, box.top + random() * height, r, r * 0.6, 0, 0, Math.PI * 2);
    ctx.fill();
  }
};

/** 쌓인 눈. 흰 면 아래쪽에 푸른 그늘 한 톤을 물결처럼 깐다 */
const paintSnow = (ctx: CanvasRenderingContext2D, ink: IInk, random: () => number) => {
  const box = boxOf([ink]);
  const [width, height] = [box.right - box.left, box.bottom - box.top];
  ctx.fillStyle = SNOW;
  ctx.fillRect(box.left, box.top, width, height);
  ctx.fillStyle = SNOW_SHADE;
  ctx.beginPath();
  ctx.moveTo(box.left, box.bottom);
  const waves = Math.max(2, Math.round(width / 26));
  for (let i = 0; i <= waves * 4; i++) ctx.lineTo(box.left + (width * i) / (waves * 4), box.top + height * (0.68 - (i / (waves * 4)) * 0.14 + Math.sin((i / 4) * Math.PI * 2 + random() * 0.4) * 0.05));
  ctx.lineTo(box.right, box.bottom);
  ctx.fill();
};

/** 지붕. 평평한 기와를 줄마다 어긋나게 얹고 아랫변만 잉크 선으로 긋는다 */
const paintTiles = (ctx: CanvasRenderingContext2D, ink: IInk, random: () => number) => {
  const box = boxOf([ink]);
  const width = 26;
  const height = 17;
  const tones = [ink.fill!, shiftOf(ink.fill!, 0.022), shiftOf(ink.fill!, -0.022)];
  let row = 0;
  ctx.strokeStyle = PROP_INK;
  ctx.lineWidth = PROP_FINE;
  for (let y = box.top - 4; y < box.bottom + height; y += height * 0.74, row++)
    for (let x = box.left - width + (row % 2) * width * 0.5; x < box.right + width; x += width) {
      const edge = new Path2D();
      edge.moveTo(x, y + height * 0.5);
      edge.quadraticCurveTo(x + width / 2, y + height * 1.28, x + width, y + height * 0.5);
      const tile = new Path2D(edge);
      tile.lineTo(x + width, y);
      tile.lineTo(x, y);
      ctx.globalAlpha = 1;
      ctx.fillStyle = tones[Math.floor(random() * tones.length)]!;
      ctx.fill(tile);
      ctx.globalAlpha = 0.5;
      ctx.stroke(edge);
    }
};

/** 재질마다 결을 그려 넣는다. 뒤에 그린 조각이 덮은 자리는 비켜 간다 */
function* paintMaterials(paint: HTMLCanvasElement, box: IBox, inks: IInk[], isSnowy: boolean): TSteps {
  const random = seeded(inks.length * 31 + Math.round(box.right - box.left));
  const ctx = paint.getContext("2d")!;
  let sheet: CanvasRenderingContext2D | undefined;
  for (const [index, ink] of inks.entries()) {
    const { material } = ink;
    if (!material || !ink.fill || ink.fillOpacity < 0.9 || ink.area < 90) continue;
    sheet ??= canvasOf(paint.width, paint.height).getContext("2d")!;
    sheet.setTransform(1, 0, 0, 1, 0, 0);
    sheet.globalCompositeOperation = "source-over";
    sheet.globalAlpha = 1;
    sheet.clearRect(0, 0, paint.width, paint.height);
    sheet.setTransform(paint.width / (box.right - box.left), 0, 0, paint.height / (box.bottom - box.top), 0, 0);
    sheet.translate(-box.left, -box.top);
    const path = pathOf(ink);
    if (material === "leaf") yield* paintLeaves(sheet, ink, path, random, isSnowy);
    else {
      sheet.save();
      sheet.clip(path, ink.rule);
      if (material === "wood") paintWood(sheet, ink, random);
      else if (material === "stone") paintStone(sheet, ink, random);
      else if (material === "roof") paintTiles(sheet, ink, random);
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
  const shape = silhouetteOf(paint, SNOW);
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
  const shade = silhouetteOf(cap, SNOW_SHADE);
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

/** 아직 굽지 못한 그림을 그늘 없이 그린다. 구운 그림으로 바뀔 때 튀지 않게 선과 색을 구운 그림에 맞춘다 */
export const sketch = (ctx: CanvasRenderingContext2D, inks: IInk[]) => {
  ctx.lineJoin = "round";
  for (const ink of fadeInks(inks)) {
    const path = pathOf(ink);
    const isInk = ink.stroke === INK;
    if (ink.stroke) {
      ctx.globalAlpha = ink.strokeOpacity;
      ctx.strokeStyle = ink.stroke === INK ? PROP_INK : ink.stroke;
      ctx.lineWidth = isInk ? PROP_LINE * (ink.fill ? 2 : 1) : ink.width;
      ctx.lineCap = ink.cap;
      ctx.stroke(path);
    }
    if (!ink.fill) continue;
    ctx.globalAlpha = ink.fillOpacity;
    ctx.fillStyle = ink.fill;
    ctx.fill(path, ink.rule);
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
  /** 캐릭터 둘레로 떠오르는 표시처럼 볼록하게 비춘다. 색도 바래지 않는다 */
  isPuffy?: boolean;
  /** 눈이 내린다. 먼 언덕과 길은 눈에 덮인 색으로 굽는다 */
  isSnowy?: boolean;
  /** 눈이 내리면 윗변에 눈을 얹는다 */
  catchesSnow?: boolean;
  /** GPU가 다시 비출 수 있게 굴곡도 남긴다 */
  keepsBumps?: boolean;
}

/** 잎 뭉치의 가장자리가 받는 가장 가파른 기울기. 더 가파르면 밤에 불빛이 테두리에만 맺힌다 */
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

const fabricOf = (ink: IInk): IInk => {
  const material = materialOf(ink);
  // 잎은 가장자리를 잎 모양으로 흩트려서 매끈한 바깥선이 남으면 테두리가 겹쳐 보인다.
  return material === ink.material && material !== "leaf" ? ink : { ...ink, material, stroke: material === "leaf" ? undefined : ink.stroke };
};
const fabrics = new WeakMap<IInk[], IInk[]>();
/** 재질은 바래기 전의 색으로 알아봐서, 재질을 적어 둔 다음에 색을 바랜다 */
const fabricsOf = (inks: IInk[]) => {
  let made = fabrics.get(inks);
  if (!made) fabrics.set(inks, (made = fadeInks(inks.map(fabricOf))));
  return made;
};

/** 그림 한 묶음을 그늘까지 넣어 굽는다. next를 부를 때마다 조금씩 구워서, 걷는 동안 여러 프레임에 나눠 구울 수 있다 */
export function* sculptSlowly(inks: IInk[], ratio: number, { isFlat = false, sunFrom = SUN, roundness = ROUNDNESS, isPlain = false, isPuffy = false, isSnowy = false, catchesSnow = false, keepsBumps = false }: ISculptOptions = {}): TSteps<ISheet> {
  const tight = boxOf(inks);
  const cells = Math.max(tight.right - tight.left, tight.bottom - tight.top) < SMALL ? 2 : 1;
  if (isPuffy) {
    const { box, paint, relief } = bakeInks(inks, { ratio, roundness, line: MARK_LINE, isPuffy, hasSeams: true, cells });
    return { box, image: lightOnce(paint, relief, { sunFrom }) };
  }
  const spread = SPREADS[inks[0]?.material ?? ""];
  if (spread) return spread(fadeInks(isSnowy ? frosted(inks) : inks), ratio);
  const made = fabricsOf(inks);
  const { box, paint, relief } = bakeInks(made, { ratio, roundness: isFlat ? 5 : roundness, hasSeams: true, sunX: sunFrom[0], cells });
  yield;
  if (!isPlain) yield* paintMaterials(paint, box, made, isSnowy && catchesSnow);
  const isLeafy = !isPlain && made.some(ink => ink.material === "leaf");
  if (isLeafy) softenRim(relief.data);
  shadeOnce(paint, relief, { sunFrom });
  if (isSnowy && catchesSnow) {
    yield;
    layOnSnow(paint, paint.width / (box.right - box.left));
  }
  if (!keepsBumps) return { box, image: paint };
  yield;
  return { box, image: paint, bumps: bumpsOf(relief, isLeafy) };
}

/** 남은 일을 한 번에 마친다 */
export const finish = <T,>(steps: TSteps<T>): T => {
  for (;;) {
    const step = steps.next();
    if (step.done) return step.value;
  }
};

export const sculpt = (inks: IInk[], ratio: number, options?: ISculptOptions) => finish(sculptSlowly(inks, ratio, options));
