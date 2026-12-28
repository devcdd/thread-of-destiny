import type { IBoothJam } from "@/features/booth/api";
import { DEFAULT_CAPTION } from "@/features/booth/caption";
import { DEFAULT_FILTER } from "@/features/booth/looks";
import type { IBoothDraftState } from "@/features/booth/draft";
import { fromServerPhoto, type IBoothPhoto } from "@/features/booth/photos";
import { DEFAULT_PLACEMENT, type IPlacement } from "@/features/booth/placement";
import { placeOf, styleOf, type IBoothStart, type IBoothStyle } from "@/features/booth/recipe";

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

/** 서버에 임시 저장하는 꾸미던 상태. 서버는 photos만 읽고 나머지는 그대로 돌려준다 */
export interface IJamDraftState extends IBoothStyle {
  step: IBoothStart["step"];
  photos: { photoId: string; w: number; h: number }[];
  picks: string[];
  cells: (string | null)[];
  places: IPlacement[];
  /** 꾸미기 시작할 때 같이 찍기 칸에 들어 있던 사진. 그 뒤에 칸의 사진을 바꿨으면 이어 꾸밀 때 새 사진으로 갈아 끼운다 */
  slots: string[];
}

export const jamSlotIdsOf = (jam: IBoothJam) => jam.slots.map(slot => slot.photo?.id ?? "");

/** 담은 사진은 모두 서버에 올린 것이어야 한다 */
export const toJamDraft = (state: IBoothDraftState, slots: string[]): IJamDraftState => {
  const used = [...state.picks, ...state.cells].filter((photo): photo is IBoothPhoto => photo !== null);
  return {
    v: 1,
    step: state.step === "done" ? "frame" : state.step,
    layout: state.layout,
    filter: state.filter,
    frameId: state.frameId,
    tone: state.tone,
    caption: state.caption,
    photos: [...new Map(used.map(photo => [photo.key, { photoId: photo.key, w: photo.w, h: photo.h }])).values()],
    picks: state.picks.map(photo => photo.key),
    cells: state.cells.map(cell => cell?.key ?? null),
    places: state.places,
    slots,
  };
};

const STEPS: IBoothStart["step"][] = ["gather", "layout", "place", "filter", "frame"];

/** 임시 저장한 것을 이어 꾸밀 시작 상태. 저장한 것이 없거나 읽을 수 없으면 undefined다 */
export const jamDraftStartOf = (jam: IBoothJam): IBoothStart | undefined => {
  const style = styleOf(jam.draft?.state);
  if (!jam.draft || !style) return undefined;
  const raw = jam.draft.state as Partial<IJamDraftState>;
  if (!Array.isArray(raw.picks) || !Array.isArray(raw.cells)) return undefined;
  const photos = new Map(jam.draft.photos.map(photo => [photo.id, fromServerPhoto(photo)]));
  const swapped = new Set<string>();
  jam.slots.forEach((slot, i) => {
    const old = raw.slots?.[i];
    if (!old || !slot.photo || slot.photo.id === old) return;
    photos.set(old, fromServerPhoto(slot.photo));
    swapped.add(old);
  });
  const picks = raw.picks.flatMap(id => photos.get(id) ?? []);
  if (picks.length === 0) return undefined;
  return {
    ...style,
    step: raw.step && STEPS.includes(raw.step) ? raw.step : "place",
    picks,
    cells: raw.cells.map(id => (id && photos.get(id)) || null),
    // 새 사진은 구도가 달라서 옛 사진에 맞춘 자리를 쓰지 않는다.
    places: raw.cells.map((id, i) => (id && swapped.has(id) ? DEFAULT_PLACEMENT : placeOf(raw.places?.[i]))),
  };
};
