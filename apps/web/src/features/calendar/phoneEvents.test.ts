import { describe, expect, it } from "vitest";
import type { INativeCalendarEvent } from "@/shared/lib/nativeApp";
import type { ISchedule } from "./api";
import { phoneEventsOf, toMovedInput, withoutMoved, type IPhoneEvent } from "./phoneEvents";

const calendars = [{ id: "work", title: "회사", account: "Google", color: "#3366ff" }];
const december = { from: "2026-12-01", to: "2026-12-31" };
const base = { id: "e1", calendarId: "work", uid: "abc", title: "회의", location: "" };
const timed = (start: string, end: string, patch: Partial<typeof base> = {}): INativeCalendarEvent => ({
  ...base,
  ...patch,
  isAllDay: false,
  startAt: Date.parse(start),
  endAt: Date.parse(end),
});
const allDay = (startsOn: string, endsOn: string): INativeCalendarEvent => ({ ...base, isAllDay: true, startsOn, endsOn });
const only = (event: INativeCalendarEvent) => phoneEventsOf([event], calendars, december)[0];

describe("phoneEventsOf", () => {
  it("다른 시간대의 시각을 한국 날짜와 시각으로 바꾸고 캘린더 색을 붙인다", () => {
    expect(only(timed("2026-12-09T20:00:00-05:00", "2026-12-09T21:30:00-05:00"))).toMatchObject({
      startsOn: "2026-12-10", endsOn: "2026-12-10", startTime: "10:00", endTime: "11:30", calendarTitle: "회사", color: "#3366ff",
    });
  });

  it("자정에 끝나면 전날까지로 보고, 새벽에 끝나면 다음 날까지 걸친다", () => {
    expect(only(timed("2026-12-10T22:00:00+09:00", "2026-12-11T00:00:00+09:00"))).toMatchObject({ endsOn: "2026-12-10", endTime: null });
    expect(only(timed("2026-12-10T22:00:00+09:00", "2026-12-11T01:00:00+09:00"))).toMatchObject({ endsOn: "2026-12-11", endTime: "01:00" });
  });

  it("길이가 없는 일정은 끝 시각을 비운다", () => {
    expect(only(timed("2026-12-10T00:00:00+09:00", "2026-12-10T00:00:00+09:00"))).toMatchObject({ endsOn: "2026-12-10", startTime: "00:00", endTime: null });
  });

  it("종일 일정의 날짜는 그대로 둔다", () => {
    expect(only(allDay("2026-12-10", "2026-12-12"))).toMatchObject({ startsOn: "2026-12-10", endsOn: "2026-12-12", startTime: null });
  });

  it("앱이 넓혀 준 기간 밖의 일정과 우리 앱이 내보낸 일정을 뺀다", () => {
    expect(only(allDay("2026-11-29", "2026-11-30"))).toBeUndefined();
    expect(only(allDay("2026-11-30", "2026-12-01"))).toBeDefined();
    expect(only(timed("2026-12-10T10:00:00+09:00", "2026-12-10T11:00:00+09:00", { uid: "schedule-1@thread-of-destiny" }))).toBeUndefined();
  });
});

const event = (patch: Partial<IPhoneEvent> = {}): IPhoneEvent => ({
  id: "e1", title: "치과", location: "", startsOn: "2026-12-10", endsOn: "2026-12-10", startTime: "10:00", endTime: "11:00", calendarTitle: "개인", color: "#000000", ...patch,
});

describe("withoutMoved", () => {
  it("제목과 때가 같은 우리 일정이 있을 때만 뺀다", () => {
    const ours = [{ title: "치과", startsOn: "2026-12-10", startTime: "10:00" }] as ISchedule[];
    expect(withoutMoved([event()], ours)).toEqual([]);
    expect(withoutMoved([event({ startTime: "15:00" })], ours)).toHaveLength(1);
  });

  it("폼에 맞춰 줄인 긴 제목도 옮긴 것으로 본다", () => {
    const long = event({ title: "가".repeat(60) });
    const ours = [{ title: toMovedInput(long).title, startsOn: long.startsOn, startTime: long.startTime }] as ISchedule[];
    expect(withoutMoved([long], ours)).toEqual([]);
  });
});

describe("toMovedInput", () => {
  it("내 일정으로 시작하고 장소는 글로 적은 곳으로 채운다", () => {
    expect(toMovedInput(event({ location: "강남역 2번 출구" }))).toMatchObject({
      title: "치과", together: false, startTime: "10:00", places: [{ label: "강남역 2번 출구", lat: null, lng: null }],
    });
  });

  it("장소에 적힌 회의 링크는 옮기지 않는다", () => {
    expect(toMovedInput(event({ location: "Zoom https://example.com/j/1" })).places).toEqual([]);
  });
});
