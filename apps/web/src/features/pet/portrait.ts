import { createPartsOf, ON_FACE, type IPart } from "./gpu/figureParts";
import type { IBox } from "./ink";
import type { ICharacterSpec } from "./parts.js";
import { drawFigure, figureOf, restPose, type IPlace } from "./rig";

/**
 * 쉬는 자세로 선 캐릭터 한 장. 상점과 꾸미기의 썸네일, 기분 고르기처럼 움직이지 않는 자리에 쓴다.
 * GPU로 그리는 캐릭터와 같은 조각을 구워 같은 부위 그늘을 얹는다
 */

const HOME: IPlace = { anchorX: 0, anchorY: 0, x: 0, y: 0, angle: 0, scale: 1, stretchX: 1, stretchY: 1 };
/** 구워 둔 조각의 상한. 상점 목록은 옷 하나만 다른 캐릭터가 이어져서 머리와 얼굴을 다시 쓴다 */
const PIECE_LIMIT = 120;

interface IPiece {
  box: IBox;
  image: HTMLCanvasElement;
}

/** 부위가 아래 부위에 드리우는 그늘. 그림 좌표로 재고 GPU의 부위 그늘(gpu/figure.ts의 CASTS)과 맞춘다 */
const CASTS: Record<string, { dy: number; color: string }> = {
  head: { dy: 2.2, color: "rgba(70, 40, 84, 0.26)" },
  "hair-front": { dy: 1.8, color: "rgba(140, 58, 52, 0.22)" },
  "hood-front": { dy: 1.8, color: "rgba(140, 58, 52, 0.22)" },
  hat: { dy: 1.6, color: "rgba(120, 52, 56, 0.2)" },
  torso: { dy: 1.4, color: "rgba(70, 40, 84, 0.18)" },
  bottom: { dy: 1.4, color: "rgba(110, 56, 60, 0.2)" },
  glasses: { dy: 0.8, color: "rgba(120, 52, 56, 0.16)" },
};
const PROP_CAST = { dy: 0.9, color: "rgba(70, 40, 84, 0.16)" };
/** 그늘의 가장자리가 풀리는 폭 */
const CAST_BLUR = 0.4;
/** 그늘을 드리우지 않는 부위. 빛이거나, 앞머리 위로 비치는 눈썹이거나, 다른 부위와 한 면으로 이어져야 하는 목과 귀와 뒷머리다 */
const FLAT = new Set(["effect", "back-effect", "brow", "neck", "ear", "hair-back", "hood-back", "hair-tie", "leg-l", "leg-r"]);

const isOnFace = ({ part }: IPart) => part === "lids" || ON_FACE.has(part);

const pieces = new Map<string, IPiece>();
const splitters = new Map<number, ReturnType<typeof createPartsOf>>();

/** 자세에 따라 다른 조각 대신 그리는 조각. 감은 눈(lids)과 높이 든 팔(lift)이라 쉬는 자세에는 그리지 않는다 */
const isSwapped = ({ part }: IPart) => part === "lids" || part.startsWith("lift");

/** 쉬는 자세로 그릴 조각만 순서대로 고른다. 눈을 감은 그림은 눈동자만 감은 눈 선으로 바꾼다 */
export const restPartsOf = (all: IPart[], isShut: boolean) => {
  const lids = isShut ? all.find(({ part }) => part === "lids") : undefined;
  return all.flatMap(each => (isSwapped(each) ? [] : each.part === "eye" && lids ? [lids] : [each]));
};

const partsAt = (spec: ICharacterSpec, ratio: number, isShut: boolean) => {
  let split = splitters.get(ratio);
  if (!split) splitters.set(ratio, (split = createPartsOf(ratio)));
  return restPartsOf(split(figureOf(spec, 0)), isShut);
};

const keyAt = ({ key }: IPart, ratio: number) => `${ratio} ${key}`;

const pieceOf = (part: IPart): IPiece => {
  const { box, paint } = part.bake();
  return { box, image: paint };
};

/** 화소 배율은 조금만 달라도 따로 구워야 해서 몇 단계로만 나눈다 */
const stepOf = (ratio: number) => [0.6, 0.9, 1.3, 1.8, 2.6, 3.6, 5.2].find(step => step >= ratio * 0.94) ?? 7.5;

const toView = (canvas: HTMLCanvasElement, [left, top, width]: readonly number[]) => {
  const ctx = canvas.getContext("2d")!;
  const scale = canvas.width / width!;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.setTransform(scale, 0, 0, scale, -left! * scale, -top! * scale);
  return { ctx, scale };
};

/** 다 굽기 전에 보일 그림. 선으로 그려서 바로 나온다 */
export const sketchPortrait = (canvas: HTMLCanvasElement, spec: ICharacterSpec, view: readonly number[]) => {
  const { ctx } = toView(canvas, view);
  drawFigure(ctx, figureOf(spec, 0), restPose(), HOME);
};

const compose = (canvas: HTMLCanvasElement, parts: IPart[], ratio: number, view: readonly number[]) => {
  const { ctx, scale } = toView(canvas, view);
  ctx.imageSmoothingQuality = "high";
  for (const part of parts) {
    const { box, image } = pieces.get(keyAt(part, ratio))!;
    const place = [box.left, box.top, box.right - box.left, box.bottom - box.top] as const;
    if (!isOnFace(part) && !FLAT.has(part.part)) {
      const cast = CASTS[part.part] ?? PROP_CAST;
      ctx.save();
      ctx.globalCompositeOperation = "source-atop";
      ctx.shadowColor = cast.color;
      ctx.shadowBlur = CAST_BLUR * scale;
      ctx.shadowOffsetY = cast.dy * scale;
      ctx.drawImage(image, ...place);
      ctx.restore();
    }
    ctx.drawImage(image, ...place);
  }
};

/** 목 아래 부위. 머리만 그릴 때 뺀다 */
const BODY = /^(neck|torso|bottom|arm|leg|held|front$|food)/;

/** 캐릭터를 조각마다 나눠 굽는다. step을 부를 때마다 한 조각을 굽고, 다 구우면 canvas에 그리고 false를 준다. view는 잘라 보일 자리(left, top, width, height)다 */
export const portraitJob = (canvas: HTMLCanvasElement, spec: ICharacterSpec, view: readonly number[], { isShut = false, isHead = false } = {}) => {
  const ratio = stepOf(canvas.width / view[2]!);
  const all = partsAt(spec, ratio, isShut);
  const parts = isHead ? all.filter(({ part }) => !BODY.test(part)) : all;
  const next = () => parts.find(part => !pieces.has(keyAt(part, ratio)));
  return {
    isReady: () => !next(),
    step: () => {
      const part = next();
      if (part) {
        pieces.set(keyAt(part, ratio), pieceOf(part));
        return true;
      }
      // 쓴 순서대로 다시 넣어서 오래 안 쓴 것부터 버린다.
      for (const each of parts) {
        const key = keyAt(each, ratio);
        const piece = pieces.get(key)!;
        pieces.delete(key);
        pieces.set(key, piece);
      }
      compose(canvas, parts, ratio, view);
      for (const [key, { image }] of pieces) {
        if (pieces.size <= PIECE_LIMIT) break;
        image.width = image.height = 0;
        pieces.delete(key);
      }
      return false;
    },
  };
};
