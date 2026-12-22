import { describe, expect, it } from "vitest";
import type { IScheduleRepeat } from "./api";
import { dayTimeLabel, isScheduleOver, pastSpansOf } from "./scheduleTime";

describe("isScheduleOver", () => {
  const today = "2026-12-22";
  const weekly = { unit: "week", weekdays: [1], startsOn: "2026-11-02", endsOn: "2026-11-02" } as const;

  it("끝나는 날이 지나야 지난 일정이다", () => {
    expect(isScheduleOver({ endsOn: "2026-12-21" }, today)).toBe(true);
    expect(isScheduleOver({ endsOn: "2026-12-22" }, today)).toBe(false);
  });

  it("반복하는 일정은 첫 회차가 지났어도 반복이 끝나는 날까지는 지난 일정이 아니다", () => {
    expect(isScheduleOver({ endsOn: "2026-11-02", repeat: { ...weekly, weekdays: [1], until: null } }, today)).toBe(false);
    expect(isScheduleOver({ endsOn: "2026-11-02", repeat: { ...weekly, weekdays: [1], until: "2026-12-28" } }, today)).toBe(false);
    expect(isScheduleOver({ endsOn: "2026-11-02", repeat: { ...weekly, weekdays: [1], until: "2026-12-14" } }, today)).toBe(true);
  });
});

describe("pastSpansOf", () => {
  const today = "2026-12-22";
  const starts = (startsOn: string, endsOn = startsOn, repeat?: IScheduleRepeat) =>
    pastSpansOf({ startsOn, endsOn, repeat: repeat && { ...repeat, startsOn, endsOn } }, today).map(({ from }) => from);

  it("한 번뿐인 일정은 끝난 뒤에만 준다", () => {
    expect(starts("2026-12-20", "2026-12-21")).toEqual(["2026-12-20"]);
    expect(starts("2026-12-21", "2026-12-22")).toEqual([]);
  });

  it("반복하는 일정은 끝난 회차를 두 번째까지 준다", () => {
    const every = (unit: IScheduleRepeat["unit"], weekdays: number[] = [], until: string | null = null) => ({ unit, weekdays, until });
    expect(starts("2026-12-01", "2026-12-01", every("day"))).toEqual(["2026-12-01", "2026-12-02"]);
    // 2026-12-01은 화요일이다.
    expect(starts("2026-12-01", "2026-12-01", every("week", [2, 4]))).toEqual(["2026-12-01", "2026-12-03"]);
    expect(starts("2026-12-01", "2026-12-01", every("week", [2]))).toEqual(["2026-12-01", "2026-12-08"]);
    expect(starts("2026-10-31", "2026-10-31", every("month"))).toEqual(["2026-10-31", "2026-11-30"]);
    expect(starts("2024-02-29", "2024-02-29", every("year"))).toEqual(["2024-02-29", "2025-02-28"]);
    expect(starts("2026-12-15", "2026-12-15", every("week", [2]))).toEqual(["2026-12-15"]);
    expect(starts("2026-12-01", "2026-12-01", every("week", [2], "2026-12-07"))).toEqual(["2026-12-01"]);
  });
});

describe("dayTimeLabel", () => {
  it("하루 일정은 시각만 쓴다", () => {
    expect(dayTimeLabel({ startsOn: "2026-12-24", endsOn: "2026-12-24", startTime: null, endTime: null }, "2026-12-24")).toBe("하루 종일");
    expect(dayTimeLabel({ startsOn: "2026-12-24", endsOn: "2026-12-24", startTime: "19:00", endTime: "21:30" }, "2026-12-24")).toBe("오후 7:00 ~ 오후 9:30");
    expect(dayTimeLabel({ startsOn: "2026-12-24", endsOn: "2026-12-24", startTime: "19:00", endTime: null }, "2026-12-24")).toBe("오후 7:00");
  });

  it("며칠에 걸친 시간 일정은 첫날과 끝날의 시각과 며칠째인지 쓴다", () => {
    const trip = { startsOn: "2026-12-24", endsOn: "2026-12-26", startTime: "19:00", endTime: "11:00" };
    expect(dayTimeLabel(trip, "2026-12-24")).toBe("오후 7:00부터 · 3일 중 1일째");
    expect(dayTimeLabel(trip, "2026-12-25")).toBe("하루 종일 · 3일 중 2일째");
    expect(dayTimeLabel(trip, "2026-12-26")).toBe("오전 11:00까지 · 3일 중 3일째");
    expect(dayTimeLabel({ ...trip, endTime: null }, "2026-12-26")).toBe("3일 중 3일째");
  });

  it("며칠에 걸친 종일 일정은 달을 넘겨도 며칠째인지 센다", () => {
    expect(dayTimeLabel({ startsOn: "2026-12-30", endsOn: "2027-01-02", startTime: null, endTime: null }, "2027-01-01")).toBe("하루 종일 · 4일 중 3일째");
  });
});
