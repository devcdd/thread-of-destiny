import { createElement, type ReactNode } from "react";
import { inkOfNode, type IInk } from "@/features/pet/ink";

/**
 * 동물을 부위마다 따로 구워 두고 관절을 움직여 찍는 연장.
 * 그림은 저마다 편한 크기로 그리고 k를 곱해 장소의 크기로 줄인다. 선의 굵기는 줄인 뒤의 값으로 적어서(lineOf) 어느 동물이나 선이 같다
 */

/** 캐릭터의 선(draw.js의 PEN)과 같은 갈색이다. 배경의 검은 선과 달리 적은 굵기 그대로 나온다 */
export const PEN = "#5b4038";
/** 바깥선은 구울 때 굵기의 절반이 면에 덮인다 */
const OUTLINE = 0.82;
/** 면 없이 홀로 그은 선의 굵기. 그림을 k로 줄인 뒤에 바깥선과 같아진다 */
export const lineOf = (k: number) => 0.42 / k;
/** 손으로 그은 듯 흔드는 폭. 동물은 작아서 배경처럼 흔들면 눈이 짝짝이가 된다 */
const WOBBLE = 0.34;

export interface IPart {
  inks: IInk[];
  /** 도는 축 */
  at: readonly [x: number, y: number];
}

/** 관절 하나가 움직인 정도. 길이는 그림의 단위고 turn은 라디안이다 */
export interface IJoint {
  x?: number;
  y?: number;
  turn?: number;
  sx?: number;
  sy?: number;
}

/** 몸에서 먼 관절까지 차례로 이은 것. [도는 축, 움직인 정도]를 몸 쪽부터 적는다 */
export type TLimb = readonly (readonly [at: readonly [x: number, y: number], joint: IJoint])[];

/** 관절이 움직인 만큼 그림의 한 점이 옮겨 간 자리. 펜이 찍는 자리와 같다 */
export const carriedBy = (limb: TLimb, point: readonly [x: number, y: number]): [x: number, y: number] =>
  limb.reduceRight<[number, number]>(([px, py], [[x, y], { x: dx = 0, y: dy = 0, turn = 0, sx = 1, sy = 1 }]) => {
    const [ax, ay] = [(px - x) * sx, (py - y) * sy];
    return [x + dx + ax * Math.cos(turn) - ay * Math.sin(turn), y + dy + ax * Math.sin(turn) + ay * Math.cos(turn)];
  }, [...point]);

export type TPartNodes<K extends string> = Record<K, readonly [node: ReactNode, x?: number, y?: number]>;

const shrink = (k: number, key: string, node: ReactNode) => createElement("g", { key, transform: `scale(${k})`, stroke: PEN, strokeWidth: OUTLINE / k }, node);

/** 부위는 처음 그릴 때 한 번만 읽는다. node는 order의 부위를 겹쳐 그린 멈춘 모습이고, still은 그것을 읽은 것이다 */
export const partsOf = <K extends string>(k: number, nodes: () => TPartNodes<K>, order: readonly NoInfer<K>[] = []) => {
  let made: Record<K, IPart> | undefined;
  let whole: IInk[] | undefined;
  const parts = () => {
    if (made) return made;
    const read = Object.entries<TPartNodes<K>[K]>(nodes()).map(([name, [node, x = 0, y = 0]], index) => [name, { inks: inkOfNode(shrink(k, name, node), { wobble: WOBBLE, seed: 11 + index }), at: [x, y] }]);
    return (made = Object.fromEntries(read) as Record<K, IPart>);
  };
  const node = () => {
    const all = nodes();
    return order.map(name => shrink(k, name, all[name][0]));
  };
  return Object.assign(parts, { node, still: () => (whole ??= inkOfNode(createElement("g", {}, node()), { wobble: WOBBLE, seed: 11 })) });
};

/** 부위를 찍는 펜. stamp는 그림을 찍거나 그림자를 드리운다 */
export const createPen = (ctx: CanvasRenderingContext2D, k: number, stamp: (inks: IInk[]) => void) => {
  const move = ([x, y]: readonly [number, number], { x: dx = 0, y: dy = 0, turn = 0, sx = 1, sy = 1 }: IJoint) => {
    ctx.translate((x + dx) * k, (y + dy) * k);
    if (turn) ctx.rotate(turn);
    if (sx !== 1 || sy !== 1) ctx.scale(sx, sy);
    ctx.translate(-x * k, -y * k);
  };
  return {
    put(part: IPart, joint?: IJoint) {
      if (!joint) return stamp(part.inks);
      ctx.save();
      move(part.at, joint);
      stamp(part.inks);
      ctx.restore();
    },
    /** at을 축으로 움직인 자리에 여러 부위를 찍는다 */
    join(at: readonly [x: number, y: number], joint: IJoint, draw: () => void) {
      ctx.save();
      move(at, joint);
      draw();
      ctx.restore();
    },
  };
};
export type TPen = ReturnType<typeof createPen>;
