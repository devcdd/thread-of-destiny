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

  // 아래 경우들은 홈 화면 위젯의 TestNextWidgetSchedule(server/internal/widget/widget_test.go)과 같은 규칙을 본다.
  const today = "2026-12-01";
  const noon = "12:00";

  it("함께하는 일정과 기념일 중 이른 것을 고른다", () => {
    const schedules = [schedule({ title: "강릉 여행", startsOn: "2026-12-13", endsOn: "2026-12-14" })];
    expect(nextTogetherDay(schedules, [anniversary("2026-12-20", "100일")], today, noon)).toEqual({ label: "강릉 여행까지 D-12", day: "2026-12-13" });
    expect(nextTogetherDay(schedules, [anniversary("2026-12-04", "100일")], today, noon)).toEqual({ label: "100일까지 D-3", day: "2026-12-04" });
  });

  it("혼자 하는 일정은 세지 않는다", () => {
    expect(nextTogetherDay([schedule({ title: "회식", together: false })], [], today, noon)).toBeUndefined();
  });

  it("이미 시작한 함께하는 일정은 오늘로 쳐서 뒷날 기념일보다 먼저다", () => {
    const schedules = [schedule({ title: "강릉 여행", startsOn: "2026-11-30", endsOn: "2026-12-02" })];
    expect(nextTogetherDay(schedules, [anniversary("2026-12-02", "100일")], today, noon)).toEqual({ label: "오늘은 강릉 여행 날", day: today });
  });

  it("같은 날이면 기념일이 먼저다. 오늘도 뒷날도 같다", () => {
    const ongoing = schedule({ title: "강릉 여행", startsOn: "2026-11-30", endsOn: "2026-12-02" });
    const dinner = schedule({ title: "저녁 약속", startsOn: today, endsOn: today, startTime: "19:00" });
    expect(nextTogetherDay([ongoing, dinner], [anniversary(today, "300일")], today, noon)).toEqual({ label: "오늘은 300일이에요", day: today });
    const later = schedule({ title: "전시회", startsOn: "2026-12-04", endsOn: "2026-12-04" });
    expect(nextTogetherDay([later], [anniversary("2026-12-04", "100일")], today, noon)).toEqual({ label: "100일까지 D-3", day: "2026-12-04" });
  });

  it("오늘 시작하는 일정이 앞에서 이어지는 일정보다 먼저다", () => {
    const ongoing = schedule({ title: "강릉 여행", startsOn: "2026-11-30", endsOn: "2026-12-02" });
    const dinner = schedule({ title: "저녁 약속", startsOn: today, endsOn: today, startTime: "19:00", endTime: "21:00" });
    expect(nextTogetherDay([ongoing, dinner], [], today, noon)).toEqual({ label: "오늘은 저녁 약속 날", day: today });
    expect(nextTogetherDay([ongoing, dinner], [], today, "21:00")).toEqual({ label: "오늘은 강릉 여행 날", day: today });
  });

  it("오늘 끝나는 시각이 지난 일정은 건너뛴다", () => {
    const brunch = schedule({ title: "브런치", startsOn: today, endsOn: today, startTime: "10:00", endTime: "11:30" });
    const trip = schedule({ title: "강릉 여행", startsOn: "2026-12-13", endsOn: "2026-12-14" });
    expect(nextTogetherDay([brunch, trip], [], today, "11:29")).toEqual({ label: "오늘은 브런치 날", day: today });
    expect(nextTogetherDay([brunch, trip], [], today, "11:30")).toEqual({ label: "강릉 여행까지 D-12", day: "2026-12-13" });
  });

  it("놀도감에 본 날을 적어 생긴 일정은 이미 한 일이라 건너뛴다", () => {
    const seen = schedule({ title: "호프", startsOn: today, endsOn: today, fromSeen: true });
    expect(nextTogetherDay([seen], [], today, noon)).toBeUndefined();
  });

  it("끝나는 시각이 없는 일정은 그날 내내 남는다", () => {
    const allDay = schedule({ title: "기념 데이트", startsOn: today, endsOn: today });
    const startOnly = schedule({ title: "영화", startsOn: today, endsOn: today, startTime: "10:00" });
    expect(nextTogetherDay([allDay], [], today, "23:59")).toEqual({ label: "오늘은 기념 데이트 날", day: today });
    expect(nextTogetherDay([startOnly], [], today, "23:59")).toEqual({ label: "오늘은 영화 날", day: today });
  });

  it("여러 날 일정은 끝나는 날의 끝나는 시각까지 남는다", () => {
    const trip = schedule({ title: "강릉 여행", startsOn: "2026-11-30", endsOn: "2026-12-02", startTime: "09:00", endTime: "10:00" });
    expect(nextTogetherDay([trip], [], today, "23:00")).toEqual({ label: "오늘은 강릉 여행 날", day: today });
    expect(nextTogetherDay([trip], [], "2026-12-02", "10:00")).toBeUndefined();
  });

  it("오늘이 기념일이면 그날로 알린다", () => {
    expect(nextTogetherDay([], [anniversary(today, "1주년")], today, noon)).toEqual({ label: "오늘은 1주년이에요", day: today });
  });
});
