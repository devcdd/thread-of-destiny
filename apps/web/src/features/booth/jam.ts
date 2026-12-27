import type { IBoothJam } from "@/features/booth/api";
import { DEFAULT_CAPTION } from "@/features/booth/caption";
import { DEFAULT_FILTER } from "@/features/booth/looks";
import { fromServerPhoto } from "@/features/booth/photos";
import { DEFAULT_PLACEMENT } from "@/features/booth/placement";
import type { IBoothStart } from "@/features/booth/recipe";

/** 같이 찍기에서 한 사람이 채운 칸 수와 채울 칸 수 */
export interface IJamShare {
  filled: number;
  total: number;
}

export const jamProgressOf = (jam: IBoothJam, userId: string) => {
  const share = (isMine: boolean): IJamShare => {
    const slots = jam.slots.filter(slot => (slot.ownerId === userId) === isMine);
    return { filled: slots.filter(slot => slot.photo).length, total: slots.length };
  };
  const mine = share(true);
  const partner = share(false);
  return {
    mine,
    partner,
    isFull: mine.filled === mine.total && partner.filled === partner.total,
    /** 아직 비어 있는 내 칸 번호. 앞 칸부터 채운다 */
    myEmptySlots: jam.slots.filter(slot => slot.ownerId === userId && !slot.photo).map(slot => slot.slot),
  };
};

/** 다 찬 같이 찍기를 꾸미기 시작할 상태. 칸 순서 그대로 넣고 자리 맞추기부터 연다. 빈칸이 있으면 undefined다 */
export const jamStartOf = (jam: IBoothJam): IBoothStart | undefined => {
  if (jam.slots.some(slot => !slot.photo)) return undefined;
  const cells = jam.slots.map(slot => fromServerPhoto(slot.photo!));
  return {
    step: "place",
    picks: cells,
    layout: jam.layout,
    cells,
    places: cells.map(() => DEFAULT_PLACEMENT),
    filter: DEFAULT_FILTER,
    frameId: "solid",
    tone: 0,
    caption: DEFAULT_CAPTION,
  };
};
