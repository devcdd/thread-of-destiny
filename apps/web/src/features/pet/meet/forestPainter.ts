import { shiftOf } from "@/features/pet/gpu/tint";
import { boxOf, type IInk } from "@/features/pet/ink";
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
  const [deep, base, tip] = [shiftOf(fill, -0.17, 1.3, 14), shiftOf(fill, -0.05, 1.15, 6), shiftOf(fill, 0.05, 1.15, -8)];
  const side = ctx.createLinearGradient(x - half, 0, x + half, 0);
  side.addColorStop(0, "rgba(34, 74, 104, 0.34)");
  side.addColorStop(0.5, "rgba(34, 74, 104, 0.04)");
  side.addColorStop(0.62, "rgba(255, 250, 190, 0.06)");
  side.addColorStop(1, "rgba(255, 250, 190, 0.42)");
  for (let tier = tiers - 1; tier >= 0; tier--) {
    const from = top + (height * tier) / tiers - (tier ? 5 : 0);
    const to = top + (height * (tier + 1.3)) / tiers;
    const reach = half * ((tier + 1) / tiers) ** 0.82 * (0.9 + random() * 0.2);
    const path = tierOf(x, from, to, reach, 4 + Math.round(reach / 9), random);
    const shade = ctx.createLinearGradient(0, from, 0, to);
    shade.addColorStop(0.1, deep);
    shade.addColorStop(0.62, base);
    shade.addColorStop(1, tip);
    ctx.fillStyle = shade;
    ctx.fill(path);
    ctx.fillStyle = side;
    ctx.fill(path);
    if (!isSnowy) continue;
    const cap = ctx.createLinearGradient(x - reach, 0, x + reach, 0);
    cap.addColorStop(0, "#b9cdec");
    cap.addColorStop(0.55, "#eef4ff");
    cap.addColorStop(1, "#ffffff");
    ctx.fillStyle = cap;
    ctx.fill(tierOf(x, from, from + (to - from) * 0.74, reach * 0.74, 3 + Math.round(reach / 12), random));
  }
};

export const paintForest = (ctx: TPen, inks: IInk[]) => {
  const random = seeded(inks.length * 7 + 5);
  const isSnowy = inks[0]?.material === "snowpines";
  for (const ink of inks) if (ink.fill) paintPine(ctx, ink, isSnowy, random);
  // 밑동은 숲에 고인 안개에 잠긴다.
  const { top, bottom, left, right } = boxOf(inks);
  const haze = ctx.createLinearGradient(0, top + (bottom - top) * 0.45, 0, bottom);
  const color = isSnowy ? "236, 244, 255" : "214, 240, 210";
  haze.addColorStop(0, `rgba(${color}, 0)`);
  haze.addColorStop(1, `rgba(${color}, 0.72)`);
  ctx.save();
  ctx.globalCompositeOperation = "source-atop";
  ctx.fillStyle = haze;
  ctx.fillRect(left - 20, top, right - left + 40, bottom - top + 20);
  ctx.restore();
};
