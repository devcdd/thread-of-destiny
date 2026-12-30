import type { ISchedule } from "./api";
import type { IFoodRecord } from "./foodRecords";
import type { IPhoneEvent } from "./phoneEvents";
import { isMultiDay } from "./spanLayout";

/** 그날 목록의 한 줄. 일정과 먹은 음식, 휴대폰 캘린더의 일정을 한 줄로 섞는다 */
export type TDayRow = { kind: "schedule"; schedule: ISchedule } | { kind: "food"; food: IFoodRecord } | { kind: "phone"; event: IPhoneEvent };

// 가장 늦은 시각보다 뒤에 놓이게 하는 값
const NO_TIME = "24:00";

const scheduleOrderOf = (schedule: ISchedule) => {
  if (isMultiDay(schedule)) return "";
  return schedule.startTime ?? (schedule.fromSeen ? NO_TIME : "");
};

const orderOf = (row: TDayRow) => {
  if (row.kind === "food") return row.food.time || NO_TIME;
  if (row.kind === "phone") return isMultiDay(row.event) ? "" : (row.event.startTime ?? "");
  return scheduleOrderOf(row.schedule);
};

/** 달력 칸의 하루짜리 일정을 놓는 순서. 우선순위로 올린 일정을 앞에 두고, 그 안에서는 그날 목록과 같은 순서로 놓는다 */
export const byCellOrder = (a: ISchedule, b: ISchedule) => Number(Boolean(b.priority)) - Number(Boolean(a.priority)) || scheduleOrderOf(a).localeCompare(scheduleOrderOf(b));

/** 종일과 여러 날 일정을 앞에 두고, 나머지는 이른 시각부터 놓는다. 시각을 안 적은 먹은 음식과 본 작품은 언제인지 몰라서 맨 뒤에 둔다 */
export const dayRowsOf = (schedules: readonly ISchedule[], foods: readonly IFoodRecord[], events: readonly IPhoneEvent[] = []): TDayRow[] =>
  [
    ...schedules.map(schedule => ({ kind: "schedule" as const, schedule })),
    ...foods.map(food => ({ kind: "food" as const, food })),
    ...events.map(event => ({ kind: "phone" as const, event })),
  ].sort((a, b) => orderOf(a).localeCompare(orderOf(b)));
