import type { IBoothSheet } from "@/features/booth/api";
import { CAPTION_PHRASES, CUSTOM_CAPTION_MAX, DEFAULT_CAPTION, type ICaption, type TCaptionKind } from "@/features/booth/caption";
import { FRAMES, LAYOUTS, type TLayoutId } from "@/features/booth/frames";
import { DEFAULT_FILTER, LOOKS, type IFilterChoice } from "@/features/booth/looks";
import { fromServerPhoto, type IBoothPhoto } from "@/features/booth/photos";
import { DEFAULT_PLACEMENT, type IPlacement } from "@/features/booth/placement";
import { fontChoiceOf } from "@/features/booth/typefaces";
import { koreanDayOf } from "@/shared/lib/dates";

/**
 * 다시 꾸미기에 쓰는 만든 방법. 서버는 cells의 photoId와 크기만 읽고 나머지는 그대로 돌려준다.
 * 기기에서 가져온 사진은 서버에 없어서 그런 사진이 든 네컷은 cells를 비우고 꾸민 값만 남긴다
 */
export interface IBoothRecipe {
  v: 1;
  layout: TLayoutId;
  cells: { photoId: string; w: number; h: number; place: IPlacement }[];
  filter: IFilterChoice;
  frameId: string;
  tone: number;
  caption: ICaption;
  /** 네컷에 적은 날(YYYY-MM-DD). 다시 꾸며도 이 날의 날짜와 함께한 날 수를 쓴다. 예전에 만든 네컷에는 없다 */
  day?: string;
}

/** 사진 없이 꾸민 값만 든 세팅. 저장해 두고 새 네컷에 다시 쓴다 */
export type IBoothStyle = Omit<IBoothRecipe, "cells" | "day">;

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
  /** 네컷에 적을 날. 다시 꾸미기만 주고, 없으면 오늘이다 */
  day?: string;
}

/** 기기에서 가져오거나 찍은 사진은 서버에 없어서, 그런 사진이 든 네컷은 다시 꾸밀 수 없다 */
export const isLocalPhoto = (photo: IBoothPhoto) => photo.key.startsWith("local:");

export const recipeOf = (sheet: Omit<IBoothRecipe, "v" | "cells"> & { cells: IBoothPhoto[]; places: IPlacement[] }): IBoothRecipe | undefined => {
  if (sheet.cells.length === 0) return undefined;
  const hasLocal = sheet.cells.some(isLocalPhoto);
  return {
    v: 1,
    layout: sheet.layout,
    cells: hasLocal ? [] : sheet.cells.map((photo, i) => ({ photoId: photo.key, w: photo.w, h: photo.h, place: sheet.places[i] ?? DEFAULT_PLACEMENT })),
    filter: sheet.filter,
    frameId: sheet.frameId,
    tone: sheet.tone,
    caption: sheet.caption,
    day: sheet.day,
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

export const placeOf = (raw: Partial<IPlacement> | undefined): IPlacement => ({
  zoom: finite(raw?.zoom, 1),
  x: finite(raw?.x, 0),
  y: finite(raw?.y, 0),
  flip: raw?.flip === true,
});

/** 저장한 뒤 앱이 바뀌어 없어진 배열과 프레임은 읽지 않고, 나머지는 기본값으로 돌린다 */
export const styleOf = (raw: unknown): IBoothStyle | undefined => {
  const style = (typeof raw === "object" && raw !== null ? raw : {}) as Partial<IBoothStyle>;
  if (typeof style.layout !== "string" || !(style.layout in LAYOUTS)) return undefined;
  return {
    v: 1,
    layout: style.layout,
    filter: filterOf(style.filter),
    frameId: FRAMES.some(frame => frame.id === style.frameId) ? style.frameId! : "solid",
    tone: Math.max(0, Math.round(finite(style.tone, 0))),
    caption: captionOf(style.caption),
  };
};

/** 칸마다 든 사진이 서버에 있어서 다시 꾸밀 수 있는 네컷인지 */
export const canEditAgain = (sheet: IBoothSheet) => (sheet.recipe?.cells.length ?? 0) > 0;

const DAY_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

/** 보관함의 네컷을 다시 꾸밀 때의 시작 상태. 만든 방법이 없거나 읽을 수 없으면 undefined다. 자리 맞추기부터 열고, 날을 적지 않은 예전 네컷은 넣은 날로 본다 */
export const editStartOf = (sheet: IBoothSheet): IBoothStart | undefined => {
  const recipe = sheet.recipe;
  const style = styleOf(recipe);
  if (!recipe || !style || !canEditAgain(sheet) || !sheet.recipePhotos || sheet.recipePhotos.length !== recipe.cells.length) return undefined;
  const photos = sheet.recipePhotos.map(fromServerPhoto);
  return {
    ...style,
    day: typeof recipe.day === "string" && DAY_PATTERN.test(recipe.day) ? recipe.day : koreanDayOf(sheet.createdAt),
    step: "place",
    picks: [...new Map(photos.map(photo => [photo.key, photo])).values()],
    cells: photos,
    places: recipe.cells.map(cell => placeOf(cell.place)),
  };
};

/** 저장한 세팅으로 새로 만들 때의 시작 상태. 사진 담기부터 열고 배열과 필터, 프레임, 멘트는 세팅을 따른다 */
export const presetStartOf = (raw: unknown): IBoothStart | undefined => {
  const style = styleOf(raw);
  return style && { ...style, step: "gather", picks: [], cells: [], places: [] };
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

/** 지워진 사진이 있어 칸이 비면 빈칸을 채울 수 있는 단계에서 연다. 뒤 단계는 칸이 다 찬 것으로 보고 그린다 */
export const reopenStepOf = (start: IBoothStart): IBoothStart["step"] => {
  if (start.picks.length === 0) return "gather";
  if (start.step === "gather" || start.step === "layout") return start.step;
  return start.cells.length > 0 && start.cells.every(Boolean) ? start.step : "place";
};

/** 헤더에 실으려고 JSON을 UTF-8 base64url로 싼다. 한글 멘트가 들어가서 btoa에 바로 넣지 못한다 */
export const encodeRecipe = (recipe: IBoothRecipe) => {
  let binary = "";
  new TextEncoder().encode(JSON.stringify(recipe)).forEach(byte => (binary += String.fromCharCode(byte)));
  return btoa(binary).replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/, "");
};
