import { canvasOf } from "@/features/pet/gpu/lightOnce";
import { seeded } from "./random";
import type { ISceneView } from "./venuePieces";

/** 카메라와 캐릭터 사이의 공기에 떠다니는 빛 알갱이 */

type TPen = CanvasRenderingContext2D;

const SPRITE = 48;
const COUNT = 20;

const spriteOf = (tint: string) => {
  const canvas = canvasOf(SPRITE, SPRITE);
  const pen = canvas.getContext("2d")!;
  for (const [reach, alpha] of [[0.5, 0.3], [0.26, 0.9]] as const) {
    pen.fillStyle = `rgba(${tint}, ${alpha})`;
    pen.beginPath();
    pen.arc(SPRITE / 2, SPRITE / 2, SPRITE * reach, 0, Math.PI * 2);
    pen.fill();
  }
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
        const r = 2 + near * near * 4;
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
