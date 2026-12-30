import { memo, useLayoutEffect, useRef } from "react";
import { bakeLater } from "@/features/pet/bakeQueue";
import type { IBox } from "@/features/pet/ink";
import { artOf, bakeArt, linesOf, sculptArt } from "@/features/pet/room/roomArt";
import { drawItem } from "@/features/pet/stageRoom";

/** 매단 것은 줄이 길어서 다 담으면 정작 볼 것이 작아진다. 아래쪽 가운데만 담는다 */
const closeUpOf = ({ left, right, top, bottom }: IBox): IBox => {
  const middle = (left + right) / 2;
  const half = Math.min((right - left) / 2, (bottom - top) * 1.1);
  return { left: middle - half, right: middle + half, top: Math.max(top, bottom - half * 2.6), bottom };
};

/** 가구 하나만 그린 그림. 우리 방에 놓이는 것과 같은 그림이라 칸에서 꺼내 놓아도 모습이 달라지지 않는다. size px 네모에 맞춘다 */
export const FurnitureThumb = memo(({ name, size }: { name: string; size: number }) => {
  const ref = useRef<HTMLCanvasElement>(null);
  useLayoutEffect(() => {
    const canvas = ref.current;
    const art = artOf(name);
    if (!canvas || !art) return;
    const { left, right, top, bottom } = art.isHung ? closeUpOf(art.box) : art.box;
    const pad = 3;
    const k = Math.min((size - pad * 2) / (right - left), (size - pad * 2) / (bottom - top), 1.5);
    const ratio = Math.min(window.devicePixelRatio || 1, 3);
    canvas.width = canvas.height = Math.round(size * ratio);
    const ctx = canvas.getContext("2d")!;
    ctx.scale(ratio, ratio);
    ctx.translate(size / 2, size / 2);
    ctx.scale(k, k);
    ctx.translate(-(left + right) / 2, -(top + bottom) / 2);
    const draw = (sprite: typeof art.sprite) => {
      ctx.clearRect(left - size, top - size, right - left + size * 2, bottom - top + size * 2);
      drawItem(ctx, { ...art, sprite }, { time: 0, isNight: false, lines: linesOf(k) });
    };
    draw(bakeArt(art, ratio, k));
    return bakeLater(() => (draw(sculptArt(art, ratio * k)), false));
  }, [name, size]);
  return <canvas ref={ref} aria-hidden className="pointer-events-none" style={{ width: size, height: size }} />;
});
