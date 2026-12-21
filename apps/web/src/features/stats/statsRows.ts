import type { IPersonStats } from "./api";

/** 끄적끄적 한 편에 쓴 글자 수의 평균. 아직 안 썼으면 0이다 */
export const averageChars = (stats: Pick<IPersonStats, "chars" | "entries">) => (stats.entries > 0 ? Math.round(stats.chars / stats.entries) : 0);

export interface IStatRow {
  label: string;
  unit: string;
  valueOf: (stats: IPersonStats) => number;
}

/** 우리 기록 화면이 두 사람을 견주어 보여 주는 줄. 묶음마다 카드 하나로 그린다 */
export const STAT_GROUPS: { title: string; rows: IStatRow[] }[] = [
  {
    title: "끄적끄적",
    rows: [
      { label: "끄적끄적", unit: "편", valueOf: stats => stats.entries },
      { label: "쓴 글자", unit: "자", valueOf: stats => stats.chars },
      { label: "한 편 평균", unit: "자", valueOf: averageChars },
      { label: "가장 길게 이어 쓴 날", unit: "일", valueOf: stats => stats.longestStreak ?? 0 },
      { label: "올린 사진", unit: "장", valueOf: stats => stats.photos },
      { label: "받은 하트", unit: "개", valueOf: stats => stats.likesReceived },
    ],
  },
  {
    title: "댓글",
    rows: [
      { label: "댓글", unit: "개", valueOf: stats => stats.comments },
      { label: "그중 음성 댓글", unit: "개", valueOf: stats => stats.voices },
      { label: "댓글에 받은 하트", unit: "개", valueOf: stats => stats.commentLikesReceived ?? 0 },
    ],
  },
  {
    title: "그 밖의 기록",
    rows: [
      { label: "오늘의 질문 답", unit: "개", valueOf: stats => stats.answers ?? 0 },
      { label: "소곤소곤 질문", unit: "개", valueOf: stats => stats.questions },
      { label: "등록한 일정", unit: "개", valueOf: stats => stats.schedules },
      { label: "콕 찌른 횟수", unit: "번", valueOf: stats => stats.pokes },
    ],
  },
];
