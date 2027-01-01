import { describe, expect, it } from "vitest";
import type { IAnniversary, ISchedule, ISchedulePlace } from "./api";
import type { IFoodRecord } from "./foodRecords";
import type { IPhoneEvent } from "./phoneEvents";
import { detailsOf, findFoods, findPhoneEvents, isFoundBy, mergeFound, spotOf, type TFound } from "./scheduleSearch";

const TODAY = "2026-12-20";

const schedule = (id: string, startsOn: string, patch: Partial<ISchedule> = {}): TFound => ({
  kind: "schedule",
  schedule: { id, title: id, startsOn, endsOn: startsOn, startTime: null, endTime: null, location: "", places: [], memo: "", together: true, ...patch } as ISchedule,
});
const anniversary = (key: string, day: string): TFound => ({ kind: "anniversary", anniversary: { key, title: key, day } satisfies IAnniversary });
const phone = (id: string, startsOn: string, patch: Partial<IPhoneEvent> = {}): IPhoneEvent => ({
  id, title: "회의", location: "", startsOn, endsOn: startsOn, startTime: null, endTime: null, calendarTitle: "회사", color: "#3366ff", isEditable: true, isRepeating: false, lengthMs: 0, ...patch,
});
const food = (id: string, day: string, patch: Partial<IFoodRecord> = {}): IFoodRecord => ({ id, day, time: "", name: "마라탕", place: "", ...patch });
const place = (label: string, address = "") => ({ label, address }) as ISchedulePlace;
const idsOf = (list: TFound[]) => list.map(each => spotOf(each).id);

describe("mergeFound", () => {
  it("오늘에 걸치거나 앞으로 올 것을 가까운 날부터, 그 뒤에 지난 것을 최근 것부터 놓는다", () => {
    const fromServer = [schedule("걸친 여행", "2026-12-18", { endsOn: "2026-12-20" }), schedule("새해", "2027-01-01"), schedule("가을", "2026-10-03"), schedule("봄", "2026-04-01")];
    const fromDevice: TFound[] = [
      { kind: "phone", event: phone("어제", "2026-12-19") },
      { kind: "phone", event: phone("내일", "2026-12-21") },
      { kind: "food", food: food("여름", "2026-07-01"), times: 1 },
    ];
    expect(idsOf(mergeFound(fromServer, fromDevice, TODAY, false))).toEqual(["걸친 여행", "내일", "새해", "어제", "가을", "여름", "봄"]);
  });

  it("같은 날은 기념일, 종일 일정, 이른 시각 순이고 시각을 안 적은 음식은 맨 뒤다", () => {
    const day = "2026-12-24";
    const fromServer = [anniversary("years-3", day), schedule("종일", day), schedule("저녁", day, { startTime: "19:00" })];
    const fromDevice: TFound[] = [
      { kind: "food", food: food("간식", day), times: 1 },
      { kind: "phone", event: phone("아침", day, { startTime: "09:00" }) },
    ];
    expect(idsOf(mergeFound(fromServer, fromDevice, TODAY, false))).toEqual(["years-3", "종일", "아침", "저녁", "간식"]);
  });

  it("이어 받을 것이 남았으면 받은 데까지만 보여 준다", () => {
    const fromServer = [schedule("크리스마스", "2026-12-25"), schedule("새해", "2027-01-01")];
    const fromDevice: TFound[] = [
      { kind: "phone", event: phone("이브", "2026-12-24") },
      { kind: "phone", event: phone("2월", "2027-02-01") },
    ];
    expect(idsOf(mergeFound(fromServer, fromDevice, TODAY, true))).toEqual(["이브", "크리스마스", "새해"]);
    expect(idsOf(mergeFound(fromServer, fromDevice, TODAY, false))).toEqual(["이브", "크리스마스", "새해", "2월"]);
  });
});

describe("findPhoneEvents", () => {
  it("반복하는 일정은 가장 가까운 회차 하나로 묶고, 남은 회차가 없으면 마지막 회차를 준다", () => {
    const events = [phone("주간:1", "2026-12-14"), phone("주간:2", "2026-12-21"), phone("주간:3", "2026-12-28"), phone("끝남:1", "2026-11-01"), phone("끝남:2", "2026-11-08")];
    expect(idsOf(findPhoneEvents(events, "회의", TODAY))).toEqual(["주간:2", "끝남:2"]);
  });

  it("제목, 장소, 메모, URL에서 찾고, 메모와 URL을 못 읽는 앱에서도 찾는다", () => {
    const events = [
      phone("a:1", "2026-12-21", { title: "Zoom" }),
      phone("b:1", "2026-12-22", { location: "zoom 회의실" }),
      phone("c:1", "2026-12-23", { memo: "링크는 ZOOM" }),
      phone("d:1", "2026-12-24", { url: "https://zoom.us/j/1" }),
      phone("e:1", "2026-12-25"),
    ];
    expect(idsOf(findPhoneEvents(events, "zoom", TODAY))).toEqual(["a:1", "b:1", "c:1", "d:1"]);
  });
});

describe("findFoods", () => {
  it("여러 번 먹은 음식은 가장 최근에 먹은 날로 묶고 몇 번 먹었는지 센다", () => {
    const foods = [food("m", "2026-10-01"), food("m", "2026-12-01"), food("m", "2026-11-01"), food("p", "2026-12-10", { name: "피자", place: "마라탕 골목" }), food("x", "2026-12-15", { name: "초밥" })];
    const found = findFoods(foods, "마라탕", TODAY);
    expect(found.map(each => each.kind === "food" && [each.food.id, each.food.day, each.times])).toEqual([["p", "2026-12-10", 1], ["m", "2026-12-01", 3]]);
  });
});

describe("detailsOf", () => {
  it("찾은 말이 있는 장소와 메모만 준다", () => {
    const trip = schedule("강릉 여행", "2027-01-10", {
      location: "속초 중앙시장, 안목해변",
      places: [place("속초 중앙시장", "강원 속초시"), place("안목해변", "강원 강릉시 창해로")],
      memo: "KTX 9시 출발\n\n안목에서 커피",
    });
    expect(detailsOf(trip, "안목")).toEqual([
      { label: "장소", text: "안목해변" },
      { label: "메모", text: "KTX 9시 출발 안목에서 커피" },
    ]);
    expect(detailsOf(trip, "창해로")).toEqual([{ label: "장소", text: "안목해변, 강원 강릉시 창해로" }]);
    expect(detailsOf(trip, "여행")).toEqual([]);
    expect(isFoundBy(trip, "여행")).toBe(true);
    expect(isFoundBy(trip, "부산")).toBe(false);
  });
});
