import { PROP_INK, PROP_LINE } from "@/features/pet/gpu/propLook";
import { shiftOf } from "@/features/pet/gpu/tint";
import { boxOf, type IInk } from "@/features/pet/ink";
import { FAR_LINE } from "./farPainter";
import { seeded } from "./random";

/** 멀리 줄지어 선 침엽수를 칠한다. 그림에는 나무마다 삼각형 하나만 있고, 가지와 눈은 여기서 층층이 그린다 */

type TPen = CanvasRenderingContext2D;

/** 가지 한 층의 모양. 윗동은 좁고 아랫단은 잎끝이 들쭉날쭉하다 */
const tierOf = (x: number, top: number, foot: number, half: number, teeth: number, random: () => number) => {
  const path = new Path2D();
  const drop = foot - top;
  path.moveTo(x, top);
  path.quadraticCurveTo(x + half * 0.34, top + drop * 0.62, x + half, foot - drop * 0.08);
  for (let i = 0; i < teeth; i++) {
    const from = x + half - ((i + 0.5) / teeth) * half * 2;
    const to = x + half - ((i + 1) / teeth) * half * 2;
    // 가운데 잎이 아래로 더 처진다.
    const sag = Math.cos(((to - x) / half) * 1.4) * drop * 0.16;
    path.quadraticCurveTo(from + half * 0.1, foot + sag + drop * (0.08 + random() * 0.12), from, foot + sag - drop * 0.1);
    path.lineTo(to, i === teeth - 1 ? foot - drop * 0.08 : foot + sag);
  }
  path.quadraticCurveTo(x - half * 0.34, top + drop * 0.62, x, top);
  return path;
};

const paintPine = (ctx: TPen, ink: IInk, isSnowy: boolean, random: () => number) => {
  const { left, right, top, bottom } = boxOf([ink]);
  const fill = ink.fill!;
  const height = bottom - top;
  const x = (left + right) / 2 + (random() - 0.5) * 8;
  const half = ((right - left) / 2) * (0.62 + random() * 0.14);
  const tiers = Math.max(5, Math.round(height / 21));
  const shade = shiftOf(fill, -0.06, 1.05, 6);
  for (let tier = tiers - 1; tier >= 0; tier--) {
    const from = top + (height * tier) / tiers - (tier ? 5 : 0);
    const to = top + (height * (tier + 1.3)) / tiers;
    const reach = half * ((tier + 1) / tiers) ** 0.82 * (0.9 + random() * 0.2);
    const path = tierOf(x, from, to, reach, 4 + Math.round(reach / 9), random);
    ctx.strokeStyle = PROP_INK;
    ctx.globalAlpha = FAR_LINE;
    ctx.lineWidth = PROP_LINE * 1.6;
    ctx.stroke(path);
    ctx.globalAlpha = 1;
    ctx.fillStyle = isSnowy ? "#f4f4f6" : fill;
    ctx.fill(path);
    ctx.save();
    ctx.clip(path);
    ctx.fillStyle = isSnowy ? fill : shade;
    // 눈이 덮인 나무는 가지 끝만, 아니면 해를 등진 왼쪽 면이 어둡다.
    if (isSnowy) ctx.fillRect(x - reach, from + (to - from) * 0.72, reach * 2, to - from);
    else {
      ctx.beginPath();
      ctx.moveTo(x - reach * 0.1, from);
      ctx.lineTo(x - reach * 0.34, to + 8);
      ctx.lineTo(x - reach * 1.4, to + 8);
      ctx.lineTo(x - reach * 1.4, from);
      ctx.fill();
    }
    ctx.restore();
  }
};

export const paintForest = (ctx: TPen, inks: IInk[]) => {
  const random = seeded(inks.length * 7 + 5);
  const isSnowy = inks[0]?.material === "snowpines";
  for (const ink of inks) if (ink.fill) paintPine(ctx, ink, isSnowy, random);
};
