import type { IPhoto } from "@/features/diary/api";
import { request } from "@/shared/api/client";

export type TPlayCategory = "movie" | "series" | "show" | "exhibition";

/** 놀도감에 남긴 영화, 시리즈, 공연, 전시회 하나. 두 사람이 같이 남기고 고친다 */
export interface IPlayItem {
  id: string;
  authorId: string;
  title: string;
  category: TPlayCategory;
  /** 안 적었으면 빈 문자열이다 */
  memo: string;
  /** 같이 본 날(YYYY-MM-DD). 아직 안 봤으면 null */
  seenOn: string | null;
  createdAt: string;
  /** 마지막으로 고친 때. 체크와 포스터도 올린다. 예전 서버는 보내지 않는다 */
  updatedAt?: string;
  poster: IPhoto | null;
}

export interface IPlayInput {
  title: string;
  category: TPlayCategory;
  memo: string;
  seenOn: string | null;
}

/** 남긴 순서대로 온다. 이 순서가 도감 번호다 */
export const listPlays = () => request<{ items: IPlayItem[] }>("/api/plays");

export const createPlay = (input: IPlayInput) => request<IPlayItem>("/api/plays", { method: "POST", body: JSON.stringify(input) });

/** baseUpdatedAt은 수정 창을 연 때의 updatedAt이다. 그사이 누가 고쳤으면 덮어쓰지 않고 409가 온다 */
export const updatePlay = (id: string, input: IPlayInput, baseUpdatedAt?: string) =>
  request<IPlayItem>(`/api/plays/${id}`, { method: "PUT", body: JSON.stringify({ ...input, baseUpdatedAt }) });

/**
 * 카드의 체크로 봤는지만 바꾼다. seenOn은 본 날이고 null이면 볼 것으로 바꾼다.
 * 체크를 풀 때는 shownOn에 화면에 보이던 본 날을 넘긴다. 그사이 상대가 다른 날로 고쳤으면 지우지 않고 409가 온다
 */
export const setPlaySeen = (id: string, seenOn: string | null, shownOn?: string) =>
  request<IPlayItem>(`/api/plays/${id}/seen`, { method: "PUT", body: JSON.stringify({ seen: seenOn !== null, seenOn: seenOn ?? shownOn }) });

export const deletePlay = (id: string) => request<void>(`/api/plays/${id}`, { method: "DELETE" });

/** 포스터는 한 장이라 이미 있으면 바뀐다. 원본을 그대로 보내면 서버가 줄여서 저장한다 */
export const uploadPlayPoster = (id: string, file: File) =>
  request<IPlayItem>(`/api/plays/${id}/poster`, {
    method: "POST",
    body: file,
    headers: { "Content-Type": file.type || "application/octet-stream" },
  });

export const deletePlayPoster = (id: string) => request<IPlayItem>(`/api/plays/${id}/poster`, { method: "DELETE" });

/** TMDB에서 찾은 영화나 시리즈. 슈퍼 프리미엄만 찾을 수 있다 */
export interface IMovie {
  id: number;
  title: string;
  originalTitle: string;
  /** YYYY-MM-DD. 시리즈는 첫 방영일이다. TMDB에 없으면 빈 문자열이다 */
  releaseDate: string;
  /** 포스터를 저장할 때 다시 보내는 TMDB 경로. 포스터가 없으면 posterUrl과 함께 null이다 */
  posterPath: string | null;
  /** 목록에 띄울 작은 포스터. TMDB 이미지 서버 주소다 */
  posterUrl: string | null;
}

/** TMDB에서 찾는 종류. 시리즈는 TMDB에서 tv다 */
export type TMovieKind = "movie" | "tv";

export const searchMovies = (q: string, kind: TMovieKind) => request<{ movies: IMovie[] }>(`/api/plays/movies?${new URLSearchParams({ q, kind })}`);

/** 서버가 TMDB에서 포스터를 받아 직접 올린 포스터처럼 저장한다 */
export const putPlayTMDBPoster = (id: string, posterPath: string) =>
  request<IPlayItem>(`/api/plays/${id}/poster/tmdb`, { method: "POST", body: JSON.stringify({ posterPath }) });
