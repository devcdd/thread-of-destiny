import { formatClock } from "@/shared/lib/dates";
import type { ISchedule } from "./api";
import { daysBetween } from "./scheduleForm";

/** 다 지난 일정인지. 반복하는 일정은 반복이 끝나는 날까지 지나야 지난 것으로 본다 */
export const isScheduleOver = ({ endsOn, repeat }: Pick<ISchedule, "endsOn" | "repeat">, today: string) =>
  repeat ? repeat.until !== null && repeat.until < today && endsOn < today : endsOn < today;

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
