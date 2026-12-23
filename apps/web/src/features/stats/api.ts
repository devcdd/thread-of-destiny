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
  /** 내 댓글에 상대가 누른 하트 수. 예전 서버면 없다 */
  commentLikesReceived?: number;
  /** 오늘의 질문에 남긴 내 답에 상대가 누른 하트 수. 예전 서버면 없다 */
  answerLikesReceived?: number;
  /** 오늘의 질문에 남긴 답 수. 예전 서버면 없다 */
  answers?: number;
  /** 끄적끄적을 하루도 거르지 않고 가장 길게 이어 쓴 날 수. 예전 서버면 없다 */
  longestStreak?: number;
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
  /** 둘 다 쓴 날이 가장 길게 이어진 날 수. 예전 서버면 없다 */
  bothStreak?: number;
  /** 두 사람 모두 답한 오늘의 질문 수. 예전 서버면 없다 */
  bothAnswerDays?: number;
  /** 한 사람이라도 답한 오늘의 질문 수. 예전 서버면 없다 */
  answerDays?: number;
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

const statsListQuery = (offset: number, who: TStatsWho | undefined, q = "") =>
  new URLSearchParams({ offset: String(offset), ...(who && { who }), ...(q && { q }) });

export interface ICollectedEntry {
  id: string;
  day: string;
  authorId: string;
  /** 본문의 첫 줄. 낱말로 찾았으면 그 낱말이 든 줄이다 */
  excerpt: string;
  /** 글에 붙은 사진 수 */
  photos: number;
}

/** 날짜가 최근인 글부터 준다. q를 주면 본문에 q가 든 글만 준다. total은 who와 q에 맞는 글 수고, 다음 쪽이 없으면 nextOffset이 null이다 */
export const getStatsEntries = (offset: number, who?: TStatsWho, q?: string) =>
  request<{ entries: ICollectedEntry[]; nextOffset: number | null; total: number }>(`/api/stats/entries?${statsListQuery(offset, who, q)}`);

export interface IAnsweredDay {
  day: string;
  /** 그날 오늘의 질문. {상대} 자리는 fillQuestion으로 채운다 */
  question: string;
  /** 먼저 남긴 것부터 온다. excerpt는 답의 앞부분이나 찾은 낱말 둘레다 */
  answers: { id: string; authorId: string; excerpt: string }[];
}

/** 답이 있는 오늘의 질문을 최근 것부터 준다. who는 답한 사람으로 거르고 q는 질문과 답에서 찾는다. total은 who와 q에 맞는 날 수고, 다음 쪽이 없으면 nextOffset이 null이다 */
export const getStatsAnswers = (offset: number, who?: TStatsWho, q?: string) =>
  request<{ days: IAnsweredDay[]; nextOffset: number | null; total: number }>(`/api/stats/answers?${statsListQuery(offset, who, q)}`);

/** 끄적끄적 날짜가 최근인 음성 댓글부터 준다. who는 녹음한 사람으로 거른다. 다음 쪽이 없으면 nextOffset이 null이다 */
export const getStatsVoices = (offset: number, who?: TStatsWho) =>
  request<{ voices: IGalleryVoice[]; nextOffset: number | null }>(`/api/stats/voices?${statsListQuery(offset, who)}`);

/** 끄적끄적 날짜가 최근인 사진부터 준다. who는 올린 사람으로 거른다. 다음 쪽이 없으면 nextOffset이 null이다 */
export const getStatsPhotos = (offset: number, who?: TStatsWho) =>
  request<{ photos: IGalleryPhoto[]; nextOffset: number | null }>(`/api/stats/photos?${statsListQuery(offset, who)}`);
