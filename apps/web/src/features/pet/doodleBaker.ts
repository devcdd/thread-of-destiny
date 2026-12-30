import type { ReactNode } from "react";
import { bakeLater } from "./bakeQueue";
import { keyOf } from "./gpu/figureParts";
import type { TSunFrom } from "./gpu/lightOnce";
import { inkOfNode, type IInk } from "./ink";
import { sculpt } from "./meet/sculpt";

/** 손그림 아이콘을 방의 가구처럼 볼록하게 굽는다. 같은 그림과 크기는 한 번만 굽는다 */

const VIEW = 48;
const SUN: TSunFrom = [-0.46, -0.62, 0.635];
const icons = new Map<string, HTMLCanvasElement>();

const isHex = (color: string | undefined) => color === undefined || /^#[0-9a-f]{6}$/i.test(color);
/** 글자색을 따라가는 선처럼 색을 미리 알 수 없는 그림은 굽지 않는다 */
const canBake = (inks: IInk[]) => inks.length > 0 && inks.every(({ fill, stroke }) => isHex(fill) && isHex(stroke));

const bake = (inks: IInk[], pixels: number) => {
  const { box, image } = sculpt(inks, pixels / VIEW, { sunFrom: SUN, roundness: 8, isPlain: true });
  const icon = document.createElement("canvas");
  icon.width = icon.height = pixels;
  const ctx = icon.getContext("2d")!;
  ctx.imageSmoothingQuality = "high";
  ctx.scale(pixels / VIEW, pixels / VIEW);
  ctx.drawImage(image, box.left, box.top, box.right - box.left, box.bottom - box.top);
  image.width = image.height = 0;
  return icon;
};

/** 구울 수 없는 그림이면 onReady에 undefined를 넘긴다 */
export const bakeDoodle = (node: ReactNode, width: number, onReady: (icon: HTMLCanvasElement | undefined) => void) => {
  const inks = inkOfNode(node, { width: 2.6, wobble: 0.7, seed: 4 });
  if (!canBake(inks)) return onReady(undefined);
  const pixels = Math.round((width || 32) * Math.min(3, window.devicePixelRatio || 1));
  const key = keyOf(String(pixels), inks);
  const done = icons.get(key);
  if (done) return onReady(done);
  return bakeLater(() => {
    const icon = icons.get(key) ?? bake(inks, pixels);
    icons.set(key, icon);
    onReady(icon);
    return false;
  });
};
