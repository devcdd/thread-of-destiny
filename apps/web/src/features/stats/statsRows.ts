import type { IPersonStats, IStats } from "./api";

/** 끄적끄적 한 편에 쓴 글자 수의 평균. 아직 안 썼으면 0이다 */
export const averageChars = (stats: Pick<IPersonStats, "chars" | "entries">) => (stats.entries > 0 ? Math.round(stats.chars / stats.entries) : 0);

const heartsReceived = ({ likesReceived, commentLikesReceived = 0, answerLikesReceived = 0 }: IPersonStats) =>
  likesReceived + commentLikesReceived + answerLikesReceived;

/** 하트와 콕 찌르기는 누가 더 많이 했는지 견주지 않고 두 사람을 합쳐서 보여 준다 */
export const totalHearts = ({ mine, partner }: Pick<IStats, "mine" | "partner">) => heartsReceived(mine) + heartsReceived(partner);
export const totalPokes = ({ mine, partner }: Pick<IStats, "mine" | "partner">) => mine.pokes + partner.pokes;

export interface IStatRow {
  label: string;
  unit: string;
  valueOf: (stats: IPersonStats) => number;
  /** 둘이 같이 쌓은 수면 켠다. 평균이나 최고 기록은 더해도 뜻이 없어서 막대로 나누지 않는다 */
  hasBar: boolean;
}

/** 우리 기록 화면이 두 사람의 수를 나란히 보여 주는 줄. 묶음마다 카드 하나로 그린다 */
export const STAT_GROUPS: { title: string; rows: IStatRow[] }[] = [
  {
    title: "끄적끄적",
    rows: [
      { label: "끄적끄적", unit: "편", valueOf: stats => stats.entries, hasBar: true },
      { label: "올린 사진", unit: "장", valueOf: stats => stats.photos, hasBar: true },
      { label: "쓴 글자", unit: "자", valueOf: stats => stats.chars, hasBar: true },
      { label: "한 편 평균", unit: "자", valueOf: averageChars, hasBar: false },
      { label: "가장 길게 이어 쓴 날", unit: "일", valueOf: stats => stats.longestStreak ?? 0, hasBar: false },
    ],
  },
  {
    title: "댓글",
    rows: [
      { label: "댓글", unit: "개", valueOf: stats => stats.comments, hasBar: true },
      { label: "그중 음성 댓글", unit: "개", valueOf: stats => stats.voices, hasBar: true },
    ],
  },
  {
    title: "그 밖의 기록",
    rows: [
      { label: "오늘의 질문 답", unit: "개", valueOf: stats => stats.answers ?? 0, hasBar: true },
      { label: "정하자 질문", unit: "개", valueOf: stats => stats.questions, hasBar: true },
      { label: "등록한 일정", unit: "개", valueOf: stats => stats.schedules, hasBar: true },
    ],
  },
];
