import type { IAnniversary, ISchedule } from "@/features/calendar/api";
import { daysTogether } from "./dates";
import { josa } from "./josa";

/** 캘린더의 다가오는 일정과 끄적끄적의 D-day가 같은 범위를 불러 쿼리 캐시를 나눠 쓴다 */
export const UPCOMING_DAYS = 100;

/** 오늘부터 day까지 남은 날. 오늘이면 0이다 */
export const daysUntil = (day: string, today: string) => daysTogether(today, day) - 1;

/** 다가오는 일정 줄 끝에 붙는 표시. 오늘이거나 이미 시작한 일정이면 "오늘"이다 */
export const formatDDay = (day: string, today: string) => {
  const left = daysUntil(day, today);
  return left <= 0 ? "오늘" : `D-${left}`;
};

/** 같은 날에 겹쳤을 때의 순서. 기념일, 그날 시작하는 일정, 앞에서 이어지는 일정 순이다 */
const RANK = { anniversary: 0, starting: 1, ongoing: 2 };

/** 끝나는 시각을 적은 일정이 오늘 그 시각을 지났는지. 끝나는 시각이 없으면 그날이 지나야 끝난 것으로 본다 */
export const isOver = (s: ISchedule, today: string, clock: string) => s.endsOn < today || (s.endsOn === today && s.endTime !== null && s.endTime <= clock);

/**
 * 끄적끄적 머리에 띄울 다음 함께하는 날. 홈 화면 위젯(server/internal/widget/widget.go의 nextWidgetSchedule)과 같은 규칙이라 둘을 같이 고친다.
 * 기념일과 함께하는 일정 가운데 가까운 날이 먼저고, 이미 시작한 일정은 오늘로 친다.
 * 같은 날이면 기념일, 그날 시작하는 일정, 앞에서 이어지는 일정 순이다. 오늘 끝나는 시각이 지난 일정과 놀도감에 본 날을 적어 생긴 일정은 건너뛴다.
 * clock은 한국 시간의 지금 시각(HH:MM)이고, schedules는 서버가 준 날짜순이어야 한다. 없으면 undefined다
 */
export const nextTogetherDay = (
  schedules: ISchedule[],
  anniversaries: IAnniversary[],
  today: string,
  clock: string,
): { label: string; day: string } | undefined => {
  const candidates = [
    ...anniversaries.filter(a => a.day >= today).map(a => ({ title: a.title, day: a.day, rank: RANK.anniversary })),
    ...schedules
      .filter(s => s.together && !s.fromSeen && !isOver(s, today, clock))
      .map(s => (s.startsOn < today ? { title: s.title, day: today, rank: RANK.ongoing } : { title: s.title, day: s.startsOn, rank: RANK.starting })),
  ];
  // sort는 같은 값의 순서를 지켜서, 같은 날 같은 순위면 서버가 준 순서(종일 먼저, 그다음 시작 시각순)가 남는다.
  const next = candidates.sort((a, b) => a.day.localeCompare(b.day) || a.rank - b.rank)[0];
  if (!next) return undefined;
  if (next.day !== today) return { label: `${next.title}까지 D-${daysUntil(next.day, today)}`, day: next.day };
  return { label: next.rank === RANK.anniversary ? `오늘은 ${josa(next.title, "이에요", "예요")}` : `오늘은 ${next.title} 날`, day: today };
};
