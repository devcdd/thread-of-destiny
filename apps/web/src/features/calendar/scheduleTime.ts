import { addDays, addMonths, formatClock, formatClockRange, formatDayLabel, monthOf, monthRange, WEEKDAY_LABELS, weekdayOf } from "@/shared/lib/dates";
import type { ISchedule, IScheduleInput, IScheduleRepeat } from "./api";
import { daysBetween, weekdaysWith } from "./scheduleForm";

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

type TOccurring = Pick<IScheduleInput, "startsOn" | "endsOn" | "repeat">;

/** from과 to 사이(둘 다 포함)에 걸친 회차들의 시작일. 날짜는 첫 회차의 것을 받는다. 서버 schedule_repeat.go의 startsBetween과 같은 규칙이다 */
export const startsBetween = ({ startsOn, endsOn, repeat }: TOccurring, from: string, to: string) => {
  // 며칠짜리 일정은 from보다 먼저 시작한 회차도 걸친다.
  const earliest = addDays(from, -daysBetween(startsOn, endsOn));
  const first = earliest < startsOn ? startsOn : earliest;
  if (!repeat) return first <= startsOn && startsOn <= to ? [startsOn] : [];
  const last = repeat.until !== null && repeat.until < to ? repeat.until : to;
  const starts: string[] = [];
  if (repeat.unit === "day" || repeat.unit === "week") {
    const weekdays = weekdaysWith(repeat.weekdays, startsOn);
    for (let day = first; day <= last; day = addDays(day, 1)) {
      if (repeat.unit === "day" || weekdays.includes(weekdayOf(day))) starts.push(day);
    }
    return starts;
  }
  const step = repeat.unit === "month" ? 1 : 12;
  for (let n = 0; ; n += step) {
    const day = monthsAfter(startsOn, n);
    if (day > last) return starts;
    if (day >= first) starts.push(day);
  }
};

/**
 * 반복하는 일정을 before에서 after로 고치면 캘린더에서 사라지는 회차들의 시작일. 지난 회차와, 첫 회차를 뒤로 옮겨 건너뛰게 된 회차만 센다.
 * 그 뒤의 회차는 아직 오지 않았고 고친 규칙대로 다시 놓여서 사라진 것으로 보지 않는다
 */
export const lostStartsOf = (before: TOccurring, after: TOccurring, today: string) => {
  const beforeToday = addDays(today, -1);
  const beforeStart = addDays(after.startsOn, -1);
  const to = beforeStart > beforeToday ? beforeStart : beforeToday;
  const kept = new Set(startsBetween(after, before.startsOn, to));
  const lost = startsBetween(before, before.startsOn, to).filter(day => !kept.has(day));
  // 아직 오지 않은 첫 회차를 다음 회차 앞까지만 옮기면 사라지는 것 없이 날짜만 바뀐다.
  return lost.length === 1 && lost[0]! >= today ? [] : lost;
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

/** 하루 일정이 그날 언제인지. "오후 7:00 ~ 9:00", "오후 7:00", "하루 종일" 가운데 하나다 */
export const clockLabel = ({ startTime, endTime }: Pick<ISchedule, "startTime" | "endTime">) => {
  if (!startTime) return "하루 종일";
  return endTime ? formatClockRange(startTime, endTime) : formatClock(startTime);
};

/**
 * 다가오는 일정 목록에서 일정이 언제인지. 줄이 길면 뒤의 장소가 잘려서, 끝나는 날이 같은 달이면 "1월 4일 (월) ~ 6일 (수)"처럼 날짜만 쓴다.
 * 앞으로 100일만 보여 주는 목록이라 연도를 빼고, 더 먼 일정에는 yearFrom에 오늘을 줘서 올해가 아닌 날에만 연도를 붙인다
 */
export const upcomingTimeLabel = (s: Pick<ISchedule, "startsOn" | "endsOn" | "startTime" | "endTime">, yearFrom?: string) => upcomingTimeLines(s, yearFrom).join(" ");

/**
 * upcomingTimeLabel을 두 줄로 나눈 것. 하루 일정은 날짜와 시각, 여러 날 일정은 "~"까지와 그 뒤다.
 * 한 줄에 다 안 들어가는 좁은 자리에서 시각 한가운데가 끊기지 않게 줄마다 따로 그릴 때 쓴다
 */
export const upcomingTimeLines = (s: Pick<ISchedule, "startsOn" | "endsOn" | "startTime" | "endTime">, yearFrom?: string) => {
  const startDay = formatDayLabel(s.startsOn, yearFrom ?? s.startsOn);
  if (s.startsOn === s.endsOn) return [startDay, clockLabel(s)];
  const start = `${startDay}${s.startTime ? ` ${formatClock(s.startTime)}` : ""}`;
  const end =
    monthOf(s.startsOn) === monthOf(s.endsOn)
      ? `${Number(s.endsOn.slice(8))}일 (${WEEKDAY_LABELS[weekdayOf(s.endsOn)]})`
      : formatDayLabel(s.endsOn, yearFrom ? s.startsOn : s.endsOn);
  return [`${start} ~`, `${end}${s.endTime ? ` ${formatClock(s.endTime)}` : ""}`];
};

/**
 * 날짜 목록에서 day에 걸친 일정이 그날 언제인지. 하루 일정은 "오후 7:00 ~ 9:00"처럼 쓰고,
 * 여러 날 일정은 시작하는 날과 끝나는 날의 시각과 "3일 중 2일째"를 써서 그날 시각으로 읽히지 않게 한다.
 * 놀도감에 시각 없이 적은 본 날은 하루 종일 본 것이 아니라서 빈 글이다
 */
export const dayTimeLabel = (s: Pick<ISchedule, "startsOn" | "endsOn" | "startTime" | "endTime" | "fromSeen">, day: string) => {
  if (s.fromSeen && !s.startTime) return "";
  if (s.startsOn === s.endsOn) return clockLabel(s);
  const count = `${daysBetween(s.startsOn, s.endsOn) + 1}일 중 ${daysBetween(s.startsOn, day) + 1}일째`;
  if (!s.startTime) return `하루 종일 · ${count}`;
  if (day === s.startsOn) return `${formatClock(s.startTime)}부터 · ${count}`;
  if (day === s.endsOn) return s.endTime ? `${formatClock(s.endTime)}까지 · ${count}` : count;
  return `하루 종일 · ${count}`;
};
