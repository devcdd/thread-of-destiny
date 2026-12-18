import { describe, expect, it } from "vitest";
import type { IAnniversary, ISchedule } from "@/features/calendar/api";
import { daysUntil, formatDDay, nextTogetherDay } from "./dday";

const schedule = (patch: Partial<ISchedule>): ISchedule => ({
  id: patch.title ?? "id",
  authorId: "me",
  title: "일정",
  startsOn: "2026-12-10",
  endsOn: "2026-12-10",
  startTime: null,
  endTime: null,
  location: "",
  places: [],
  memo: "",
  together: true,
  remindMinutes: null,
  createdAt: "",
  updatedAt: "",
  ...patch,
});

const anniversary = (day: string, title: string): IAnniversary => ({ day, title, key: title });

describe("dday", () => {
  it("남은 날을 센다", () => {
    expect(daysUntil("2026-12-01", "2026-12-01")).toBe(0);
    expect(daysUntil("2027-01-01", "2026-12-31")).toBe(1);
    expect(formatDDay("2026-12-13", "2026-12-01")).toBe("D-12");
    expect(formatDDay("2026-12-01", "2026-12-01")).toBe("오늘");
  });

  it("함께하는 일정과 기념일 중 이른 것을 고른다", () => {
    const schedules = [schedule({ title: "강릉 여행", startsOn: "2026-12-13", endsOn: "2026-12-14" })];
    expect(nextTogetherDay(schedules, [anniversary("2026-12-20", "100일")], "2026-12-01")).toEqual({ label: "강릉 여행까지 D-12", day: "2026-12-13" });
    expect(nextTogetherDay(schedules, [anniversary("2026-12-04", "100일")], "2026-12-01")).toEqual({ label: "100일까지 D-3", day: "2026-12-04" });
  });

  it("혼자 하는 일정은 세지 않는다", () => {
    expect(nextTogetherDay([schedule({ title: "회식", together: false })], [], "2026-12-01")).toBeUndefined();
  });

  it("오늘 걸친 함께하는 일정이 먼저다", () => {
    const schedules = [schedule({ title: "강릉 여행", startsOn: "2026-11-30", endsOn: "2026-12-02" })];
    expect(nextTogetherDay(schedules, [anniversary("2026-12-01", "100일")], "2026-12-01")).toEqual({ label: "오늘은 강릉 여행 날", day: "2026-12-01" });
  });

  it("오늘이 기념일이면 그날로 알린다", () => {
    expect(nextTogetherDay([], [anniversary("2026-12-01", "1주년")], "2026-12-01")).toEqual({ label: "오늘은 1주년이에요", day: "2026-12-01" });
  });
});
