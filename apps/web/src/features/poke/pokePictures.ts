import { createElement, type ReactNode } from "react";
import { bakeLater } from "@/features/pet/bakeQueue";
import type { TSunFrom } from "@/features/pet/gpu/lightOnce";
import { inkOfNode } from "@/features/pet/ink";
import { sculpt } from "@/features/pet/meet/sculpt";
import type { ICharacterSpec } from "@/features/pet/parts.js";
import { bakePortrait } from "@/features/pet/portraitMount";
import type { TPokeStyle } from "@/shared/lib/settings";
import { HandShape, PokedShape } from "./components/PokeShapes";

/** 콕 찌르기 그림을 캐릭터와 같은 빛으로 굽는다. 찔리는 쪽은 누르기 전과 누른 뒤 두 장이고 손은 한 장이다 */

const SUN: TSunFrom = [-0.46, -0.62, 0.635];
/** 그림판(0 0 200 200)에서 찔리는 쪽을 구워 두는 자리. 묶은 머리가 옆으로 나가서 조금 넓다 */
export const POKED_VIEW = [-24, -4, 232, 196] as const;
/** 손끝이 (0, 0)인 손 그림의 자리 */
export const HAND_VIEW = [-182, -46, 188, 108] as const;
/** 캐릭터 머리는 그림판의 (100, 84)를 (84, 122)에 두고 0.93배로 그린다 */
const HEAD = { x: 100, y: 84, toX: 84, toY: 122, scale: 0.93 };

export interface IPokePictures {
  hand: HTMLCanvasElement;
  idle: HTMLCanvasElement;
  pressed: HTMLCanvasElement;
}

const bakeShape = (node: ReactNode, [left, top, width, height]: readonly [number, number, number, number], ratio: number, roundness: number) =>
  new Promise<HTMLCanvasElement>(resolve => {
    bakeLater(() => {
      const { box, image } = sculpt(inkOfNode(node, { width: 2.6 }), ratio, { sunFrom: SUN, roundness, isPlain: true });
      const canvas = document.createElement("canvas");
      canvas.width = Math.round(width * ratio);
      canvas.height = Math.round(height * ratio);
      const ctx = canvas.getContext("2d")!;
      ctx.scale(ratio, ratio);
      ctx.drawImage(image, box.left - left, box.top - top, box.right - box.left, box.bottom - box.top);
      image.width = image.height = 0;
      resolve(canvas);
      return false;
    });
  });

const bakeHead = (face: ICharacterSpec, isPressed: boolean, ratio: number) => {
  const [left, top, width, height] = POKED_VIEW;
  const view = [(left - HEAD.toX) / HEAD.scale + HEAD.x, (top - HEAD.toY) / HEAD.scale + HEAD.y, width / HEAD.scale, height / HEAD.scale];
  return bakePortrait({ ...face, name: "", left: undefined, right: undefined, both: undefined, ...(isPressed ? { eyes: "squeeze", mouth: "open" } : {}) }, view, Math.round(width * ratio), true);
};

/** ratio는 그림판 한 칸을 구울 화소 수고, color는 하트에 칠할 실 색이다 */
export const bakePoke = async ({ style, face, color, ratio }: { style: TPokeStyle; face?: ICharacterSpec; color: string; ratio: number }): Promise<IPokePictures> => {
  const poked = (isPressed: boolean) =>
    style === "cheek" && face ? bakeHead(face, isPressed, ratio) : bakeShape(createElement(PokedShape, { style, isPressed, color }), POKED_VIEW, ratio, 40);
  const [idle, pressed, hand] = await Promise.all([poked(false), poked(true), bakeShape(createElement(HandShape), HAND_VIEW, ratio * 0.5, 14)]);
  return { idle, pressed, hand };
};
