import { LAYOUTS, type TLayoutId } from "@/features/booth/frames";

export type TCutCount = 4 | 6 | 9;

export const CUT_COUNTS: TCutCount[] = [4, 6, 9];
export const MAX_PICKS = 9;

export interface ILayoutChoice {
  id: TLayoutId;
  count: TCutCount;
  name: string;
}

export const LAYOUT_CHOICES: ILayoutChoice[] = [
  { id: "s4", count: 4, name: "세로 한 줄" },
  { id: "q4", count: 4, name: "두 줄" },
  { id: "g6", count: 6, name: "두 줄" },
  { id: "g9", count: 9, name: "세 줄" },
];

export const countOf = (layout: TLayoutId): TCutCount => (LAYOUTS[layout].cols * LAYOUTS[layout].rows) as TCutCount;

export const firstLayoutOf = (count: TCutCount): TLayoutId => LAYOUT_CHOICES.find(choice => choice.count === count)!.id;

/** 담은 장수로 만들 수 있는 가장 큰 컷 수. 4장보다 적으면 0이다 */
export const reachOf = (picked: number): TCutCount | 0 => (picked >= 9 ? 9 : picked >= 6 ? 6 : picked >= 4 ? 4 : 0);

/** 몇 장을 채우면 다음 컷 수가 되는지. 9장이면 더 없다 */
export const nextStopOf = (picked: number): TCutCount | undefined => (picked < 4 ? 4 : picked < 6 ? 6 : picked < 9 ? 9 : undefined);

/** 컷 수를 고르는 칸 아래에 적는 말 */
export const countNoteOf = (count: TCutCount, picked: number) =>
  picked === count ? "딱 맞아요" : picked > count ? `${picked - count}장 남아요` : `${count - picked}장 더 필요해요`;

/** 같은 사진으로 하나 더 만들 수 있는 다른 배열. 담은 장수보다 칸이 많은 배열은 뺀다 */
export const otherLayoutsOf = (layout: TLayoutId, picked: number) => LAYOUT_CHOICES.filter(choice => choice.id !== layout && choice.count <= picked);

/** 담은 순서대로 칸을 채운다. 모자라면 빈칸(null)으로 둔다 */
export const fillCells = <T>(layout: TLayoutId, picks: T[]): (T | null)[] => Array.from({ length: countOf(layout) }, (_, i) => picks[i] ?? null);
