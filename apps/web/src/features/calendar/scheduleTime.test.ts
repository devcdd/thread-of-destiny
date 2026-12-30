import { describe, expect, it } from "vitest";
import type { IScheduleRepeat } from "./api";
import { dayTimeLabel, isScheduleOver, lostStartsOf, pastSpansOf, startsBetween, upcomingTimeLabel, upcomingTimeLines } from "./scheduleTime";

const every = (unit: IScheduleRepeat["unit"], weekdays: number[] = [], until: string | null = null) => ({ unit, weekdays, until });
const from = (startsOn: string, repeat: IScheduleRepeat | null = null, endsOn = startsOn) => ({ startsOn, endsOn, repeat });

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

// 서버 schedule_repeat_test.go의 TestStartsBetween과 같은 사례다. 둘 중 하나를 고치면 같이 고친다.
describe("startsBetween", () => {
  it("한 번뿐인 일정은 걸친 동안에만 준다", () => {
    const trip = from("2026-12-30", null, "2027-01-02");
    expect(startsBetween(trip, "2027-01-01", "2027-01-31")).toEqual(["2026-12-30"]);
    expect(startsBetween(trip, "2027-01-03", "2027-01-31")).toEqual([]);
  });

  it("매일은 반복이 끝나는 날까지, 매주는 첫 회차의 요일까지 준다", () => {
    expect(startsBetween(from("2026-12-30", every("day", [], "2027-01-02")), "2026-12-01", "2027-01-31")).toEqual(["2026-12-30", "2026-12-31", "2027-01-01", "2027-01-02"]);
    expect(startsBetween(from("2026-12-24", every("week", [1])), "2026-12-01", "2027-01-05")).toEqual(["2026-12-24", "2026-12-28", "2026-12-31", "2027-01-04"]);
  });

  it("그달이나 그해에 없는 날은 마지막 날로 맞춘다", () => {
    const monthly = from("2027-01-31", every("month"));
    expect(startsBetween(monthly, "2027-01-01", "2027-04-30")).toEqual(["2027-01-31", "2027-02-28", "2027-03-31", "2027-04-30"]);
    expect(startsBetween(monthly, "2028-02-01", "2028-02-29")).toEqual(["2028-02-29"]);
    expect(startsBetween(from("2024-02-29", every("year")), "2027-01-01", "2028-12-31")).toEqual(["2027-02-28", "2028-02-29"]);
  });

  it("이틀짜리 회차는 전날 시작했어도 걸친다", () => {
    expect(startsBetween(from("2026-12-04", every("week"), "2026-12-05"), "2026-12-12", "2026-12-12")).toEqual(["2026-12-11"]);
  });
});

describe("lostStartsOf", () => {
  const today = "2026-12-23";
  // 2026-12-14는 월요일이다.
  const workout = from("2026-12-14", every("week", [1, 3]));

  it("첫 회차를 뒤로 옮기면 새 첫 회차 앞의 회차가 모두 사라진다", () => {
    const lost = lostStartsOf(workout, from("2027-01-12", every("week", [2, 3])), today);
    expect(lost).toEqual(["2026-12-14", "2026-12-16", "2026-12-21", "2026-12-23", "2026-12-28", "2026-12-30", "2027-01-04", "2027-01-06", "2027-01-11"]);
  });

  it("반복이 끝나는 날을 지난 날로 정하면 그 뒤의 지난 회차가 사라진다", () => {
    const old = from("2025-10-06", every("week", [1]));
    expect(lostStartsOf(old, from("2025-10-06", every("week", [1], "2026-10-06")), today)).toHaveLength(11);
    expect(lostStartsOf(old, from("2025-10-06", every("week", [1], "2026-12-22")), today)).toEqual([]);
    expect(lostStartsOf(old, from("2025-10-06", every("week", [1], "2027-03-31")), today)).toEqual([]);
  });

  it("요일이나 주기를 바꾸거나 반복을 빼면 새 규칙에 없는 지난 회차만 센다", () => {
    expect(lostStartsOf(workout, from("2026-12-14", every("week", [1])), today)).toEqual(["2026-12-16"]);
    expect(lostStartsOf(workout, from("2026-12-14", every("month")), today)).toEqual(["2026-12-16", "2026-12-21"]);
    expect(lostStartsOf(workout, from("2026-12-14"), today)).toEqual(["2026-12-16", "2026-12-21"]);
  });

  it("회차가 늘거나 그대로면 비어 있다", () => {
    expect(lostStartsOf(workout, workout, today)).toEqual([]);
    expect(lostStartsOf(workout, from("2026-12-14", every("week", [1, 3, 5])), today)).toEqual([]);
    expect(lostStartsOf(workout, from("2026-12-07", every("week", [1, 3])), today)).toEqual([]);
  });

  it("아직 오지 않은 첫 회차의 날짜만 옮기는 것은 사라지는 것으로 보지 않는다", () => {
    const upcoming = from("2026-12-28", every("week", [1]));
    expect(lostStartsOf(upcoming, from("2026-12-30", every("week", [3])), today)).toEqual([]);
    expect(lostStartsOf(upcoming, from("2027-01-12", every("week", [2])), today)).toEqual(["2026-12-28", "2027-01-04", "2027-01-11"]);
    expect(lostStartsOf(from("2026-12-21", every("week", [1])), from("2026-12-22", every("week", [2])), today)).toEqual(["2026-12-21"]);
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

describe("upcomingTimeLabel", () => {
  const at = (startsOn: string, endsOn = startsOn, startTime: string | null = null, endTime: string | null = null) => ({ startsOn, endsOn, startTime, endTime });

  it("연도를 빼고, 끝나는 날이 같은 달이면 날짜만 쓴다", () => {
    expect(upcomingTimeLabel(at("2027-01-04", "2027-01-06"))).toBe("1월 4일 (월) ~ 6일 (수)");
    expect(upcomingTimeLabel(at("2027-01-04", "2027-01-06", "14:00", "18:00"))).toBe("1월 4일 (월) 오후 2:00 ~ 6일 (수) 오후 6:00");
    expect(upcomingTimeLabel(at("2026-12-30", "2027-01-02"))).toBe("12월 30일 (수) ~ 1월 2일 (토)");
  });

  it("하루 일정은 하루 종일이나 시각을 쓴다", () => {
    expect(upcomingTimeLabel(at("2027-01-05"))).toBe("1월 5일 (화) 하루 종일");
    expect(upcomingTimeLabel(at("2027-01-12", "2027-01-12", "12:00", "13:00"))).toBe("1월 12일 (화) 오후 12:00 ~ 1:00");
    expect(upcomingTimeLabel(at("2027-01-12", "2027-01-12", "12:00"))).toBe("1월 12일 (화) 오후 12:00");
  });

  it("더 먼 일정은 올해가 아닌 날에 연도를 붙인다", () => {
    expect(upcomingTimeLabel(at("2027-07-11"), "2026-12-23")).toBe("2027년 7월 11일 (일) 하루 종일");
    expect(upcomingTimeLabel(at("2027-07-31", "2027-08-02"), "2026-12-23")).toBe("2027년 7월 31일 (토) ~ 8월 2일 (월)");
    expect(upcomingTimeLabel(at("2027-07-11"), "2027-01-02")).toBe("7월 11일 (일) 하루 종일");
  });

  it("두 줄로 나누면 하루 일정은 날짜와 시각, 여러 날 일정은 ~까지와 그 뒤다", () => {
    expect(upcomingTimeLines(at("2027-01-02", "2027-01-02", "11:30", "20:30"), "2026-12-30")).toEqual(["2027년 1월 2일 (토)", "오전 11:30 ~ 오후 8:30"]);
    expect(upcomingTimeLines(at("2027-01-28"), "2026-12-30")).toEqual(["2027년 1월 28일 (목)", "하루 종일"]);
    expect(upcomingTimeLines(at("2027-01-04", "2027-01-06", "14:00", "18:00"))).toEqual(["1월 4일 (월) 오후 2:00 ~", "6일 (수) 오후 6:00"]);
  });
});

describe("dayTimeLabel", () => {
  it("하루 일정은 시각만 쓴다", () => {
    expect(dayTimeLabel({ startsOn: "2026-12-24", endsOn: "2026-12-24", startTime: null, endTime: null }, "2026-12-24")).toBe("하루 종일");
    expect(dayTimeLabel({ startsOn: "2026-12-24", endsOn: "2026-12-24", startTime: "19:00", endTime: "21:30" }, "2026-12-24")).toBe("오후 7:00 ~ 9:30");
    expect(dayTimeLabel({ startsOn: "2026-12-24", endsOn: "2026-12-24", startTime: "19:00", endTime: null }, "2026-12-24")).toBe("오후 7:00");
  });

  it("놀도감에 시각 없이 적은 본 날은 하루 종일이라고 하지 않는다", () => {
    const seen = { startsOn: "2026-12-24", endsOn: "2026-12-24", startTime: null, endTime: null, fromSeen: true };
    expect(dayTimeLabel(seen, "2026-12-24")).toBe("");
    expect(dayTimeLabel({ ...seen, startTime: "14:00" }, "2026-12-24")).toBe("오후 2:00");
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
