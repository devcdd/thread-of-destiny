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
}

export const listBoothSheets = () => request<IBoothSheet[]>("/api/booth/sheets");

/** replaces를 주면 내가 앞서 넣은 그 네컷을 새것으로 바꾼다 */
export const createBoothSheet = (file: Blob, replaces?: string) =>
  request<IBoothSheet>(`/api/booth/sheets${replaces ? `?replaces=${encodeURIComponent(replaces)}` : ""}`, {
    method: "POST",
    body: file,
    headers: { "Content-Type": file.type || "image/jpeg" },
  });

export const deleteBoothSheet = (id: string) => request<void>(`/api/booth/sheets/${id}`, { method: "DELETE" });
