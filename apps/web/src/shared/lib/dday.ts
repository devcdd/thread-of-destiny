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

/**
 * 끄적끄적 머리에 띄울 다음 함께하는 날. 오늘 걸친 함께하는 일정이 있으면 그 일정을, 없으면
 * 오늘 뒤에 시작하는 첫 함께하는 일정과 가장 가까운 기념일 중 이른 것을 고른다. 없으면 undefined다
 */
export const nextTogetherDay = (
  schedules: ISchedule[],
  anniversaries: IAnniversary[],
  today: string,
): { label: string; day: string } | undefined => {
  const together = schedules.filter(s => s.together);
  const ongoing = together.find(s => s.startsOn <= today && today <= s.endsOn);
  if (ongoing) return { label: `오늘은 ${ongoing.title} 날`, day: today };
  const candidates = [
    ...anniversaries.filter(a => a.day >= today).map(a => ({ title: a.title, day: a.day })),
    ...together.filter(s => s.startsOn > today).map(s => ({ title: s.title, day: s.startsOn })),
  ];
  // 같은 날이면 기념일을 앞에 둔다. 앞쪽 배열이 기념일이고 sort는 같은 값의 순서를 지킨다.
  const next = candidates.sort((a, b) => a.day.localeCompare(b.day))[0];
  if (!next) return undefined;
  return { label: next.day === today ? `오늘은 ${josa(next.title, "이에요", "예요")}` : `${next.title}까지 D-${daysUntil(next.day, today)}`, day: next.day };
};
