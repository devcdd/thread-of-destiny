import type { IBoothSheet } from "@/features/booth/api";
import { CAPTION_PHRASES, CUSTOM_CAPTION_MAX, DEFAULT_CAPTION, type ICaption, type TCaptionKind } from "@/features/booth/caption";
import { FRAMES, LAYOUTS, type TLayoutId } from "@/features/booth/frames";
import { DEFAULT_FILTER, LOOKS, type IFilterChoice } from "@/features/booth/looks";
import { fromServerPhoto, type IBoothPhoto } from "@/features/booth/photos";
import { DEFAULT_PLACEMENT, type IPlacement } from "@/features/booth/placement";
import { fontChoiceOf } from "@/features/booth/typefaces";

/** 다시 꾸미기에 쓰는 만든 방법. 서버는 cells의 photoId와 크기만 읽고 나머지는 그대로 돌려준다 */
export interface IBoothRecipe {
  v: 1;
  layout: TLayoutId;
  cells: { photoId: string; w: number; h: number; place: IPlacement }[];
  filter: IFilterChoice;
  frameId: string;
  tone: number;
  caption: ICaption;
}

export type TBoothStep = "gather" | "layout" | "place" | "filter" | "frame" | "done";

/** 네컷 만들기를 어디서부터 시작할지. 다시 꾸미기와 이어 만들기가 준다 */
export interface IBoothStart {
  step: Exclude<TBoothStep, "done">;
  picks: IBoothPhoto[];
  /** 기기에서 가져오거나 찍어 둔 사진. 이어 만들 때만 있다 */
  localPhotos?: IBoothPhoto[];
  layout: TLayoutId;
  cells: (IBoothPhoto | null)[];
  places: IPlacement[];
  filter: IFilterChoice;
  frameId: string;
  tone: number;
  caption: ICaption;
}

/** 기기에서 가져오거나 찍은 사진은 서버에 없어서, 그런 사진이 든 네컷은 만든 방법을 남기지 않는다 */
export const isLocalPhoto = (photo: IBoothPhoto) => photo.key.startsWith("local:");

export const recipeOf = (sheet: Omit<IBoothRecipe, "v" | "cells"> & { cells: IBoothPhoto[]; places: IPlacement[] }): IBoothRecipe | undefined => {
  if (sheet.cells.length === 0 || sheet.cells.some(isLocalPhoto)) return undefined;
  return {
    v: 1,
    layout: sheet.layout,
    cells: sheet.cells.map((photo, i) => ({ photoId: photo.key, w: photo.w, h: photo.h, place: sheet.places[i] ?? DEFAULT_PLACEMENT })),
    filter: sheet.filter,
    frameId: sheet.frameId,
    tone: sheet.tone,
    caption: sheet.caption,
  };
};

const finite = (value: unknown, fallback: number) => (typeof value === "number" && Number.isFinite(value) ? value : fallback);

const CAPTION_KINDS: TCaptionKind[] = ["frame", "days", "phrase", "custom", "none"];

// 저장한 뒤 앱이 바뀌어 없어진 값은 기본값으로 돌린다.
const captionOf = (raw: Partial<ICaption> | undefined): ICaption => ({
  kind: CAPTION_KINDS.includes(raw?.kind as TCaptionKind) ? (raw!.kind as TCaptionKind) : DEFAULT_CAPTION.kind,
  phrase: CAPTION_PHRASES.includes(raw?.phrase ?? "") ? raw!.phrase! : DEFAULT_CAPTION.phrase,
  custom: typeof raw?.custom === "string" ? raw.custom.slice(0, CUSTOM_CAPTION_MAX) : "",
  date: typeof raw?.date === "boolean" ? raw.date : DEFAULT_CAPTION.date,
  font: fontChoiceOf(raw?.font),
});

const filterOf = (raw: Partial<IFilterChoice> | undefined): IFilterChoice =>
  LOOKS.some(look => look.id === raw?.look) ? { look: raw!.look!, strength: finite(raw?.strength, DEFAULT_FILTER.strength), smooth: finite(raw?.smooth, 0) } : DEFAULT_FILTER;

const placeOf = (raw: Partial<IPlacement> | undefined): IPlacement => ({
  zoom: finite(raw?.zoom, 1),
  x: finite(raw?.x, 0),
  y: finite(raw?.y, 0),
  flip: raw?.flip === true,
});

/** 보관함의 네컷을 다시 꾸밀 때의 시작 상태. 만든 방법이 없거나 읽을 수 없으면 undefined다. 자리 맞추기부터 연다 */
export const editStartOf = (sheet: IBoothSheet): IBoothStart | undefined => {
  const recipe = sheet.recipe;
  if (!recipe || !(recipe.layout in LAYOUTS) || !sheet.recipePhotos || sheet.recipePhotos.length !== recipe.cells.length) return undefined;
  const photos = sheet.recipePhotos.map(fromServerPhoto);
  return {
    step: "place",
    picks: [...new Map(photos.map(photo => [photo.key, photo])).values()],
    layout: recipe.layout,
    cells: photos,
    places: recipe.cells.map(cell => placeOf(cell.place)),
    filter: filterOf(recipe.filter),
    frameId: FRAMES.some(frame => frame.id === recipe.frameId) ? recipe.frameId : "solid",
    tone: Math.max(0, Math.round(finite(recipe.tone, 0))),
    caption: captionOf(recipe.caption),
  };
};

/** 그사이 지운 사진은 칸을 비우고 담은 사진에서도 뺀다. exists는 사진을 읽어 보고 있는지 알려 준다 */
export const withoutMissing = async (start: IBoothStart, exists: (photo: IBoothPhoto) => Promise<boolean>) => {
  const found = new Map(await Promise.all(start.picks.map(async photo => [photo.key, await exists(photo)] as const)));
  const missing = start.picks.filter(photo => !found.get(photo.key)).length;
  return {
    missing,
    start: { ...start, picks: start.picks.filter(photo => found.get(photo.key)), cells: start.cells.map(cell => (cell && found.get(cell.key) ? cell : null)) },
  };
};

/** 헤더에 실으려고 JSON을 UTF-8 base64url로 싼다. 한글 멘트가 들어가서 btoa에 바로 넣지 못한다 */
export const encodeRecipe = (recipe: IBoothRecipe) => {
  let binary = "";
  new TextEncoder().encode(JSON.stringify(recipe)).forEach(byte => (binary += String.fromCharCode(byte)));
  return btoa(binary).replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/, "");
};
