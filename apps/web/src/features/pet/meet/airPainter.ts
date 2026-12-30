import { canvasOf } from "@/features/pet/gpu/lightOnce";
import { seeded } from "./random";
import type { ISceneView } from "./venuePieces";

/** 카메라와 캐릭터 사이의 공기. 떠다니는 빛 알갱이와 화면 가장자리의 그늘이다 */

type TPen = CanvasRenderingContext2D;

const SPRITE = 48;
const COUNT = 20;

const spriteOf = (tint: string) => {
  const canvas = canvasOf(SPRITE, SPRITE);
  const pen = canvas.getContext("2d")!;
  const light = pen.createRadialGradient(SPRITE / 2, SPRITE / 2, 0, SPRITE / 2, SPRITE / 2, SPRITE / 2);
  for (const [at, alpha] of [[0, 1], [0.2, 0.86], [0.5, 0.34], [1, 0]] as const) light.addColorStop(at, `rgba(${tint}, ${alpha})`);
  pen.fillStyle = light;
  pen.fillRect(0, 0, SPRITE, SPRITE);
  return canvas;
};

export const createMotes = (tint: string) => {
  const sprite = spriteOf(tint);
  const random = seeded(71);
  // 캐릭터가 서는 가운데 높이는 비운다. 얼굴에 앉으면 얼룩처럼 보인다.
  const heightOf = (roll: number) => (roll < 0.5 ? 0.1 + roll * 0.56 : 0.42 + roll * 0.52);
  const motes = Array.from({ length: COUNT }, () => ({ x: random(), y: heightOf(random()), near: random(), beat: random() * 6.3 }));
  return {
    draw(ctx: TPen, view: ISceneView, time: number) {
      const [width, height] = [view.right - view.left, view.bottom - view.top];
      ctx.save();
      for (const { x, y, near, beat } of motes) {
        const r = 3 + near * near * 8;
        const span = width + 60;
        // 가까운 알갱이일수록 걸을 때 빨리 지나간다.
        const drift = x * span + time * (7 + near * 12) - view.left * (1 + near * 0.6);
        const at = view.left - 30 + (((drift % span) + span) % span);
        const up = view.top + height * y + Math.sin(time * (0.5 + near * 0.3) + beat) * 16;
        ctx.globalAlpha = (0.78 - near * 0.4) * (0.55 + 0.45 * Math.sin(time * 0.9 + beat * 2));
        ctx.drawImage(sprite, at - r, up - r, r * 2, r * 2);
      }
      ctx.restore();
    },
  };
};

/** 화면 가장자리를 살짝 눌러 가운데의 캐릭터로 눈이 가게 한다 */
export const paintVignette = (ctx: TPen, view: ISceneView, tint: string, strength: number) => {
  const [x, y] = [(view.left + view.right) / 2, view.top + (view.bottom - view.top) * 0.52];
  const reach = Math.hypot(view.right - view.left, view.bottom - view.top) / 2;
  const shade = ctx.createRadialGradient(x, y, reach * 0.5, x, y, reach);
  shade.addColorStop(0, `rgba(${tint}, 0)`);
  shade.addColorStop(0.6, `rgba(${tint}, ${strength * 0.36})`);
  shade.addColorStop(1, `rgba(${tint}, ${strength})`);
  ctx.fillStyle = shade;
  ctx.fillRect(view.left, view.top, view.right - view.left, view.bottom - view.top);
};
