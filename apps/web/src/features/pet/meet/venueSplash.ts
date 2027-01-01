import { heldArt } from "@/features/pet/heldProp";
import { clamp, easeOut, track } from "@/features/pet/timing";
import type { TStillKiln } from "./stillKiln";
import type { IDrawable } from "./venuePieces";

/** 물에 무엇이 떨어졌을 때 솟는 물기둥과 물방울. 연못, 호수, 바다처럼 물이 있는 장소가 같이 쓴다 */

const WATER = "#bfe9f4";
const FOAM = "#f2fdff";
// 물이 닿는 가운데 바닥이 (0, 0)이다.
const CROWN = heldArt(
  "splash",
  `<path d="M-20 0 C-21 -9 -25 -16 -30 -20 C-22 -20 -16 -15 -13 -9 C-13 -19 -14 -29 -19 -37 C-9 -33 -5 -23 -4 -13 C-3 -24 -2 -35 2 -46 C7 -35 7 -23 6 -13 C8 -22 13 -30 21 -34 C17 -26 15 -17 15 -9 C18 -14 24 -18 31 -18 C25 -13 22 -7 21 0 C14 5 -14 5 -20 0 Z" fill="${WATER}"/>
   <path d="M-15 0 C-12 -7 -10 -12 -10 -18 C-7 -12 -6 -6 -5 -2 C-2 -10 0 -18 2 -28 C4 -18 4 -9 5 -2 C8 -8 11 -14 14 -18 C12 -11 13 -5 15 0 C9 3 -10 3 -15 0 Z" fill="${FOAM}" stroke="none"/>`,
);
const DROP = heldArt("splash-drop", `<path d="M0 -5.4 C2.4 -2 3.6 0 3.6 1.8 C3.6 4 2 5.2 0 5.2 C-2 5.2 -3.6 4 -3.6 1.8 C-3.6 0 -2.4 -2 0 -5.4 Z" fill="${WATER}"/>`);

const SECONDS = 0.95;
const GRAVITY = 620;
/** 물방울마다 옆으로 가는 빠르기, 솟는 빠르기, 크기. 두 화면에서 같은 모습이 나오게 난수를 쓰지 않는다 */
const DROPS = [
  [-78, 190, 0.9],
  [-44, 250, 0.7],
  [-16, 292, 1],
  [22, 262, 0.75],
  [52, 232, 1],
  [88, 176, 0.7],
] as const;

export const createSplashes = () => {
  let splashes: { x: number; ground: number; size: number; t: number }[] = [];
  return {
    add: (x: number, ground: number, size = 1) => void splashes.push({ x, ground, size, t: 0 }),
    update(dt: number) {
      for (const splash of splashes) splash.t += dt;
      if (splashes.some(({ t }) => t > SECONDS)) splashes = splashes.filter(({ t }) => t <= SECONDS);
    },
    drawables: (kiln: TStillKiln): IDrawable[] =>
      splashes.map(({ x, ground, size, t }) => ({
        ground: ground + 0.3,
        draw(ctx: CanvasRenderingContext2D) {
          const rise = track(t, [[0, 0.15], [0.13, 1, easeOut], [0.2, 1], [0.44, 0]]);
          const put = (dx: number, dy: number, angle: number, wide: number, tall: number, inks: typeof CROWN.inks) => {
            ctx.save();
            ctx.translate(x + dx * size, ground + dy * size);
            ctx.rotate(angle);
            ctx.scale(wide * size, tall * size);
            kiln.draw(ctx, inks);
            ctx.restore();
          };
          if (rise > 0.04) put(0, 0, 0, 0.72 + 0.4 * clamp(t / 0.4, 0, 1), rise, CROWN.inks);
          for (const [vx, vy, scale] of DROPS) {
            const age = t - 0.05;
            const up = vy * age - (GRAVITY * age * age) / 2;
            if (age <= 0 || up < 0) continue;
            put(vx * age, -up, Math.atan2(vx, vy - GRAVITY * age) * 0.9, scale, scale, DROP.inks);
          }
        },
      })),
  };
};
