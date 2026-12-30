import { isValidElement, type ReactNode } from "react";
import type { ISpring } from "@/features/pet/actor";
import type { IHome } from "@/features/pet/home";
import { boxOf, inkOfNode, type IInk } from "@/features/pet/ink";
import type { IRoom } from "@/features/pet/room/roomPlan";
import type { TSky } from "@/features/pet/stageRoom";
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
  mine: IHome;
  partner: IHome;
  ours: IRoom;
  sky: TSky | null | undefined;
}

export const SKIES = {
  day: ["#a9d6f5", "#eaf6fb"],
  cloudy: ["#c6d2dc", "#eef1f4"],
  night: ["#232a55", "#56598f"],
} as const;

/** 그림을 구워 두는 화소 배율의 상한. 넓은 방과 큰 나무를 기기 배율대로 구우면 메모리를 너무 쓴다 */
export const BAKE_RATIO = 2.6;

const INK_WIDTH = 3.4;
const SHADE = "rgba(48, 38, 82, 0.12)";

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
  isHidden?: boolean;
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
  for (const ink of inks) {
    const last = runs.at(-1);
    if (last && before === ink.part) last.inks.push(ink);
    else {
      const [part = "", at = ""] = ink.part.split("@");
      const [x = 0, y = 0] = at.split(",").map(Number);
      runs.push({ part, pivot: [x, y], inks: [ink] });
    }
    before = ink.part;
  }
  return { runs, inks };
};

export const pieceOf = (node: ReactNode, x: number, ground: number, { y = ground, shadow = 0, id, isFlat = false }: { y?: number; shadow?: number; id?: string; isFlat?: boolean } = {}): IPiece => {
  const { runs, inks } = runsOf(node);
  const box = boxOf(inks);
  return { id, x, y, ground, runs, left: x + box.left, right: x + box.right, shadow, isFlat };
};

export const stand = (node: ReactNode, x: number, ground: number, shadow = 0, id?: string) => pieceOf(node, x, ground, { shadow, id });
export const flat = (node: ReactNode, x: number, y: number, id?: string) => pieceOf(node, x, y, { id, isFlat: true });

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
  spray: (ctx, t) => stretch(ctx, -84, 1 + Math.sin(t * 7) * 0.05, 1 + Math.sin(t * 9.4) * 0.09),
  wag: (ctx, t) => turn(ctx, 16, -6, Math.sin(t * 2.6) * 0.22),
  frond: (ctx, t) => turn(ctx, 50, -262, Math.sin(t * 1.1) * 0.035),
  flame: (ctx, t) => stretch(ctx, -10, 1 + Math.sin(t * 13) * 0.08, 1 + Math.sin(t * 9) * 0.14),
  "flame-b": (ctx, t) => stretch(ctx, -12, 1 + Math.sin(t * 15 + 1) * 0.1, 1 + Math.sin(t * 11 + 2) * 0.18),
  flap: (ctx, t) => ctx.scale(0.25 + Math.abs(Math.sin(t * 13)) * 0.75, 1),
  legs: (ctx, t) => ctx.translate(Math.sin(t * 16) * 1.6, 0),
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

export const drawPiece = (ctx: CanvasRenderingContext2D, kiln: TStillKiln, piece: IPiece, time: number, hidden?: ReadonlySet<string>) => {
  if (piece.shadow > 0) {
    ctx.fillStyle = "rgba(48, 38, 60, 0.13)";
    ctx.beginPath();
    ctx.ellipse(piece.x, piece.ground + 1, piece.shadow, Math.max(4, piece.shadow * 0.17), 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.save();
  ctx.translate(piece.x, piece.y);
  if (piece.squash) ctx.scale(1 - piece.squash.p * 0.6, 1 + piece.squash.p);
  for (const run of piece.runs) {
    if (hidden?.has(run.part)) continue;
    const sway = SWAYS[run.part];
    if (!sway) {
      kiln.draw(ctx, run.inks, piece.isFlat ? undefined : SHADE);
      continue;
    }
    ctx.save();
    sway(ctx, time + piece.x * 0.013, run.pivot[0], run.pivot[1]);
    kiln.draw(ctx, run.inks);
    ctx.restore();
  }
  ctx.restore();
};

export const isSeen = (piece: IPiece, view: ISceneView) => !piece.isHidden && piece.right > view.left - 8 && piece.left < view.right + 8;

/** 같은 씨앗이면 늘 같은 자리에 흩뿌려서, 두 사람의 화면에 풀과 꽃이 같은 자리에 난다 */
export const seeded = (seed: number) => () => {
  seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
  return seed / 4294967296;
};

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
  r: number;
  tint: string;
  strength: number;
}

export const glow = (ctx: CanvasRenderingContext2D, x: number, y: number, r: number, tint: string, strength: number) => {
  const light = ctx.createRadialGradient(x, y, 0, x, y, r);
  light.addColorStop(0, `rgba(${tint}, ${strength})`);
  light.addColorStop(0.45, `rgba(${tint}, ${strength * 0.42})`);
  light.addColorStop(1, `rgba(${tint}, 0)`);
  ctx.fillStyle = light;
  ctx.fillRect(x - r, y - r, r * 2, r * 2);
};
