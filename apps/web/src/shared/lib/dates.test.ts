import { describe, expect, it } from "vitest";
import { addDays, addMonths, daysTogether, formatClock, formatClockRange, koreanClock, formatDayLabel, formatDayRange, formatRelativeTime, formatTime, formatWrittenAt, isFreeToWrite, koreanDayOf, monthGrid, monthRange, reminderAt, weekdaysFrom } from "./dates";

describe("dates", () => {
  it("지금 시각을 한국 시간 HH:MM으로 준다. 자정은 00:00이다", () => {
    expect(koreanClock(new Date("2026-12-01T00:05:00Z"))).toBe("09:05");
    expect(koreanClock(new Date("2026-12-01T15:00:00Z"))).toBe("00:00");
    expect(koreanClock(new Date("2026-12-01T14:59:00Z"))).toBe("23:59");
  });

  it("글 쓴 시각을 한국 시간 날짜와 함께 보여 주고, 올해가 아니면 연도를 붙인다", () => {
    // Node ICU는 오전/오후를 AM/PM으로 내보내서 시각 부분은 formatTime과 비교한다.
    const at = (iso: string) => formatTime(iso);
    expect(formatWrittenAt("2026-12-03T12:30:00Z", "2026-12-04")).toBe(`12월 3일 ${at("2026-12-03T12:30:00Z")}`);
    expect(formatWrittenAt("2026-12-03T15:10:00Z", "2026-12-04")).toBe(`12월 4일 ${at("2026-12-03T15:10:00Z")}`);
    expect(formatWrittenAt("2025-12-31T14:00:00Z", "2026-01-02")).toBe(`2025년 12월 31일 ${at("2025-12-31T14:00:00Z")}`);
  });

  it("지난 시간을 방금, 분, 시간, 일, 달, 년 단위로 보여 준다", () => {
    const now = Date.parse("2026-12-02T12:00:00+09:00");
    const ago = (ms: number) => new Date(now - ms).toISOString();
    expect(formatRelativeTime(ago(-60_000), now)).toBe("방금");
    expect(formatRelativeTime(ago(4 * 60_000 + 59_000), now)).toBe("방금");
    expect(formatRelativeTime(ago(5 * 60_000), now)).toBe("5분 전");
    expect(formatRelativeTime(ago(59 * 60_000), now)).toBe("59분 전");
    expect(formatRelativeTime(ago(3_600_000), now)).toBe("1시간 전");
    expect(formatRelativeTime(ago(23 * 3_600_000), now)).toBe("23시간 전");
    expect(formatRelativeTime(ago(86_400_000), now)).toBe("1일 전");
    expect(formatRelativeTime(ago(29 * 86_400_000), now)).toBe("29일 전");
    expect(formatRelativeTime(ago(30 * 86_400_000), now)).toBe("1달 전");
    expect(formatRelativeTime(ago(364 * 86_400_000), now)).toBe("12달 전");
    expect(formatRelativeTime(ago(365 * 86_400_000), now)).toBe("1년 전");
  });


  it("시각과 달 범위를 다룬다", () => {
    expect(formatClock("00:05")).toBe("오전 12:05");
    expect(formatClock("12:00")).toBe("오후 12:00");
    expect(formatClock("19:30")).toBe("오후 7:30");
    expect(monthRange("2028-02")).toEqual({ from: "2028-02-01", to: "2028-02-29" });
    expect(monthRange("2026-12")).toEqual({ from: "2026-12-01", to: "2026-12-31" });
  });

  it("시작과 끝이 같은 오전이나 오후면 한 번만 쓴다", () => {
    expect(formatClockRange("19:00", "21:30")).toBe("오후 7:00 ~ 9:30");
    expect(formatClockRange("11:00", "13:00")).toBe("오전 11:00 ~ 오후 1:00");
  });

  it("달과 날짜를 넘긴다", () => {
    expect(addMonths("2026-11", 1)).toBe("2026-12");
    expect(addMonths("2026-01", -1)).toBe("2025-12");
    expect(addDays("2026-11-30", 1)).toBe("2026-12-01");
  });

  it("오늘과 지난 이틀은 이용권 없이 쓴다", () => {
    expect(isFreeToWrite("2026-11-30", "2026-11-30")).toBe(true);
    expect(isFreeToWrite("2026-11-28", "2026-11-30")).toBe(true);
    expect(isFreeToWrite("2026-11-27", "2026-11-30")).toBe(false);
    expect(isFreeToWrite("2026-12-01", "2026-11-30")).toBe(false);
  });

  it("사귄 날을 1일째로 센다", () => {
    expect(daysTogether("2026-11-30", "2026-11-30")).toBe(1);
    expect(daysTogether("2026-11-01", "2026-11-30")).toBe(30);
    expect(daysTogether("2025-11-30", "2026-11-30")).toBe(366);
  });

  it("일정 알림 시각을 한국 시간으로 계산한다", () => {
    expect(reminderAt("2026-12-24", "19:00", 30)).toBe(Date.parse("2026-12-24T18:30:00+09:00"));
    expect(reminderAt("2026-12-24", "", -540)).toBe(Date.parse("2026-12-24T09:00:00+09:00"));
    expect(reminderAt("2026-12-24", "19:00", null)).toBeUndefined();
  });

  it("요일을 붙여 보여 준다", () => {
    expect(formatDayLabel("2026-11-30", "2026-12-01")).toBe("11월 30일 (월)");
  });

  it("올해가 아니면 연도를 붙인다", () => {
    expect(formatDayLabel("2025-12-28", "2026-01-02")).toBe("2025년 12월 28일 (일)");
    expect(formatDayLabel("2027-01-01", "2026-12-31")).toBe("2027년 1월 1일 (금)");
  });

  it("기간은 시작과 끝, 날 수를 쓰고 하루면 그날만 쓴다", () => {
    expect(formatDayRange("2026-12-30", "2027-01-02", "2026-12-01")).toBe("12월 30일 (수)부터 2027년 1월 2일 (토)까지 4일");
    expect(formatDayRange("2026-12-30", "2026-12-30", "2026-12-01")).toBe("12월 30일 (수)");
  });

  it("서버 시각을 한국 날짜로 바꾼다", () => {
    expect(koreanDayOf("2026-12-07T14:59:59Z")).toBe("2026-12-07");
    expect(koreanDayOf("2026-12-07T15:00:00Z")).toBe("2026-12-08");
    expect(koreanDayOf("2026-12-08T00:00:00.123456+09:00")).toBe("2026-12-08");
  });

  it("일요일부터 시작하는 달력 칸을 만든다", () => {
    const weeks = monthGrid("2026-11", 0);
    // 2026년 11월 1일은 일요일이고 30일까지라서 다섯 주다.
    expect(weeks).toHaveLength(5);
    expect(weeks[0]![0]).toBe("2026-11-01");
    expect(weeks[4]!.filter(Boolean)).toEqual(["2026-11-29", "2026-11-30"]);
    expect(monthGrid("2026-12", 0)[0]!.slice(0, 2)).toEqual([null, null]);
  });

  it("월요일부터 시작하면 1일이 일요일인 달은 첫 주 맨 끝에서 시작한다", () => {
    const weeks = monthGrid("2026-11", 1);
    expect(weeks).toHaveLength(6);
    expect(weeks[0]).toEqual([null, null, null, null, null, null, "2026-11-01"]);
    expect(weeks[5]!.filter(Boolean)).toEqual(["2026-11-30"]);
    expect(monthGrid("2026-12", 1)[0]!.slice(0, 2)).toEqual([null, "2026-12-01"]);
    expect(weekdaysFrom(1)).toEqual([1, 2, 3, 4, 5, 6, 0]);
  });
});
