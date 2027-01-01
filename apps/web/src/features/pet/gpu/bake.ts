import { boxOf, createClipper, isSameShape, pathOf, type IBox, type IInk } from "@/features/pet/ink";
import type { ICells } from "./gl";
import { blur, gridOf, halve, inflate, type IGrid } from "./inflate";
import { PROP_FINE, PROP_INK, PROP_LINE, PROP_SHADE } from "./propLook";
import { isDarker, lineOf, rgbOf } from "./tint";

/**
 * 손그림 한 묶음을 GPU가 빛을 비출 수 있는 텍스처로 굽는다. 색은 canvas로 칠하고, 조각마다 풍선처럼 부풀려 높이의 기울기를 잰다.
 * 그림은 그대로 두고 굵은 검은 선만 캐릭터와 같은 가는 갈색 잉크 선으로 바꾼다. 기울기는 그늘이 지는 쪽을 가르는 데만 쓴다
 */

export interface ISheet {
  /** 그림 좌표로 잰 자리. 텍스처들이 모두 이 네모를 덮는다 */
  box: IBox;
  paint: HTMLCanvasElement;
  /** 칸마다 높이의 기울기 x, y와 살갗인 정도, 머리카락인 정도 */
  relief: ICells<Float32Array>;
  /** 넓게 번진 실루엣. 아래 부위에 드리우는 그늘로 쓴다 */
  soft: ICells<Uint8Array>;
}

export interface IBakeOptions {
  /** 그림 한 칸의 화소 수 */
  ratio: number;
  /** 넓은 조각의 가장자리를 이 반지름으로 둥글린다 */
  roundness: number;
  skin?: string;
  isHair?: (ink: IInk) => boolean;
  /** 바깥선 굵기. 비우면 캐릭터의 선과 같다 */
  line?: number;
  /** 캐릭터 둘레로 떠오르는 표시처럼 볼록하게 비출 그림이다. 잉크 선 대신 채운 색을 진하게 한 선을 두르고, 겹친 조각과 주름에 번진 그늘을 넣는다 */
  isPuffy?: boolean;
  /** 해가 있는 쪽의 x. 겹친 조각은 그 반대쪽 아래로 그늘을 드리운다 */
  sunX?: number;
  /** 짝 없이 홀로 그은 검은 선의 색 */
  bareLine?: string;
  /** 면 위에 홀로 그은 검은 선을 그 면에 파인 이음매로 본다. 안경테처럼 면 위에 얹힌 선이 있는 그림에서는 켜지 않는다 */
  hasSeams?: boolean;
  /** 이 자리만 굽는다. 비우면 그림이 차지하는 만큼이다 */
  area?: IBox;
  /** 그림 한 칸을 나눈 높이 칸 수. 높이는 매끄러워서 색보다 성기게 재도 된다 */
  cells?: number;
  /** 앞머리를 뒷머리(back)와 한 덩어리로 보이게 굽는다. 바깥선은 둘 사이에 낀 얼굴과 귀(front) 위에서만 긋고 굴곡도 이어 준다 */
  merge?: { back: IInk[]; front: IInk[] };
}

const CELLS = 2;
/** 번진 그림자가 잘리지 않게 두는 여백 */
const MARGIN = 9;
/** 그늘이 번지는 폭. 높이 칸의 두 배인 칸으로 잰다 */
const SOFTNESS = 2;
const INK = "#2d2b28";
const BARE_LINE = "#5b4644";
/** 그림보다 훨씬 큰 네모. 도형 바깥만 남기고 자를 때 쓴다 */
const FAR = 4000;
/** 가장자리에서 기울기가 끝없이 커지는 것을 막는다 */
const STEEPEST = 2.6;

let scratch: CanvasRenderingContext2D | undefined;
let probe: CanvasRenderingContext2D | undefined;
let ring: CanvasRenderingContext2D | undefined;

const isOutline = (ink: IInk) => !ink.fill && ink.stroke === INK && ink.strokeOpacity > 0.9;
/** 주름과 박음질, 머릿결처럼 옅게 그은 선 */
const isGroove = (ink: IInk) => !ink.fill && ink.strokeOpacity < 0.8;
const isOpenShape = (ink: IInk) => !!ink.fill && !ink.ops.includes(2);
const lineWidthOf = (ink: IInk, line: number) => Math.min(line, ink.width * 0.45);

/** 선이 지나가는 자리에 채운 면이 있으면 그중 맨 위의 것을 준다 */
export const surfaceUnder = (ink: IInk, filled: IInk[]) => {
  probe ??= document.createElement("canvas").getContext("2d")!;
  const { points } = ink;
  return filled.findLast(each => {
    const path = pathOf(each);
    let hits = 0;
    for (let i = 0; i < points.length; i += 2) if (probe!.isPointInPath(path, points[i]!, points[i + 1]!, each.rule)) hits += 1;
    return hits > points.length * 0.3;
  });
};

/** 검은 선 위에 같은 선을 더 가늘게 그어 테두리를 낸 짝. 테두리만 가늘게 하고 속은 그만큼 굵힌다 */
const coreOf = (inks: IInk[], index: number) => {
  const ink = inks[index]!;
  const next = inks[index + 1];
  return next && isOutline(ink) && !next.fill && next.stroke && next.width < ink.width && isSameShape(ink, next) ? next : undefined;
};

const strokeWith = (ctx: CanvasRenderingContext2D, path: Path2D, color: string, width: number, cap: CanvasLineCap) => {
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.lineCap = cap;
  ctx.lineJoin = "round";
  ctx.stroke(path);
};

/** 앞머리 바깥선을 그을 자리. 얼굴과 그 아래, 그리고 뒷머리가 없는 곳이다 */
const seamlessClip = ({ back, front }: NonNullable<IBakeOptions["merge"]>) => {
  const face = new Path2D();
  for (const ink of front) face.addPath(pathOf(ink));
  face.rect(-FAR, 96, FAR * 2, FAR);
  const outside = new Path2D();
  outside.rect(-FAR, -FAR, FAR * 2, FAR * 2);
  for (const ink of back) outside.addPath(pathOf(ink));
  return [
    [face, "nonzero"],
    [outside, "evenodd"],
  ] as const;
};

interface IPaintOptions extends Required<Pick<IBakeOptions, "ratio" | "line" | "bareLine" | "sunX">>, Pick<IBakeOptions, "isHair" | "merge" | "isPuffy"> {
  seams: Map<IInk, IInk>;
}

/** 겹친 조각이 바로 밑 조각에 드리우는 그늘의 색 */
const DROP = `rgba(${rgbOf(PROP_SHADE.color).map(v => Math.round(v * 255)).join(", ")}, ${PROP_SHADE.amount * 1.15})`;

const paintInks = (ctx: CanvasRenderingContext2D, inks: IInk[], { ratio, line, bareLine, isHair, merge, isPuffy, sunX, seams }: IPaintOptions) => {
  const edgeOf = (color: string) => (isPuffy ? lineOf(color) : PROP_INK);
  let widened: { ink: IInk; width: number } | undefined;
  const filled: IInk[] = [];
  const clips = merge && seamlessClip(merge);
  for (const [index, ink] of inks.entries()) {
    const path = pathOf(ink);
    ctx.save();
    for (const clip of ink.clip ?? []) ctx.clip(pathOf(clip), clip.rule);
    if (ink.fill) {
      const cap = isOpenShape(ink) ? "butt" : ink.cap;
      const edge = ink.stroke === INK ? edgeOf(ink.fill) : ink.stroke;
      const inner = ink.width - lineWidthOf(ink, line) * 2;
      const paint = () => {
        if (edge && clips) {
          strokeWith(ctx, path, ink.fill!, ink.width, cap);
          for (const [clip, rule] of clips) {
            ctx.save();
            ctx.clip(clip, rule);
            strokeWith(ctx, path, edge, ink.width, cap);
            ctx.restore();
          }
        } else if (edge) strokeWith(ctx, path, edge, ink.width, cap);
        ctx.fillStyle = ink.fill!;
        ctx.fill(path, ink.rule);
        if (edge && inner > 0) strokeWith(ctx, path, ink.fill!, inner, cap);
      };
      if (ink.fillOpacity > 0.9 && filled.length > 0 && ink.area > (isPuffy ? 24 : 90)) {
        // 겹친 조각이 바로 밑 조각에 드리우는 그늘. 그림이 없는 자리에는 남지 않는다.
        const depth = Math.min(1, Math.sqrt(ink.area) / 40);
        ctx.save();
        ctx.globalCompositeOperation = "source-atop";
        ctx.shadowColor = isPuffy ? "rgba(70, 30, 62, 0.42)" : DROP;
        ctx.shadowBlur = isPuffy ? (1.6 + depth * 3.4) * ratio : 0;
        ctx.shadowOffsetX = (isPuffy ? 0.5 : -Math.sign(sunX) * (0.5 + depth * 1.1)) * ratio;
        ctx.shadowOffsetY = (isPuffy ? 0.7 + depth * 1.1 : 0.8 + depth * 1.6) * ratio;
        paint();
        ctx.restore();
      }
      ctx.globalAlpha = ink.fillOpacity;
      if (ink.fillOpacity > 0.9 || !edge) paint();
      else {
        ctx.fillStyle = ink.fill;
        ctx.fill(path, ink.rule);
        ctx.globalAlpha = ink.strokeOpacity;
        strokeWith(ctx, path, edge, lineWidthOf(ink, line), cap);
      }
      filled.push(ink);
    } else if (ink.stroke) {
      ctx.globalAlpha = ink.strokeOpacity;
      if (ink.dash) ctx.setLineDash(ink.dash);
      const core = coreOf(inks, index);
      const surface = seams.get(ink);
      const under = isOutline(ink) ? filled.findLast(each => isSameShape(each, ink)) : undefined;
      if (core) {
        strokeWith(ctx, path, edgeOf(core.stroke!), ink.width, ink.cap);
        widened = { ink: core, width: ink.width - Math.min(line, (ink.width - core.width) / 2 + 0.4) * 2 };
      } else if (under) {
        // 무늬를 그린 뒤 다시 두른 바깥선. 안쪽 절반은 무늬를 덮으니 바깥 가장자리만 남긴다.
        ring ??= document.createElement("canvas").getContext("2d")!;
        // 크기를 다시 넣으면 앞에 그린 것이 지워진다.
        ring.canvas.width = ctx.canvas.width;
        ring.canvas.height = ctx.canvas.height;
        ring.setTransform(ctx.getTransform());
        strokeWith(ring, path, edgeOf(under.fill!), ink.width, ink.cap);
        ring.globalCompositeOperation = "destination-out";
        ring.fill(path, under.rule);
        strokeWith(ring, path, "#000", ink.width - lineWidthOf(ink, line) * 2, ink.cap);
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.drawImage(ring.canvas, 0, 0);
      } else if (widened?.ink === ink) strokeWith(ctx, path, ink.stroke, widened.width, ink.cap);
      else if (surface) strokeWith(ctx, path, edgeOf(surface.fill!), isPuffy ? Math.min(1.3, ink.width * 0.5) : Math.min(line, ink.width * 0.5), ink.cap);
      else if (isOutline(ink)) strokeWith(ctx, path, bareLine, isPuffy ? Math.max(1.1, ink.width * 0.72) : Math.max(line, ink.width * 0.34), ink.cap);
      else if (isGroove(ink) && ink.stroke === INK && !isPuffy) strokeWith(ctx, path, PROP_INK, Math.min(PROP_FINE, ink.width * 0.5), ink.cap);
      else if (isGroove(ink)) {
        // 옅은 주름선은 바탕색을 진하게 한 색으로 바꾼다. 회색이 섞이면 때가 탄 것처럼 보인다.
        const cloth = filled.findLast(each => each.area > 60 && each.fillOpacity > 0.9);
        const isStrand = !!cloth && !!isHair?.(cloth);
        ctx.globalAlpha = ink.strokeOpacity * (isStrand ? 0.5 : 0.75);
        strokeWith(ctx, path, cloth && (isStrand || isDarker(ink.stroke, cloth.fill!)) ? lineOf(cloth.fill!) : ink.stroke, ink.width * (isStrand ? 0.6 : 0.72), ink.cap);
      } else strokeWith(ctx, path, ink.stroke, ink.width * (ink.cap === "butt" ? 1 : 0.9), ink.cap);
    }
    ctx.restore();
  }
};

interface IRegion {
  left: number;
  top: number;
  width: number;
  height: number;
}

/** 조각 하나가 칸을 덮은 정도를 읽는다 */
const readCover = (region: IRegion, box: IBox, cells: number, draw: (ctx: CanvasRenderingContext2D) => void): IGrid => {
  scratch ??= document.createElement("canvas").getContext("2d", { willReadFrequently: true })!;
  const { canvas } = scratch;
  if (canvas.width < region.width || canvas.height < region.height) {
    canvas.width = Math.max(canvas.width, region.width);
    canvas.height = Math.max(canvas.height, region.height);
  }
  scratch.save();
  scratch.setTransform(1, 0, 0, 1, 0, 0);
  scratch.clearRect(0, 0, region.width, region.height);
  scratch.setTransform(cells, 0, 0, cells, -box.left * cells - region.left, -box.top * cells - region.top);
  scratch.fillStyle = "#000";
  scratch.strokeStyle = "#000";
  scratch.lineJoin = "round";
  draw(scratch);
  scratch.restore();
  const pixels = scratch.getImageData(0, 0, region.width, region.height).data;
  const grid = gridOf(region.width, region.height);
  for (let y = 1; y < region.height - 1; y++) for (let x = 1, i = y * region.width + 1; x < region.width - 1; x++, i++) grid.data[i] = pixels[i * 4 + 3]! / 255;
  return grid;
};

const drawShape = (ctx: CanvasRenderingContext2D, ink: IInk, width = ink.width) => {
  const path = pathOf(ink);
  for (const clip of ink.clip ?? []) ctx.clip(pathOf(clip), clip.rule);
  if (ink.fill) ctx.fill(path, ink.rule);
  if (ink.stroke) {
    ctx.lineWidth = width;
    ctx.lineCap = isOpenShape(ink) ? "butt" : ink.cap;
    if (ink.dash) ctx.setLineDash(ink.dash);
    ctx.stroke(path);
  }
};

export const bakeInks = (inks: IInk[], { ratio, roundness, skin, isHair, line = PROP_LINE, isPuffy = false, sunX = -1, bareLine = isPuffy ? BARE_LINE : PROP_INK, hasSeams = false, merge, area, cells = CELLS }: IBakeOptions): ISheet => {
  const tight = boxOf(inks);
  const box: IBox = area ?? { left: Math.floor(tight.left - MARGIN), top: Math.floor(tight.top - MARGIN), right: Math.ceil(tight.right + MARGIN), bottom: Math.ceil(tight.bottom + MARGIN) };
  const columns = (box.right - box.left) * cells;
  const rows = (box.bottom - box.top) * cells;

  const paint = document.createElement("canvas");
  paint.width = Math.round((box.right - box.left) * ratio);
  paint.height = Math.round((box.bottom - box.top) * ratio);
  const ctx = paint.getContext("2d")!;
  ctx.setTransform(paint.width / (box.right - box.left), 0, 0, paint.height / (box.bottom - box.top), 0, 0);
  ctx.translate(-box.left, -box.top);
  const seams = new Map<IInk, IInk>();
  if (hasSeams)
    for (const [index, ink] of inks.entries()) {
      if (!isOutline(ink) || coreOf(inks, index)) continue;
      const surface = surfaceUnder(ink, inks.slice(0, index).filter(each => each.fill && each.fillOpacity > 0.9));
      if (surface && !isSameShape(surface, ink)) seams.set(ink, surface);
    }
  paintInks(ctx, inks, { ratio, line, bareLine, isHair, merge, isPuffy, sunX, seams });

  const cover = gridOf(columns, rows);
  const relief = new Float32Array(columns * rows * 4);
  const regionOf = (own: IBox, pad: number): IRegion => {
    const left = Math.max(0, Math.floor((own.left - box.left - pad) * cells) - 2);
    const top = Math.max(0, Math.floor((own.top - box.top - pad) * cells) - 2);
    return {
      left,
      top,
      width: Math.min(columns, Math.ceil((own.right - box.left + pad) * cells) + 2) - left,
      height: Math.min(rows, Math.ceil((own.bottom - box.top + pad) * cells) + 2) - top,
    };
  };
  const coverOf = (region: IRegion, draw: (ctx: CanvasRenderingContext2D) => void) => readCover(region, box, cells, draw);

  /** 조각의 높이를 이미 쌓인 높이 위에 얹는다. keep은 밑에 깔린 기울기를 남기는 정도다 */
  const pile = (region: IRegion, mask: IGrid, height: IGrid, keep: number, paintOver?: (at: number, m: number) => void) => {
    const { width, data } = height;
    for (let y = 1; y < region.height - 1; y++)
      for (let x = 1; x < region.width - 1; x++) {
        const i = y * width + x;
        const m = mask.data[i]!;
        if (m <= 0.004) continue;
        const at = ((region.top + y) * columns + region.left + x) * 4;
        const dx = Math.max(-STEEPEST, Math.min(STEEPEST, (data[i + 1]! - data[i - 1]!) / 2));
        const dy = Math.max(-STEEPEST, Math.min(STEEPEST, (data[i + width]! - data[i - width]!) / 2));
        relief[at] = relief[at]! * (1 - m + m * keep) + dx * m;
        relief[at + 1] = relief[at + 1]! * (1 - m + m * keep) + dy * m;
        paintOver?.(at, m);
      }
  };

  const cores = new Set<IInk>();
  for (const [index, ink] of inks.entries()) {
    if (cores.has(ink)) continue;
    const own = boxOf([ink]);
    if (own.right < box.left || own.left > box.right || own.bottom < box.top || own.top > box.bottom) continue;
    if (ink.fill && ink.fillOpacity > 0.6) {
      const isOpen = isOpenShape(ink);
      const region = regionOf(own, isOpen ? 9 : 0);
      if (region.width < 4 || region.height < 4) continue;
      const mask = coverOf(region, pen => drawShape(pen, ink));
      // 소매처럼 한쪽이 열린 조각과 뒷머리에 이어진 앞머리는 이어진 쪽까지 넘겨 부풀려서 이음매가 꺼지지 않게 한다.
      const swollen = isOpen
        ? coverOf(region, pen => {
            drawShape(pen, ink);
            pen.beginPath();
            pen.moveTo(ink.points[0]!, ink.points[1]!);
            pen.lineTo(ink.points.at(-2)!, ink.points.at(-1)!);
            pen.lineWidth = 16;
            pen.lineCap = "round";
            pen.stroke();
          })
        : merge
          ? coverOf(region, pen => {
              for (const back of merge.back) {
                pen.save();
                drawShape(pen, back);
                pen.restore();
              }
              pen.globalCompositeOperation = "destination-out";
              for (const front of merge.front) pen.fill(pathOf(front));
              pen.globalCompositeOperation = "source-over";
              drawShape(pen, ink);
            })
          : mask;
      let overlap = 0;
      let total = 0;
      for (let y = 0; y < region.height; y++)
        for (let x = 0; x < region.width; x++) {
          const m = mask.data[y * region.width + x]!;
          total += m;
          overlap += m * cover.data[(region.top + y) * columns + region.left + x]!;
        }
      const isOnTop = total > 0 && overlap / total > 0.55;
      const small = Math.min(own.right - own.left, own.bottom - own.top);
      const radius = isOnTop ? Math.min(roundness, Math.max(1.2, small * 0.2)) : roundness;
      const isSkin = !!skin && ink.fill === skin;
      const hair = isHair?.(ink) ? 1 : 0;
      pile(region, mask, inflate(swollen, radius * cells), isOnTop ? 0.85 : 0, (at, m) => {
        relief[at + 2] = relief[at + 2]! * (1 - m) + (isSkin ? m : 0);
        relief[at + 3] = relief[at + 3]! * (1 - m) + hair * m;
        cover.data[at / 4] = Math.max(cover.data[at / 4]!, m);
      });
    } else if (ink.stroke && !ink.fill) {
      const core = coreOf(inks, index);
      if (core) {
        // 테두리 짝은 바깥 굵기로 한 번만 부풀린다.
        cores.add(core);
        const region = regionOf(own, 0);
        const mask = coverOf(region, pen => drawShape(pen, ink));
        pile(region, mask, inflate(mask, roundness * cells), 0.4, (at, m) => {
          relief[at + 2] = relief[at + 2]! * (1 - m);
          relief[at + 3] = relief[at + 3]! * (1 - m);
          cover.data[at / 4] = Math.max(cover.data[at / 4]!, m);
        });
        continue;
      }
      if (!isPuffy && (isGroove(ink) || seams.has(ink))) continue;
      const region = regionOf(own, 2);
      const mask = coverOf(region, pen => drawShape(pen, ink));
      if (isGroove(ink) || seams.has(ink)) {
        // 선을 따라 얕게 파서 빛이 맺히게 한다.
        const dent = blur(mask, ink.width * 0.55 * cells);
        for (let i = 0; i < dent.data.length; i++) dent.data[i]! *= -ink.width * cells * 0.8;
        const everywhere = gridOf(region.width, region.height);
        for (let y = 0; y < region.height; y++) for (let x = 0; x < region.width; x++) everywhere.data[y * region.width + x] = cover.data[(region.top + y) * columns + region.left + x]!;
        pile(region, everywhere, dent, 1);
      } else
        pile(region, mask, inflate(mask, roundness * cells), 0.5, (at, m) => {
          cover.data[at / 4] = Math.max(cover.data[at / 4]!, m);
        });
    }
  }

  const spread = blur(halve(cover), SOFTNESS);
  const soft = { width: spread.width, height: spread.height, data: Uint8Array.from(spread.data, v => Math.round(Math.min(1, v) * 255)) };
  return { box, paint, relief: { width: columns, height: rows, data: relief }, soft };
};

/** 캐릭터는 가는 선으로 그려서 가구보다 촘촘한 칸으로 실루엣을 재야 그늘의 가장자리가 뭉개지지 않는다 */
const FLAT_CELLS = 4;
const FLAT_MARGIN = 4;

/**
 * 그늘과 윤기까지 그려 넣은 그림을 선과 색 그대로 굽는다. 굴곡을 재지 않아서 온 볕을 고르게 받는다.
 * castsShadow가 true면 아래 부위에 드리울 실루엣(soft)도 남긴다. 무늬처럼 다른 면 안에 잘라 그린 조각은 실루엣에 넣지 않는다
 */
export const bakeFlat = (inks: IInk[], ratio: number, castsShadow: boolean): ISheet => {
  const tight = boxOf(inks);
  const box: IBox = { left: Math.floor(tight.left - FLAT_MARGIN), top: Math.floor(tight.top - FLAT_MARGIN), right: Math.ceil(tight.right + FLAT_MARGIN), bottom: Math.ceil(tight.bottom + FLAT_MARGIN) };
  const [width, height] = [box.right - box.left, box.bottom - box.top];
  const paint = document.createElement("canvas");
  paint.width = Math.round(width * ratio);
  paint.height = Math.round(height * ratio);
  const ctx = paint.getContext("2d")!;
  ctx.setTransform(paint.width / width, 0, 0, paint.height / height, 0, 0);
  ctx.translate(-box.left, -box.top);
  const clipTo = createClipper(ctx);
  for (const ink of inks) {
    const path = pathOf(ink);
    clipTo(ink.clip);
    ctx.save();
    if (ink.fill) {
      ctx.globalAlpha = ink.fillOpacity;
      ctx.fillStyle = ink.fill;
      ctx.fill(path, ink.rule);
    }
    if (ink.stroke) {
      ctx.globalAlpha = ink.strokeOpacity;
      if (ink.dash) ctx.setLineDash(ink.dash);
      strokeWith(ctx, path, ink.stroke, ink.width, ink.cap);
    }
    ctx.restore();
  }
  clipTo(undefined);
  const relief = { width: 1, height: 1, data: new Float32Array(4) };
  if (!castsShadow) return { box, paint, relief, soft: { width: 1, height: 1, data: new Uint8Array(1) } };
  const region = { left: 0, top: 0, width: width * FLAT_CELLS, height: height * FLAT_CELLS };
  const cover = readCover(region, box, FLAT_CELLS, pen => {
    for (const ink of inks) if (ink.fill && ink.fillOpacity > 0.6 && !ink.clip) drawShape(pen, ink);
  });
  const spread = blur(halve(cover), SOFTNESS);
  return { box, paint, relief, soft: { width: spread.width, height: spread.height, data: Uint8Array.from(spread.data, v => Math.round(Math.min(1, v) * 255)) } };
};
