import type { IPhoto } from "@/features/diary/api";
import { encodeRecipe, type IBoothRecipe } from "@/features/booth/recipe";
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
  /** 다시 꾸미기에 쓰는 만든 방법. 기기에서 가져온 사진이 든 네컷은 없다 */
  recipe?: IBoothRecipe;
  /** recipe의 칸 순서대로 든 사진. 그사이 지운 사진도 들어 있다 */
  recipePhotos?: IPhoto[];
}

export const listBoothSheets = () => request<IBoothSheet[]>("/api/booth/sheets");

/** replaces를 주면 내가 앞서 넣은 그 네컷을 새것으로 바꾼다. 본문이 사진이라 만든 방법은 헤더로 보낸다 */
export const createBoothSheet = (file: Blob, replaces?: string, recipe?: IBoothRecipe) =>
  request<IBoothSheet>(`/api/booth/sheets${replaces ? `?replaces=${encodeURIComponent(replaces)}` : ""}`, {
    method: "POST",
    body: file,
    headers: { "Content-Type": file.type || "image/jpeg", ...(recipe ? { "X-Booth-Recipe": encodeRecipe(recipe) } : {}) },
  });

export const deleteBoothSheet = (id: string) => request<void>(`/api/booth/sheets/${id}`, { method: "DELETE" });
