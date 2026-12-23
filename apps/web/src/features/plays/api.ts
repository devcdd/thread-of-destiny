import type { IPhoto } from "@/features/diary/api";
import { request } from "@/shared/api/client";
import type { IPlace } from "@/shared/api/types";

export type TPlayCategory = "movie" | "series" | "show" | "exhibition";

/** 놀도감 작품을 보러 가려고 이은 일정 */
export interface IPlaySchedule {
  id: string;
  title: string;
  /** 반복하는 일정이면 첫 회차의 날짜다 */
  startsOn: string;
  /** 반복하는 일정이면 반복이 끝나는 날이고, 끝없이 반복하면 null이다 */
  endsOn: string | null;
  startTime: string | null;
  repeats: boolean;
  /** 본 날을 적어서 저절로 생긴 일정이면 true. 체크를 풀거나 작품을 지우면 같이 지워진다. 예전 서버는 보내지 않는다 */
  fromSeen?: boolean;
}

/** 놀도감에 남긴 영화, 시리즈, 공연, 전시회 하나. 두 사람이 같이 남기고 고친다 */
export interface IPlayItem {
  id: string;
  authorId: string;
  /** 도감 번호. 추가할 때 정해지고, 앞의 것을 지워도 바뀌지 않는다. 예전 서버는 보내지 않는다 */
  no?: number;
  title: string;
  category: TPlayCategory;
  /** 안 적었으면 빈 문자열이다 */
  memo: string;
  /** 같이 본 날(YYYY-MM-DD). 아직 안 봤으면 null */
  seenOn: string | null;
  /** 같이 본 시각(HH:MM). 안 적었으면 null이고, 예전 서버는 보내지 않는다 */
  seenTime?: string | null;
  /** 본 날을 적은 사람과 때. 누가 적었는지 남기기 전의 날이나 아직 안 본 것은 null이다. 예전 서버는 보내지 않는다 */
  seenBy?: string | null;
  seenAt?: string | null;
  createdAt: string;
  /** 마지막으로 고친 때. 체크와 포스터도 올린다. 예전 서버는 보내지 않는다 */
  updatedAt?: string;
  poster: IPhoto | null;
  /** 봤거나 보러 갈 곳. 예전 서버는 보내지 않는다 */
  place?: IPlace | null;
  /** 지도에서 뽑은 작품. 장소는 남아 있고 지도에만 안 보인다 */
  mapHidden?: boolean;
  /** 시작하는 날이 이른 것부터 온다. 예전 서버는 보내지 않는다 */
  schedules?: IPlaySchedule[];
}

export interface IPlayInput {
  title: string;
  category: TPlayCategory;
  memo: string;
  seenOn: string | null;
  /** HH:MM. 비어 있으면 시각 없이 저장한다 */
  seenTime: string;
  place: IPlace | null;
}

/** 추가한 순서대로 온다 */
export const listPlays = () => request<{ items: IPlayItem[] }>("/api/plays");

export const createPlay = (input: IPlayInput) => request<IPlayItem>("/api/plays", { method: "POST", body: JSON.stringify(input) });

/** baseUpdatedAt은 수정 창을 연 때의 updatedAt이다. 그사이 누가 고쳤으면 덮어쓰지 않고 409가 온다 */
export const updatePlay = (id: string, input: IPlayInput, baseUpdatedAt?: string) =>
  request<IPlayItem>(`/api/plays/${id}`, { method: "PUT", body: JSON.stringify({ ...input, baseUpdatedAt }) });

/**
 * 카드의 체크로 봤는지만 바꾼다. seenOn은 본 날이고 null이면 볼 것으로 바꾼다. 볼 것을 봤다고 바꾸면 서버가 상대에게 알린다.
 * seenTime은 본 시각이고, 빈 문자열이면 시각을 뺀다.
 * 체크를 풀 때는 shownOn에 화면에 보이던 본 날을 넘긴다. 그사이 상대가 다른 날로 고쳤으면 지우지 않고 409가 온다.
 * 체크를 푼 것을 되돌릴 때는 restore에 풀기 전 체크한 사람과 때를 넘긴다. 그때는 상대에게 알리지 않는다
 */
export const setPlaySeen = (
  id: string,
  seenOn: string | null,
  { shownOn, seenTime, restore }: { shownOn?: string; seenTime?: string; restore?: { by: string | null; at: string | null } } = {},
) => request<IPlayItem>(`/api/plays/${id}/seen`, { method: "PUT", body: JSON.stringify({ seen: seenOn !== null, seenOn: seenOn ?? shownOn, seenTime, restore }) });

/** 지도에서 뽑은 작품을 다시 띄운다 */
export const showPlayOnMap = (id: string) => request<void>(`/api/plays/${id}/shown`, { method: "PUT" });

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
