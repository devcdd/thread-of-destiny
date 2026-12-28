import type { TLayoutId } from "@/features/booth/frames";
import type { IJamDraftState } from "@/features/booth/jam";
import { encodeRecipe, type IBoothRecipe, type IBoothStyle } from "@/features/booth/recipe";
import type { IPhoto } from "@/features/diary/api";
import { request } from "@/shared/api/client";

/** 보관함에 넣은 네컷 한 장. 두 사람이 같이 본다 */
export interface IBoothSheet {
  id: string;
  authorId: string;
  url: string;
  thumbUrl: string;
  width: number;
  height: number;
  createdAt: string;
  /** 다시 꾸미기에 쓰는 만든 방법. 기기에서 가져온 사진이 든 네컷은 칸이 비어 있고, 예전에 그렇게 만든 네컷은 아예 없다 */
  recipe?: IBoothRecipe;
  /** recipe의 칸 순서대로 든 사진. 그사이 지운 사진도 들어 있다 */
  recipePhotos?: IPhoto[];
}

/** 네컷 한 장을 보관함에 새로 넣는 값(실타래). 서버의 booth.SheetPrice와 맞춘다. 앞서 넣은 내 네컷을 고쳐 바꾸는 것은 들지 않는다 */
export const BOOTH_SHEET_PRICE = 1000;

export const listBoothSheets = () => request<IBoothSheet[]>("/api/booth/sheets");

/**
 * replaces를 주면 내가 앞서 넣은 그 네컷을 새것으로 바꾼다. jam을 주면 그 같이 찍기를 닫는다. 새로 넣으면 실타래를 BOOTH_SHEET_PRICE만큼 쓰고, 모자라면 409다.
 * 본문이 사진이라 만든 방법과 같이 찍기는 헤더로 보낸다
 */
export const createBoothSheet = (file: Blob, { replaces, recipe, jam }: { replaces?: string; recipe?: IBoothRecipe; jam?: string } = {}) =>
  request<IBoothSheet>(`/api/booth/sheets${replaces ? `?replaces=${encodeURIComponent(replaces)}` : ""}`, {
    method: "POST",
    body: file,
    headers: { "Content-Type": file.type || "image/jpeg", ...(recipe ? { "X-Booth-Recipe": encodeRecipe(recipe) } : {}), ...(jam ? { "X-Booth-Jam": jam } : {}) },
  });

export const deleteBoothSheet = (id: string) => request<void>(`/api/booth/sheets/${id}`, { method: "DELETE" });

/** 저장해 둔 네컷 세팅. 두 사람이 같이 쓴다. style은 저장한 앱이 정한 모양이라 읽을 때 recipe의 styleStartOf로 거른다 */
export interface IBoothPreset {
  id: string;
  authorId: string;
  style: unknown;
  createdAt: string;
}

export const listBoothPresets = () => request<IBoothPreset[]>("/api/booth/presets");

/** 같은 세팅이 이미 있으면 서버가 새로 넣지 않고 있던 것을 준다 */
export const createBoothPreset = (style: IBoothStyle) => request<IBoothPreset>("/api/booth/presets", { method: "POST", body: JSON.stringify(style) });

export const deleteBoothPreset = (id: string) => request<void>(`/api/booth/presets/${id}`, { method: "DELETE" });

/** 같이 찍기의 칸 하나. 짝수 번째 칸은 청한 사람이, 홀수 번째 칸은 상대가 채운다 */
export interface IBoothJamSlot {
  slot: number;
  ownerId: string;
  photo: IPhoto | null;
}

/** 두 사람이 칸을 나눠 채우는 네컷 한 장 */
export interface IBoothJam {
  id: string;
  authorId: string;
  layout: TLayoutId;
  slots: IBoothJamSlot[];
  createdAt: string;
  /** 꾸미다가 임시 저장한 것. 누구든 이어서 꾸민다 */
  draft?: IBoothJamDraft;
}

/** state는 저장한 앱이 정한 모양이라 읽을 때 jam의 jamDraftStartOf로 거른다. photos는 state에 든 사진이고 그사이 지운 것도 들어 있다 */
export interface IBoothJamDraft {
  state: unknown;
  photos: IPhoto[];
  /** 저장한 사람이 탈퇴했으면 빈 문자열이다 */
  savedBy: string;
  savedAt: string;
}

export const listBoothJams = () => request<IBoothJam[]>("/api/booth/jams");

export const createBoothJam = (layout: TLayoutId) => request<IBoothJam>("/api/booth/jams", { method: "POST", body: JSON.stringify({ layout }) });

export const deleteBoothJam = (id: string) => request<void>(`/api/booth/jams/${id}`, { method: "DELETE" });

/** 내 칸에 사진을 넣는다. 있던 사진은 바꾼다 */
export const putBoothJamSlot = (id: string, slot: number, file: Blob) =>
  request<IBoothJam>(`/api/booth/jams/${id}/slots/${slot}`, { method: "PUT", body: file, headers: { "Content-Type": file.type || "image/jpeg" } });

export const deleteBoothJamSlot = (id: string, slot: number) => request<IBoothJam>(`/api/booth/jams/${id}/slots/${slot}`, { method: "DELETE" });

/** 꾸미면서 기기에서 더 담은 사진을 상대도 볼 수 있게 올린다 */
export const addBoothJamPhoto = (id: string, file: Blob) =>
  request<IPhoto>(`/api/booth/jams/${id}/photos`, { method: "POST", body: file, headers: { "Content-Type": file.type || "image/jpeg" } });

/** base는 꾸미기 시작할 때 본 임시 저장의 savedAt이다. 그사이 다른 저장이 생겼으면 409고, force면 그래도 바꾼다 */
export const putBoothJamDraft = (id: string, body: { state: IJamDraftState; base?: string; force: boolean }) =>
  request<IBoothJam>(`/api/booth/jams/${id}/draft`, { method: "PUT", body: JSON.stringify(body) });
