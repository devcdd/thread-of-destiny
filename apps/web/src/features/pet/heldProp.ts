import type { ReactNode } from "react";
import { M } from "./body.js";
import { fade, FINE, LINE, PEN } from "./draw.js";
import { fadeInks } from "./gpu/propLook";
import { inkOfNode, inkOfSvg, type IInk } from "./ink";

/**
 * 안무(routine.ts)가 손에 쥐여 주는 물건의 그림. 좌표는 캐릭터 그림판과 같은 크기고 손가락이 닿는 자리가 (0, 0)이다.
 * 손이 내려져 있을 때의 모습으로 그리면 손을 따라 돈다. 던지면 같은 그림이 장소의 바닥으로 날아간다(meet/flights.ts)
 */

export interface IHeldArt {
  /** 구운 그림의 이름. 그림마다 다르게 짓는다 */
  name: string;
  readonly inks: IInk[];
}

/** 물건을 덮는 손가락. pinch는 엄지로 집은 것, wrap은 손가락으로 감싸 쥔 것, cover는 손등이 다 가리는 것, rest는 손 위에 얹거나 앞에 댄 것이다 */
export type TGrip = "pinch" | "wrap" | "cover" | "rest";

const readInks = (svg: string) => inkOfSvg(fade(`<g stroke="${PEN}" stroke-width="${LINE * 1.1}" stroke-linecap="round" stroke-linejoin="round">${svg}</g>`), { wobble: 0 });

/** 장소에 놓인 것과 같은 그림을 손에 쥐여 준다. 좌표와 크기는 장소의 것 그대로라서, carry의 scale에 1 / m.scale을 주면 놓여 있던 크기로 보인다 */
export const heldNode = (name: string, node: ReactNode): IHeldArt => {
  let inks: IInk[] | undefined;
  return {
    name: `prop-${name}`,
    get inks() {
      return (inks ??= fadeInks(inkOfNode(node, { width: 3.4, wobble: 1.2, seed: 7 })).map(ink => (ink.line ? { ...ink, stroke: ink.line.color, width: ink.line.width } : ink)));
    },
  };
};

/** svg에는 선 색을 적지 않아도 갈색 잉크 선이 둘리고, 색은 옷과 살처럼 바랜다. 쓸 때 처음 읽는다 */
export const heldArt = (name: string, svg: string): IHeldArt => {
  let inks: IInk[] | undefined;
  return {
    name: `prop-${name}`,
    get inks() {
      return (inks ??= readInks(svg));
    },
  };
};

const [w, l] = [M.hd * 0.5, M.hl * 0.5];
const n = (v: number) => Math.round(v * 100) / 100;
const at = (x: number, y: number) => `${n(x * w)} ${n(y * l)}`;
const shape = (d: string, skin: string) => `<path d="${d}" fill="${skin}"/>`;
const crease = (d: string) => `<path d="${d}" fill="none" stroke-width="${FINE}" opacity="0.7"/>`;

// 좌표는 손바닥 가운데에서 재고, x는 손 너비의 반, y는 손 길이의 반을 1로 본다. 엄지는 몸 쪽(x가 양수)에 있다.
const THUMB = (skin: string) => shape(`M${at(0.95, -0.5)} C${at(1.15, 0)} ${at(0.95, 0.5)} ${at(0.3, 0.86)} C${at(-0.05, 1)} ${at(-0.3, 0.72)} ${at(-0.02, 0.52)} C${at(0.25, 0.3)} ${at(0.3, 0)} ${at(0.35, -0.4)}`, skin);
const FINGERS = (skin: string) =>
  shape(`M${at(-1, 0.05)} C${at(-1.15, 0.5)} ${at(-1, 0.98)} ${at(-0.5, 0.98)} L${at(0.55, 0.98)} C${at(1.02, 0.98)} ${at(1.1, 0.5)} ${at(0.95, 0.05)} C${at(0.5, -0.12)} ${at(-0.5, -0.12)} ${at(-1, 0.05)} Z`, skin) +
  crease(`M${at(-0.48, 0.3)} L${at(-0.48, 0.9)} M${at(0.04, 0.3)} L${at(0.04, 0.92)} M${at(0.54, 0.3)} L${at(0.54, 0.9)}`);
const CURLS: Partial<Record<TGrip, (skin: string) => string>> = { pinch: THUMB, wrap: skin => FINGERS(skin) + THUMB(skin) };

const curled = new Map<string, IInk[]>();
/** 물건 위를 덮는 손가락의 선. 손이 내려져 있을 때의 왼손이고 손바닥 가운데가 (0, 0)이다 */
export const curledInks = (grip: TGrip, skin: string) => {
  const draw = CURLS[grip];
  if (!draw) return undefined;
  const key = grip + skin;
  const inks = curled.get(key) ?? readInks(draw(skin));
  curled.set(key, inks);
  return inks;
};
