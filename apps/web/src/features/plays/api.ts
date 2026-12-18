import type { IPhoto } from "@/features/diary/api";
import { request } from "@/shared/api/client";

export type TPlayCategory = "movie" | "show" | "exhibition";

/** 놀도감에 남긴 영화, 공연, 전시회 하나. 두 사람이 같이 남기고 고친다 */
export interface IPlayItem {
  id: string;
  authorId: string;
  title: string;
  category: TPlayCategory;
  /** 안 적었으면 빈 문자열이다 */
  memo: string;
  /** 같이 본 날(YYYY-MM-DD) */
  seenOn: string;
  createdAt: string;
  poster: IPhoto | null;
}

export interface IPlayInput {
  title: string;
  category: TPlayCategory;
  memo: string;
  seenOn: string;
}

/** 남긴 순서대로 온다. 이 순서가 도감 번호다 */
export const listPlays = () => request<{ items: IPlayItem[] }>("/api/plays");

export const createPlay = (input: IPlayInput) => request<IPlayItem>("/api/plays", { method: "POST", body: JSON.stringify(input) });

export const updatePlay = (id: string, input: IPlayInput) => request<IPlayItem>(`/api/plays/${id}`, { method: "PUT", body: JSON.stringify(input) });

export const deletePlay = (id: string) => request<void>(`/api/plays/${id}`, { method: "DELETE" });

/** 포스터는 한 장이라 이미 있으면 바뀐다. 원본을 그대로 보내면 서버가 줄여서 저장한다 */
export const uploadPlayPoster = (id: string, file: File) =>
  request<IPlayItem>(`/api/plays/${id}/poster`, {
    method: "POST",
    body: file,
    headers: { "Content-Type": file.type || "application/octet-stream" },
  });

export const deletePlayPoster = (id: string) => request<IPlayItem>(`/api/plays/${id}/poster`, { method: "DELETE" });
