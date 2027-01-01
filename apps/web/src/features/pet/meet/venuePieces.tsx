import { isValidElement, type ReactNode } from "react";
import type { ISpring } from "@/features/pet/actor";
import { boxOf, inkOfNode, type IInk } from "@/features/pet/ink";
import type { IFurnishedHome } from "@/features/pet/room/homePlan";
import type { IRoom } from "@/features/pet/room/roomPlan";
import type { TSky } from "@/features/pet/stageRoom";
import { seeded } from "./random";
import type { TStillKiln } from "./stillKiln";

/**
 * 만나기 바깥 장소의 그림 조각을 읽고 그리는 연장. 장소 배치(venueLayouts)와 움직이는 것(venueProps), 장면(venueScene)이 같이 쓴다.
 * 조각마다 바닥에 닿는 가운데가 (0, 0)이고, 캐릭터와 앞뒤를 견줄 것은 깊이(ground)를 붙인다
 */

export interface ISceneView {
  left: number;
  right: number;
  top: number;
  bottom: number;
}

export interface IDrawable {
  ground: number;
  draw: (ctx: CanvasRenderingContext2D) => void;
}

export interface ILook {
  mine: IFurnishedHome;
  partner: IFurnishedHome;
  ours: IRoom;
  sky: TSky | null | undefined;
}

/** 그림을 구워 두는 화소 배율의 상한. 넓은 방과 큰 나무를 기기 배율대로 구우면 메모리를 너무 쓴다 */
export const BAKE_RATIO = 2.6;

const INK_WIDTH = 3.4;

export interface IRun {
  part: string;
  /** 따로 움직이는 부분이 도는 축. data-part를 "hang@-34,-106"처럼 적으면 @ 뒤가 축이다 */
  pivot: readonly [x: number, y: number];
  inks: IInk[];
}

export interface IPiece {
  id?: string;
  x: number;
  y: number;
  ground: number;
  runs: IRun[];
  left: number;
  right: number;
  /** 발밑 그림자의 반지름. 0이면 그리지 않는다 */
  shadow: number;
  isFlat: boolean;
  /** 눈이 오면 윗변에 쌓인다 */
  catchesSnow: boolean;
  /** 바람에 기우는 정도. 높이 1마다 옆으로 밀리는 거리다 */
  sway?: number;
  /** 밑동을 잡고 흔들어 기운 정도. 높이 1마다 오른쪽으로 밀리는 거리다 */
  lean?: number;
  isHidden?: boolean;
  /** 잠깐 그리지 않는 부분의 data-part. 딴 열매나 손에 든 낚싯대다 */
  taken?: string;
  /** 안무가 움직이는 부분의 data-part마다 축에서 돌린 각(rad)과 축에서 위로 늘인 배율 */
  moved?: Record<string, { turn?: number; grow?: number }>;
  squash?: ISpring;
}

interface IArt {
  runs: IRun[];
  inks: IInk[];
}

/** 같은 그림은 한 번만 읽는다. 나무 여러 그루가 선을 같이 써서 구운 그림도 하나로 끝난다 */
const arts = new WeakMap<object, Map<string, IArt>>();

export const runsOf = (node: ReactNode, seed = 7): IArt => {
  if (!isValidElement(node) || typeof node.type !== "function") return readArt(node, seed);
  let kinds = arts.get(node.type);
  if (!kinds) arts.set(node.type, (kinds = new Map()));
  const key = `${seed}:${JSON.stringify(node.props)}`;
  let art = kinds.get(key);
  if (!art) kinds.set(key, (art = readArt(node, seed)));
  return art;
};

const readArt = (node: ReactNode, seed: number): IArt => {
  const inks = inkOfNode(node, { width: INK_WIDTH, wobble: 1.2, seed });
  const runs: IRun[] = [];
  let before: string | undefined;
  /** 물과 길, 언덕은 다른 그림과 굽는 방법이 달라서 따로 묶는다 */
  const LAID = new Set(["water", "road", "hill"]);
  const kindOf = (ink: IInk) => `${ink.part} ${LAID.has(ink.material) ? ink.material : ""}`;
  for (const ink of inks) {
    const last = runs.at(-1);
    if (last && before === kindOf(ink)) last.inks.push(ink);
    else {
      const [part = "", at = ""] = ink.part.split("@");
      const [x = 0, y = 0] = at.split(",").map(Number);
      runs.push({ part, pivot: [x, y], inks: [ink] });
    }
    before = kindOf(ink);
  }
  return { runs, inks };
};

export const pieceOf = (node: ReactNode, x: number, ground: number, { y = ground, shadow = 0, id, isFlat = false, catchesSnow = !isFlat }: { y?: number; shadow?: number; id?: string; isFlat?: boolean; catchesSnow?: boolean } = {}): IPiece => {
  const { runs, inks } = runsOf(node);
  const box = boxOf(inks);
  return { id, x, y, ground, runs, left: x + box.left, right: x + box.right, shadow, isFlat, catchesSnow };
};

export const stand = (node: ReactNode, x: number, ground: number, shadow = 0, id?: string) => pieceOf(node, x, ground, { shadow, id });
/** 바람에 흔들리는 나무와 덤불 */
export const grow = (node: ReactNode, x: number, ground: number, shadow = 0, id?: string): IPiece => ({ ...stand(node, x, ground, shadow, id), sway: 0.011 });
export const flat = (node: ReactNode, x: number, y: number, id?: string) => pieceOf(node, x, y, { id, isFlat: true });
/** 바람에 흔들리는 풀과 꽃. 키가 작아서 나무보다 크게 기운다 */
export const sprout = (node: ReactNode, x: number, y: number): IPiece => ({ ...flat(node, x, y), sway: 0.075 });

/** 왼쪽에서 오른쪽으로 훑고 지나가는 바람. x가 가까운 것끼리 비슷하게 기운다 */
const windAt = (time: number, x: number) => {
  const t = time * 0.9 - x * 0.006;
  return Math.sin(t) * 0.65 + Math.sin(t * 2.3 + x * 0.05) * 0.35;
};

const turn = (ctx: CanvasRenderingContext2D, x: number, y: number, angle: number) => {
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.translate(-x, -y);
};

const stretch = (ctx: CanvasRenderingContext2D, y: number, sx: number, sy: number) => {
  ctx.translate(0, y);
  ctx.scale(sx, sy);
  ctx.translate(0, -y);
};

/** 따로 움직이는 부분을 그릴 때 좌표를 옮긴다. t는 조각마다 엇갈리게 한 시간이고 x, y는 그 부분에 적어 둔 축이다 */
const SWAYS: Record<string, (ctx: CanvasRenderingContext2D, t: number, x: number, y: number) => void> = {
  frond: (ctx, t) => turn(ctx, 50, -262, Math.sin(t * 1.1) * 0.035),
  flame: (ctx, t, _, y) => stretch(ctx, y, 1 + Math.sin(t * 13) * 0.08, 1 + Math.sin(t * 9) * 0.14),
  "flame-b": (ctx, t, _, y) => stretch(ctx, y, 1 + Math.sin(t * 15 + 1) * 0.1, 1 + Math.sin(t * 11 + 2) * 0.18),
  hang: (ctx, t, x, y) => turn(ctx, x, y, Math.sin(t * 1.5 + x * 0.05) * 0.09),
  nod: (ctx, t, x, y) => turn(ctx, x, y, Math.sin(t * 0.9 + x * 0.02) * 0.03),
  spin: (ctx, t, x, y) => turn(ctx, x, y, t * 0.5),
  bob: (ctx, t, x) => ctx.translate(0, Math.sin(t * 2.2 + x * 0.04) * 2.4),
  flutter: (ctx, t, x, y) => {
    ctx.translate(x, y);
    ctx.transform(1, Math.sin(t * 4 + x * 0.03) * 0.07, 0, 1, 0, 0);
    ctx.translate(-x, -y);
  },
};

/** 바닥에 닿은 자리에 지는 그늘. 가장자리가 또렷한 납작한 타원이다 */
export const contactShadow = (ctx: CanvasRenderingContext2D, x: number, y: number, rx: number, ry: number, strength: number) => {
  ctx.fillStyle = `rgba(66, 58, 84, ${strength * 0.62})`;
  ctx.beginPath();
  ctx.ellipse(x, y, rx * 0.82, ry * 0.74, 0, 0, Math.PI * 2);
  ctx.fill();
};

const CAST = { skew: 0.52, flat: 0.34, strength: 0.2 };

/** 바닥에 눕혀 드리우는 그림자. draw는 선 자리를 (0, 0)으로 보고 그림의 모양을 찍는다 */
export const castOn = (ctx: CanvasRenderingContext2D, x: number, y: number, draw: () => void) => {
  ctx.save();
  ctx.translate(x, y);
  ctx.transform(1, 0, CAST.skew, -CAST.flat, 0, 0);
  ctx.globalAlpha *= CAST.strength;
  draw();
  ctx.restore();
};

export const drawCast = (ctx: CanvasRenderingContext2D, kiln: TStillKiln, piece: IPiece) => {
  if (piece.shadow <= 0 || piece.isHidden) return;
  castOn(ctx, piece.x, piece.y, () => {
    for (const run of piece.runs) if (!SWAYS[run.part] && run.part !== piece.taken) kiln.drawShadow(ctx, run.inks);
  });
};

export const drawPiece = (ctx: CanvasRenderingContext2D, kiln: TStillKiln, piece: IPiece, time: number, hidden?: ReadonlySet<string>) => {
  if (piece.shadow > 0) contactShadow(ctx, piece.x, piece.ground + 1, piece.shadow * 1.12, Math.max(5, piece.shadow * 0.2), 0.34);
  ctx.save();
  ctx.translate(piece.x, piece.y);
  if (piece.sway || piece.lean) ctx.transform(1, 0, windAt(time, piece.x) * (piece.sway ?? 0) - (piece.lean ?? 0), 1, 0, 0);
  if (piece.squash) ctx.scale(1 - piece.squash.p * 0.6, 1 + piece.squash.p);
  for (const run of piece.runs) {
    if (hidden?.has(run.part) || (piece.taken !== undefined && run.part === piece.taken)) continue;
    const sway = SWAYS[run.part];
    const moved = piece.moved?.[run.part];
    if (moved) {
      ctx.save();
      turn(ctx, run.pivot[0], run.pivot[1], moved.turn ?? 0);
      if (moved.grow !== undefined) stretch(ctx, run.pivot[1], 0.5 + 0.5 * moved.grow, moved.grow);
      sway?.(ctx, time + piece.x * 0.013, run.pivot[0], run.pivot[1]);
      kiln.draw(ctx, run.inks);
      ctx.restore();
      continue;
    }
    if (!sway) {
      kiln.draw(ctx, run.inks, piece.isFlat, piece.catchesSnow);
      continue;
    }
    ctx.save();
    sway(ctx, time + piece.x * 0.013, run.pivot[0], run.pivot[1]);
    kiln.draw(ctx, run.inks);
    ctx.restore();
  }
  ctx.restore();
};

/** 카메라 앞에 놓인 것이 땅보다 빨리 지나가는 정도와 커 보이는 배율 */
const NEAR_DRAG = 0.4;
const NEAR_SCALE = 1.3;

/** 카메라 바로 앞의 풀숲과 바위. 걸으면 땅보다 빨리 지나가고 한 톤 어두워서 화면에 깊이가 생긴다 */
export const drawNear = (ctx: CanvasRenderingContext2D, kiln: TStillKiln, piece: IPiece, view: ISceneView, time: number, isHanging = false) => {
  const x = piece.x + (piece.x - (view.left + view.right) / 2) * NEAR_DRAG;
  if (x + (piece.right - piece.x) * NEAR_SCALE < view.left - 8 || x + (piece.left - piece.x) * NEAR_SCALE > view.right + 8) return;
  ctx.save();
  ctx.translate(x, isHanging ? view.top : piece.y);
  ctx.scale(NEAR_SCALE, NEAR_SCALE);
  if (piece.sway) ctx.transform(1, 0, windAt(time, piece.x) * piece.sway, 1, 0, 0);
  for (const run of piece.runs) kiln.drawDim(ctx, run.inks, piece.catchesSnow, isHanging ? 0 : 0.16);
  ctx.restore();
};

/** 가장 낮은 것과 가장 높은 것이 화면 아래에서 올라오는 높이를 화면 높이에 견준 값. 앞에 선 발(camera의 FEET.front)보다 낮아야 캐릭터를 가리지 않는다 */
const PEEK = [0.05, 0.105] as const;
/** 이만큼 크게 그린 것부터 가장 높이 올라온다 */
const PEEK_TALL = 170;

/** 화면 아래 끝에 윗부분만 걸치게 놓는다. 바닥의 한 자리에 두면 화면마다 보이는 아래 끝이 달라서, 뒤에 서면 사라지고 앞에 서면 다리를 가린다 */
export const peekIn = (piece: IPiece, tall: number, view: ISceneView): IPiece => {
  const near = tall * NEAR_SCALE;
  const rise = (view.bottom - view.top) * (PEEK[0] + (PEEK[1] - PEEK[0]) * Math.min(1, near / PEEK_TALL));
  return { ...piece, y: view.bottom + near - Math.min(rise, near * 0.85) };
};

export const isSeen = (piece: IPiece, view: ISceneView) => !piece.isHidden && piece.right > view.left - 8 && piece.left < view.right + 8;

export const scatter = (count: number, seed: number, area: ISceneView, isFree: (x: number, y: number) => boolean = () => true) => {
  const random = seeded(seed);
  const found: { x: number; y: number; roll: number }[] = [];
  for (let tries = 0; found.length < count && tries < count * 8; tries++) {
    const x = area.left + random() * (area.right - area.left);
    const y = area.top + random() * (area.bottom - area.top);
    const roll = random();
    if (isFree(x, y)) found.push({ x: Math.round(x), y: Math.round(y), roll });
  }
  return found;
};

/** 번지는 불빛 하나. tint는 "r, g, b"다 */
export interface IGlow {
  x: number;
  y: number;
  /** 등이 선 자리의 깊이. GPU로 비출 때 등 앞에 선 것과 뒤에 선 것이 받는 빛을 가른다 */
  ground?: number;
  r: number;
  /** 등 둘레에 얹는 원의 크기. 비우면 r과 같다 */
  halo?: number;
  tint: string;
  strength: number;
}

/** 등과 창문 둘레에 얹는 빛. 층이 둘인 평평한 원이다 */
export const glow = (ctx: CanvasRenderingContext2D, x: number, y: number, r: number, tint: string, strength: number) => {
  for (const [reach, share] of [[0.5, 0.14], [0.24, 0.3]] as const) {
    ctx.fillStyle = `rgba(${tint}, ${strength * share})`;
    ctx.beginPath();
    ctx.arc(x, y, r * reach, 0, Math.PI * 2);
    ctx.fill();
  }
};
