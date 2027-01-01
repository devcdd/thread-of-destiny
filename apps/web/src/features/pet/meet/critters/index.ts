import { boxOf, type IInk } from "@/features/pet/ink";
import { finish, sculptSlowly } from "@/features/pet/meet/sculpt";
import type { ISheet } from "@/features/pet/meet/landPainter";
import { CAPYBARA } from "./capybara";
import { CAT } from "./cat";
import { CHICK } from "./chick";
import { CRAB } from "./crab";
import { duckOf } from "./duck";
import { FROG } from "./frog";
import { GULL } from "./gull";
import type { IMood } from "./mind";
import { PENGUIN } from "./penguin";
import { createPen } from "./puppet";
import { RABBIT } from "./rabbit";
import { SHEEP } from "./sheep";
import type { ICritter, IGait } from "./types";

export { drawBird, drawButterfly, drawFish } from "./flyers";
export { duckOf } from "./duck";
export { createMind, PET_SECONDS, type IMood, type TMind } from "./mind";
export type { ICritter } from "./types";

export const CRITTERS = { cat: CAT, sheep: SHEEP, rabbit: RABBIT, penguin: PENGUIN, capybara: CAPYBARA, gull: GULL, frog: FROG, chick: CHICK, crab: CRAB, duck: duckOf("#ffffff") } as const satisfies Record<string, ICritter>;
export type TCritterId = keyof typeof CRITTERS;

/** 장면의 kiln 없이 부위를 ratio로 구워 찍는 것. 갤러리에서 한 마리만 그릴 때 쓴다 */
export const createStamp = (ratio: number) => {
  const sheets = new Map<IInk[], ISheet>();
  return (ctx: CanvasRenderingContext2D) => (inks: IInk[]) => {
    if (!Number.isFinite(boxOf(inks).left)) return;
    let sheet = sheets.get(inks);
    if (!sheet) sheets.set(inks, (sheet = finish(sculptSlowly(inks, ratio))));
    const { box, image } = sheet;
    ctx.drawImage(image, box.left, box.top, box.right - box.left, box.bottom - box.top);
  };
};

export const createCritterPose = ({ k, draw }: ICritter, ratio: number) => {
  const stamp = createStamp(ratio);
  return (ctx: CanvasRenderingContext2D, mood: IMood, gait?: IGait) => draw(createPen(ctx, k, stamp(ctx)), mood, gait);
};
