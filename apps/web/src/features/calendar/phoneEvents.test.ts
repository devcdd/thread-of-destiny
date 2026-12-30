import { describe, expect, it } from "vitest";
import type { INativeCalendarEvent } from "@/shared/lib/nativeApp";
import type { ISchedule } from "./api";
import { daysOfCreated, idsOfCreated, phoneEventPatch, phoneEventsOf, toEventUrl, toMovedInput, toNativeWhen, toPhoneInput, withoutMoved, type IPhoneEvent } from "./phoneEvents";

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
  id: "e1", title: "치과", location: "", startsOn: "2026-12-10", endsOn: "2026-12-10", startTime: "10:00", endTime: "11:00", calendarTitle: "개인", color: "#000000",
  isEditable: true, isRepeating: false, lengthMs: 3_600_000, ...patch,
});

describe("idsOfCreated", () => {
  const dayOff = { calendarId: "work", title: "휴무", isAllDay: true as const, startsOn: "2026-12-31", endsOn: "2026-12-31" };
  const night = { calendarId: "work", title: "야간", isAllDay: false as const, startAt: Date.parse("2027-01-02T22:00:00+09:00"), endAt: Date.parse("2027-01-03T07:00:00+09:00") };

  it("캘린더와 제목, 시작하는 때가 같은 일정의 id를 준다", () => {
    const listed: INativeCalendarEvent[] = [
      { ...base, id: "a:1", ...dayOff },
      { ...base, id: "b:2", ...night, startAt: night.startAt + 400 },
      { ...base, id: "c:3", ...dayOff, title: "회식" },
      { ...base, id: "d:4", ...dayOff, calendarId: "home" },
      { ...base, id: "e:5", ...dayOff, startsOn: "2026-12-30" },
      { ...base, id: "f:6", ...night, startAt: night.startAt + 3_600_000 },
    ];
    expect(idsOfCreated(listed, [dayOff, night])).toEqual(["a:1", "b:2"]);
  });

  it("같은 날 같은 제목이어도 종일 일정과 시간이 있는 일정은 다른 것으로 본다", () => {
    const listed: INativeCalendarEvent[] = [{ ...base, id: "a:1", title: "휴무", isAllDay: false, startAt: Date.parse("2026-12-31T00:00:00+09:00"), endAt: Date.parse("2026-12-31T01:00:00+09:00") }];
    expect(idsOfCreated(listed, [dayOff])).toEqual([]);
  });

  it("다시 읽을 기간은 추가한 일정이 시작하는 한국 날짜의 처음과 끝이다", () => {
    expect(daysOfCreated([night, dayOff])).toEqual({ from: "2026-12-31", to: "2027-01-02" });
    expect(daysOfCreated([])).toBeUndefined();
  });
});

describe("toEventUrl", () => {
  it("앞을 빼고 적은 주소에 https를 붙이고, 주소가 아니면 undefined다", () => {
    expect(toEventUrl(" example.com:8080/회의 ")).toBe("https://example.com:8080/회의");
    expect(toEventUrl("http://example.com")).toBe("http://example.com");
    expect(toEventUrl("")).toBe("");
    expect(toEventUrl("두 시 회의실")).toBeUndefined();
  });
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

  it("상대에게 보이지 않게 메모와 URL은 옮기지 않는다", () => {
    expect(JSON.stringify(toMovedInput(event({ memo: "비밀", url: "https://example.com" })))).not.toMatch(/비밀|example/);
  });

  it("장소에 적힌 회의 링크는 옮기지 않는다", () => {
    expect(toMovedInput(event({ location: "Zoom https://example.com/j/1" })).places).toEqual([]);
  });
});

describe("toNativeWhen", () => {
  const when = { startsOn: "2026-12-10", endsOn: "2026-12-10", startTime: "10:00", endTime: "11:30" };
  const at = (text: string) => Date.parse(`${text}:00+09:00`);

  it("한국 시각을 기기 시간대와 상관없는 때로 바꾼다", () => {
    expect(toNativeWhen(when, false)).toEqual({ isAllDay: false, startAt: at("2026-12-10T10:00"), endAt: at("2026-12-10T11:30") });
  });

  it("끝 시각을 비우면 하루 일정은 한 시간, 여러 날은 마지막 날이 끝날 때까지다", () => {
    expect(toNativeWhen({ ...when, endTime: "" }, false)).toMatchObject({ endAt: at("2026-12-10T11:00") });
    expect(toNativeWhen({ ...when, endsOn: "2026-12-12", endTime: "" }, false)).toMatchObject({ endAt: at("2026-12-13T00:00") });
  });

  it("종일 일정은 날짜만 보낸다", () => {
    expect(toNativeWhen(when, true)).toEqual({ isAllDay: true, startsOn: "2026-12-10", endsOn: "2026-12-10" });
  });
});

describe("phoneEventPatch", () => {
  it("손대지 않은 칸은 보내지 않는다", () => {
    const before = event({ location: "강남역" });
    expect(phoneEventPatch(before, toPhoneInput(before), false, { location: "강남역", url: "" })).toEqual({});
    expect(phoneEventPatch(before, { ...toPhoneInput(before), title: "치과 검진" }, false, { location: "", url: "" })).toEqual({ title: "치과 검진", location: "" });
  });

  it("메모와 URL은 고쳤을 때만 보내고 지우면 빈 글로 보낸다", () => {
    const before = event({ memo: "예약 번호 12", url: "zoommtg://join?id=1" });
    const kept = { location: "", url: "zoommtg://join?id=1" };
    expect(phoneEventPatch(before, toPhoneInput(before), false, kept)).toEqual({});
    expect(phoneEventPatch(before, { ...toPhoneInput(before), memo: "" }, false, { location: "", url: "example.com/a" })).toEqual({ memo: "", url: "https://example.com/a" });
  });

  it("메모와 URL을 읽지 못하는 앱에는 보내지 않는다", () => {
    expect(phoneEventPatch(event(), { ...toPhoneInput(event()), memo: "메모" }, false, { location: "", url: "example.com" })).toEqual({});
  });

  it("자정에 끝나는 일정의 시작을 옮기면 길이를 지킨다", () => {
    const late = event({ startTime: "22:00", endTime: null, lengthMs: 7_200_000 });
    const start = Date.parse("2026-12-10T20:00:00+09:00");
    expect(phoneEventPatch(late, { ...toPhoneInput(late), startTime: "20:00" }, false, { location: "", url: "" })).toEqual({ isAllDay: false, startAt: start, endAt: start + 7_200_000 });
  });

  it("종일로 바꾸면 때를 보낸다", () => {
    const before = event();
    expect(phoneEventPatch(before, { ...toPhoneInput(before), startTime: "", endTime: "" }, true, { location: "", url: "" })).toEqual({ isAllDay: true, startsOn: "2026-12-10", endsOn: "2026-12-10" });
  });
});
