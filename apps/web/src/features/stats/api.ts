import type { IPhoto } from "@/features/diary/api";
import { request } from "@/shared/api/client";

export interface IPersonStats {
  entries: number;
  comments: number;
  /** comments 가운데 음성 댓글 수 */
  voices: number;
  photos: number;
  /** 끄적끄적 본문 글자 수를 모두 더한 값 */
  chars: number;
  /** 내 글에 상대가 누른 좋아요 수 */
  likesReceived: number;
  questions: number;
  schedules: number;
  /** 지금 상대를 콕 찌른 횟수 */
  pokes: number;
  /** 처음 끄적끄적을 쓴 날(YYYY-MM-DD). 아직 없으면 null */
  firstDay: string | null;
}

export interface IStats {
  mine: IPersonStats;
  partner: IPersonStats;
  /** 두 사람 모두 끄적끄적을 쓴 날 수 */
  bothDays: number;
}

export interface IGalleryPhoto extends IPhoto {
  /** 사진이 붙은 끄적끄적의 날짜 */
  day: string;
  authorId: string;
}

export const getStats = () => request<IStats>("/api/stats");

export interface IGalleryVoice {
  id: string;
  /** 녹음한 사람 */
  authorId: string;
  /** 댓글이 달린 끄적끄적의 주인과 날짜 */
  entryAuthorId: string;
  day: string;
  createdAt: string;
  voice: { url: string; durationMs: number; wave?: string };
}

/** 모아보기에서 누구 것만 볼지. 없으면 둘 다 본다 */
export type TStatsWho = "mine" | "partner";

const statsListQuery = (offset: number, who: TStatsWho | undefined) => new URLSearchParams({ offset: String(offset), ...(who && { who }) });

/** 끄적끄적 날짜가 최근인 음성 댓글부터 준다. who는 녹음한 사람으로 거른다. 다음 쪽이 없으면 nextOffset이 null이다 */
export const getStatsVoices = (offset: number, who?: TStatsWho) =>
  request<{ voices: IGalleryVoice[]; nextOffset: number | null }>(`/api/stats/voices?${statsListQuery(offset, who)}`);

/** 끄적끄적 날짜가 최근인 사진부터 준다. who는 올린 사람으로 거른다. 다음 쪽이 없으면 nextOffset이 null이다 */
export const getStatsPhotos = (offset: number, who?: TStatsWho) =>
  request<{ photos: IGalleryPhoto[]; nextOffset: number | null }>(`/api/stats/photos?${statsListQuery(offset, who)}`);
