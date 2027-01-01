import { createElement, type ReactNode } from "react";
import { bakeLater } from "@/features/pet/bakeQueue";
import { HEAD_CENTER } from "@/features/pet/body.js";
import type { TSunFrom } from "@/features/pet/gpu/lightOnce";
import { inkOfNode } from "@/features/pet/ink";
import { sculpt } from "@/features/pet/meet/sculpt";
import type { ICharacterSpec } from "@/features/pet/parts.js";
import { bakePortrait } from "@/features/pet/portraitMount";
import type { TPokeStyle } from "@/shared/lib/settings";
import { HandShape, HEAD_CLIP, HEAD_PLACE, PokedShape } from "./components/PokeShapes";

/** 콕 찌르기 그림을 캐릭터와 같은 빛으로 굽는다. 찔리는 쪽은 누르기 전과 누른 뒤 두 장이고 손은 한 장이다 */

const SUN: TSunFrom = [-0.46, -0.62, 0.635];
/** 그림판(0 0 200 200)에서 찔리는 쪽을 구워 두는 자리. 묶은 머리가 옆으로 나가서 조금 넓다 */
export const POKED_VIEW = [-24, -4, 232, 196] as const;
/** 손끝이 (0, 0)인 손 그림의 자리 */
export const HAND_VIEW = [-182, -46, 188, 108] as const;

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

const bakeHead = async (face: ICharacterSpec, isPressed: boolean, ratio: number) => {
  const [left, top, width, height] = POKED_VIEW;
  const { x, y, scale } = HEAD_PLACE;
  const view = [(left - x) / scale + HEAD_CENTER[0], (top - y) / scale + HEAD_CENTER[1], width / scale, height / scale] as const;
  const canvas = await bakePortrait({ ...face, name: "", left: undefined, right: undefined, both: undefined, ...(isPressed ? { eyes: "squeeze", mouth: "open" } : {}) }, view, Math.round(width * ratio), true);
  const ctx = canvas.getContext("2d")!;
  ctx.setTransform(ratio * scale, 0, 0, ratio * scale, -view[0] * ratio * scale, -view[1] * ratio * scale);
  ctx.globalCompositeOperation = "destination-in";
  ctx.fill(new Path2D(HEAD_CLIP));
  return canvas;
};

/** ratio는 그림판 한 칸을 구울 화소 수고, color는 하트에 칠할 실 색이다 */
export const bakePoke = async ({ style, face, color, ratio }: { style: TPokeStyle; face?: ICharacterSpec; color: string; ratio: number }): Promise<IPokePictures> => {
  const poked = (isPressed: boolean) =>
    style === "cheek" && face ? bakeHead(face, isPressed, ratio) : bakeShape(createElement(PokedShape, { style, isPressed, color }), POKED_VIEW, ratio, 40);
  const [idle, pressed, hand] = await Promise.all([poked(false), poked(true), bakeShape(createElement(HandShape), HAND_VIEW, ratio * 0.5, 14)]);
  return { idle, pressed, hand };
};
