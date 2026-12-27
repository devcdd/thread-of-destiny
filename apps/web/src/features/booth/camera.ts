import { drawFrame, FRAMES, type TLayoutId } from "@/features/booth/frames";
import { CUT_COUNTS } from "@/features/booth/layouts";

export const SHOT_TIMERS = [3, 5, 10] as const;
export type TShotTimer = (typeof SHOT_TIMERS)[number];

/** 이미 picked장을 담았을 때 연속 촬영에서 고를 장수. 찍고 나면 4컷, 6컷, 9컷 가운데 하나가 딱 차는 장수만 준다 */
export const shotChoicesOf = (picked: number) => CUT_COUNTS.map(count => count - picked).filter(count => count > 0);

const SOLID = FRAMES.find(frame => frame.id === "solid") ?? FRAMES[0]!;

/** 배열 첫 칸의 가로세로 비. 프레임마다 조금씩 달라서 단색 프레임으로 잰다 */
export const cellAspectOf = (layout: TLayoutId) => {
  const slot = drawFrame(SOLID, layout, { tone: 0, text: { a: "", b: "", date: "", line: "", sub: "" }, uid: "a" }).slots[0];
  return slot ? slot.w / slot.h : 3 / 4;
};
