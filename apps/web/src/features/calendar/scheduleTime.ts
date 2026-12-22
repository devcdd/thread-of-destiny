import { addDays, addMonths, formatClock, monthOf, monthRange, weekdayOf } from "@/shared/lib/dates";
import type { ISchedule, IScheduleRepeat } from "./api";
import { daysBetween } from "./scheduleForm";

/** 다 지난 일정인지. 반복하는 일정은 반복이 끝나는 날까지 지나야 지난 것으로 본다 */
export const isScheduleOver = ({ endsOn, repeat }: Pick<ISchedule, "endsOn" | "repeat">, today: string) =>
  repeat ? repeat.until !== null && repeat.until < today && endsOn < today : endsOn < today;

/** n달 뒤 같은 날. 그달에 없는 날이면 그달 마지막 날로 맞춘다 */
const monthsAfter = (day: string, n: number) => {
  const month = addMonths(monthOf(day), n);
  const { to } = monthRange(month);
  const same = `${month}${day.slice(7)}`;
  return same < to ? same : to;
};

/** 반복하는 일정의 두 번째 회차가 시작하는 날. 서버 schedule_repeat.go의 startsBetween과 같은 규칙이다 */
const secondStartOf = (startsOn: string, { unit, weekdays }: Pick<IScheduleRepeat, "unit" | "weekdays">) => {
  if (unit === "month") return monthsAfter(startsOn, 1);
  if (unit === "year") return monthsAfter(startsOn, 12);
  if (unit === "day") return addDays(startsOn, 1);
  const gap = [1, 2, 3, 4, 5, 6].find(days => weekdays.includes(weekdayOf(addDays(startsOn, days)))) ?? 7;
  return addDays(startsOn, gap);
};

/**
 * 오늘보다 앞서 끝난 회차의 기간. 반복하지 않으면 많아야 하나, 반복하면 앞의 두 회차까지만 준다.
 * startsOn과 endsOn이 첫 회차의 날짜인 일정(listSchedulePlaces)에만 쓴다
 */
export const pastSpansOf = ({ startsOn, endsOn, repeat }: Pick<ISchedule, "startsOn" | "endsOn" | "repeat">, today: string) => {
  const spans = [{ from: startsOn, to: endsOn }];
  if (repeat) {
    const from = secondStartOf(startsOn, repeat);
    if (repeat.until === null || from <= repeat.until) spans.push({ from, to: addDays(from, daysBetween(startsOn, endsOn)) });
  }
  return spans.filter(({ to }) => to < today);
};

/**
 * 날짜 목록에서 day에 걸친 일정이 그날 언제인지. 하루 일정은 "오후 7:00 ~ 오후 9:00"처럼 쓰고,
 * 여러 날 일정은 시작하는 날과 끝나는 날의 시각과 "3일 중 2일째"를 써서 그날 시각으로 읽히지 않게 한다
 */
export const dayTimeLabel = (s: Pick<ISchedule, "startsOn" | "endsOn" | "startTime" | "endTime">, day: string) => {
  if (s.startsOn === s.endsOn) {
    if (!s.startTime) return "하루 종일";
    return s.endTime ? `${formatClock(s.startTime)} ~ ${formatClock(s.endTime)}` : formatClock(s.startTime);
  }
  const count = `${daysBetween(s.startsOn, s.endsOn) + 1}일 중 ${daysBetween(s.startsOn, day) + 1}일째`;
  if (!s.startTime) return `하루 종일 · ${count}`;
  if (day === s.startsOn) return `${formatClock(s.startTime)}부터 · ${count}`;
  if (day === s.endsOn) return s.endTime ? `${formatClock(s.endTime)}까지 · ${count}` : count;
  return `하루 종일 · ${count}`;
};
