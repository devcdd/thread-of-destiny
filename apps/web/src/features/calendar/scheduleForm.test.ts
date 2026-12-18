import { describe, expect, it } from "vitest";
import type { IScheduleInput } from "./api";
import { dayAfterSave, daysBetween, parseScheduleDraft, moveStartsOn, moveStartTime, PLACES_MAX, whenProblemOf, withPendingPlace, writtenPlace } from "./scheduleForm";

const form = (patch: Partial<IScheduleInput>): IScheduleInput => ({
  title: "약속",
  startsOn: "2026-12-24",
  endsOn: "2026-12-24",
  startTime: "",
  endTime: "",
  places: [],
  memo: "",
  together: true,
  remindMinutes: null,
  repeat: null,
  ...patch,
});

describe("daysBetween", () => {
  it("달과 해를 넘겨도 날수를 센다", () => {
    expect(daysBetween("2026-12-24", "2026-12-24")).toBe(0);
    expect(daysBetween("2026-12-30", "2027-01-02")).toBe(3);
    expect(daysBetween("2026-03-01", "2026-02-28")).toBe(-1);
  });
});

describe("moveStartsOn", () => {
  it("하루짜리 일정을 앞당기면 끝 날도 같이 당겨 하루짜리로 남긴다", () => {
    expect(moveStartsOn(form({}), "2026-12-23")).toEqual({ startsOn: "2026-12-23", endsOn: "2026-12-23" });
  });

  it("여러 날 일정은 길이를 지켜 끝 날을 옮긴다", () => {
    expect(moveStartsOn(form({ startsOn: "2026-12-24", endsOn: "2026-12-26" }), "2026-12-30")).toEqual({ startsOn: "2026-12-30", endsOn: "2027-01-01" });
    expect(moveStartsOn(form({ startsOn: "2026-12-24", endsOn: "2026-12-26" }), "2026-12-01")).toEqual({ startsOn: "2026-12-01", endsOn: "2026-12-03" });
  });

  it("시작 날을 지웠다가 다시 고르면 끝 날이 앞서지 않게만 맞춘다", () => {
    expect(moveStartsOn(form({ startsOn: "2026-12-24", endsOn: "2026-12-26" }), "")).toEqual({ startsOn: "" });
    expect(moveStartsOn(form({ startsOn: "", endsOn: "2026-12-26" }), "2026-12-28")).toEqual({ startsOn: "2026-12-28", endsOn: "2026-12-28" });
    expect(moveStartsOn(form({ startsOn: "", endsOn: "2026-12-26" }), "2026-12-20")).toEqual({ startsOn: "2026-12-20", endsOn: "2026-12-26" });
  });

  it("매주 반복은 첫 회차 요일을 새 요일로 바꾸고 반복 끝을 시작 뒤로 둔다", () => {
    // 2026-12-24는 목요일, 2026-12-28은 월요일이다.
    const patch = moveStartsOn(form({ repeat: { unit: "week", weekdays: [2, 4], until: "2026-12-25" } }), "2026-12-28");
    expect(patch.repeat).toEqual({ unit: "week", weekdays: [1, 2], until: "2026-12-28" });
  });
});

describe("moveStartTime", () => {
  it("하루 안의 일정은 길이를 지켜 끝 시각도 옮긴다", () => {
    expect(moveStartTime(form({ startTime: "12:00", endTime: "13:30" }), "18:00")).toEqual({ startTime: "18:00", endTime: "19:30" });
  });

  it("끝 시각이 자정을 넘기면 비운다", () => {
    expect(moveStartTime(form({ startTime: "12:00", endTime: "13:00" }), "23:30")).toEqual({ startTime: "23:30", endTime: "" });
  });
});

describe("whenProblemOf", () => {
  it("같은 날 안에서 끝 시각이 시작보다 앞서거나 같으면 막는다", () => {
    expect(whenProblemOf(form({ startTime: "19:00", endTime: "18:00" }), false)).toBeDefined();
    expect(whenProblemOf(form({ startTime: "19:00", endTime: "19:00" }), false)).toBeDefined();
    expect(whenProblemOf(form({ startTime: "19:00", endTime: "21:00" }), false)).toBeUndefined();
  });

  it("밤을 넘기는 일정과 끝 시각이 없는 일정, 종일 일정은 막지 않는다", () => {
    expect(whenProblemOf(form({ endsOn: "2026-12-25", startTime: "22:00", endTime: "02:00" }), false)).toBeUndefined();
    expect(whenProblemOf(form({ startTime: "19:00", endTime: "" }), false)).toBeUndefined();
    expect(whenProblemOf(form({ startTime: "19:00", endTime: "18:00" }), true)).toBeUndefined();
  });

  it("끝 날이 시작 날보다 앞서면 막는다", () => {
    expect(whenProblemOf(form({ endsOn: "2026-12-23" }), true)).toBeDefined();
  });
});

describe("withPendingPlace", () => {
  const picked = { label: "성수 카페", address: "서울 성동구", lat: 37.5, lng: 127.05 };

  it("검색칸에 남은 글을 글로 적은 장소로 붙인다", () => {
    expect(withPendingPlace([picked], "  성수 OO카페 ")).toEqual([picked, { label: "성수 OO카페", address: "", lat: null, lng: null }]);
  });

  it("빈 글이나 이미 글로 적은 이름, 꽉 찬 장소는 그대로 둔다", () => {
    expect(withPendingPlace([picked], "  ")).toEqual([picked]);
    expect(withPendingPlace([writtenPlace("한강")], "한강")).toHaveLength(1);
    const full = Array.from({ length: PLACES_MAX }, (_, index) => writtenPlace(`곳 ${index}`));
    expect(withPendingPlace(full, "하나 더")).toBe(full);
  });
});

describe("dayAfterSave", () => {
  it("새 일정은 저장한 시작 날로 옮긴다", () => {
    expect(dayAfterSave({ startsOn: "2027-01-10" }, { startsOn: "2027-01-10", repeat: null })).toBe("2027-01-10");
  });

  it("고친 일정은 시작 날을 바꿨을 때만 옮기고, 반복하는 일정은 보던 회차에 둔다", () => {
    expect(dayAfterSave({ id: "a", startsOn: "2026-12-24" }, { startsOn: "2026-12-24", repeat: null })).toBeUndefined();
    expect(dayAfterSave({ id: "a", startsOn: "2026-12-24" }, { startsOn: "2027-01-03", repeat: null })).toBe("2027-01-03");
    const repeat = { unit: "week" as const, weekdays: [4], until: null, startsOn: "2026-12-03", endsOn: "2026-12-03" };
    expect(dayAfterSave({ id: "a", startsOn: "2026-12-01" }, { startsOn: "2026-12-03", repeat })).toBeUndefined();
  });
});

describe("parseScheduleDraft", () => {
  it("남겨 둔 폼과 종일 여부를 되살린다", () => {
    const draft = { form: form({ title: "크리스마스 저녁", startTime: "19:00" }), isAllDay: false };
    expect(parseScheduleDraft(JSON.stringify(draft))).toEqual(draft);
  });

  it("빈 글이나 깨진 초안은 버린다", () => {
    expect(parseScheduleDraft("")).toBeUndefined();
    expect(parseScheduleDraft("{")).toBeUndefined();
    expect(parseScheduleDraft(JSON.stringify({ form: { title: "a" }, isAllDay: true }))).toBeUndefined();
  });
});
