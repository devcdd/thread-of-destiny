import { describe, expect, it } from "vitest";
import type { IScheduleInput } from "./api";
import {
  allDayRemindMinutes,
  allDayRemindOf,
  canStopRepeat,
  dayAfterSave,
  daysBetween,
  defaultUntilOf,
  parseScheduleDraft,
  moveStartsOn,
  defaultClocksOf,
  defaultRemindOf,
  moveStartTime,
  PLACES_MAX,
  stoppedToday,
  whenProblemOf,
  withPendingPlace,
  writtenPlace,
} from "./scheduleForm";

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
    expect(moveStartTime(form({ startTime: "12:00", endTime: "13:30" }), "18:00").patch).toEqual({ startTime: "18:00", endTime: "19:30" });
  });

  it("끝 시각이 자정을 넘기면 비우고, 시작을 되돌리면 원래 길이로 다시 채운다", () => {
    const late = moveStartTime(form({ startTime: "12:00", endTime: "13:30" }), "23:30");
    expect(late.patch).toEqual({ startTime: "23:30", endTime: "" });
    const later = moveStartTime(form(late.patch), "23:45", late.lostMinutes);
    expect(later.patch).toEqual({ startTime: "23:45", endTime: "" });
    expect(moveStartTime(form(later.patch), "19:00", later.lostMinutes)).toEqual({ patch: { startTime: "19:00", endTime: "20:30" } });
  });

  it("끝 시각을 일부러 비운 일정은 시작을 옮겨도 채우지 않는다", () => {
    expect(moveStartTime(form({ startTime: "23:30", endTime: "" }), "19:00")).toEqual({ patch: { startTime: "19:00" } });
  });
});

describe("defaultClocksOf", () => {
  const now = { today: "2026-12-23", clock: "15:20" };

  it("오늘이면 다음 정시부터, 다른 날이면 저녁 7시부터 한 시간이다", () => {
    expect(defaultClocksOf("2026-12-23", now)).toEqual({ startTime: "16:00", endTime: "17:00" });
    expect(defaultClocksOf("2026-12-26", now)).toEqual({ startTime: "19:00", endTime: "20:00" });
  });

  it("오늘 밤 10시가 넘었으면 밤 11시로 두고 끝 시각은 비운다", () => {
    expect(defaultClocksOf("2026-12-23", { ...now, clock: "22:10" })).toEqual({ startTime: "23:00", endTime: "" });
    expect(defaultClocksOf("2026-12-23", { ...now, clock: "23:40" })).toEqual({ startTime: "23:00", endTime: "" });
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

describe("allDayRemindOf", () => {
  it("그날이나 하루 전의 시각과 remindMinutes를 서로 바꾼다", () => {
    for (const [minutes, isDayBefore, clock] of [
      [0, false, "00:00"],
      [-540, false, "09:00"],
      [-1439, false, "23:59"],
      [1440, true, "00:00"],
      [900, true, "09:00"],
      [1, true, "23:59"],
    ] as const) {
      expect(allDayRemindOf(minutes)).toEqual({ isDayBefore, clock });
      expect(allDayRemindMinutes({ isDayBefore, clock })).toBe(minutes);
    }
  });
});

describe("defaultRemindOf", () => {
  const now = Date.parse("2026-12-24T17:30:00+09:00");
  const when = { startsOn: "2026-12-24", startTime: "19:00", repeat: null };

  it("시각이 있으면 한 시간 전, 종일이면 그날 아침 9시다", () => {
    expect(defaultRemindOf(when, false, now)).toBe(60);
    expect(defaultRemindOf(when, true, now)).toBe(-540);
  });

  it("한 시간 전이 이미 지났으면 정각으로 둔다", () => {
    expect(defaultRemindOf({ ...when, startTime: "18:20" }, false, now)).toBe(0);
  });

  it("반복하는 일정은 첫 회차가 지났어도 다음 회차가 있어서 한 시간 전이다", () => {
    expect(defaultRemindOf({ ...when, startsOn: "2026-11-02", repeat: { unit: "week", weekdays: [1], until: null } }, false, now)).toBe(60);
  });
});

describe("defaultUntilOf", () => {
  const today = "2026-12-23";

  it("이어 온 반복은 연 회차와 오늘 가운데 늦은 날로 채워서 지난 회차가 남는다", () => {
    expect(defaultUntilOf({ startsOn: "2025-10-06", openedOn: "2026-11-02", today })).toBe(today);
    expect(defaultUntilOf({ startsOn: "2025-10-06", openedOn: "2027-01-11", today })).toBe("2027-01-11");
    expect(defaultUntilOf({ startsOn: "2027-02-01", openedOn: "2027-01-11", today })).toBe("2027-02-01");
  });

  it("새로 반복하는 일정은 한 해 뒤로 채우고, 지난 날에 시작해도 오늘보다 앞서지 않는다", () => {
    expect(defaultUntilOf({ startsOn: "2026-12-28", today })).toBe("2027-12-28");
    expect(defaultUntilOf({ startsOn: "2025-10-06", today })).toBe(today);
  });
});

describe("반복 그만두기", () => {
  const today = "2026-12-23";

  it("지난 회차가 있고 아직 끝나지 않은 반복만 그만둘 수 있다", () => {
    expect(canStopRepeat({ startsOn: "2026-12-14", until: null }, today)).toBe(true);
    expect(canStopRepeat({ startsOn: "2026-12-14", until: today }, today)).toBe(true);
    expect(canStopRepeat({ startsOn: today, until: null }, today)).toBe(false);
    expect(canStopRepeat({ startsOn: "2026-12-14", until: "2026-12-22" }, today)).toBe(false);
  });

  it("반복이 끝나는 날만 어제로 바꾼다", () => {
    const weekly = form({ startsOn: "2026-12-14", repeat: { unit: "week", weekdays: [1, 3], until: null } });
    expect(stoppedToday(weekly, today)).toEqual({ ...weekly, repeat: { unit: "week", weekdays: [1, 3], until: "2026-12-22" } });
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

  it("고치기 시작한 때의 값도 되살리고, 없는 예전 초안은 그대로 읽는다", () => {
    const base = { ...form({ title: "저녁" }), updatedAt: "2026-12-23T01:00:00Z" };
    const draft = { form: form({ title: "크리스마스 저녁" }), isAllDay: true, base };
    expect(parseScheduleDraft(JSON.stringify(draft))).toEqual(draft);
    expect(parseScheduleDraft(JSON.stringify({ ...draft, base: undefined }))?.base).toBeUndefined();
  });

  it("빈 글이나 깨진 초안은 버린다", () => {
    expect(parseScheduleDraft("")).toBeUndefined();
    expect(parseScheduleDraft("{")).toBeUndefined();
    expect(parseScheduleDraft(JSON.stringify({ form: { title: "a" }, isAllDay: true }))).toBeUndefined();
  });
});
