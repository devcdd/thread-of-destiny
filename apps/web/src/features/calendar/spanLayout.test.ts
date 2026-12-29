import { describe, expect, it } from "vitest";
import type { IAnniversary, ISchedule } from "./api";
import type { IPhoneEvent } from "./phoneEvents";
import { addPhoneSpans, byCellPriority, dayTitlesOf, fillCell, layoutWeek, type ISpanSlot } from "./spanLayout";

const schedule = (id: string, startsOn: string, endsOn: string, startTime: string | null = null): ISchedule => ({
  id,
  authorId: "me",
  title: id,
  startsOn,
  endsOn,
  startTime,
  endTime: startTime ? "01:00" : null,
  location: "",
  places: [],
  memo: "",
  together: false,
  remindMinutes: null,
  createdAt: "",
  updatedAt: "",
});

// 2026년 12월 첫 주. 11월 29일과 30일은 앞 달이라 비어 있다.
const week = [null, null, "2026-12-01", "2026-12-02", "2026-12-03", "2026-12-04", "2026-12-05"];

describe("layoutWeek", () => {
  it("밤 11시에 시작해 다음 날 새벽에 끝나는 일정을 두 칸에 이어 놓는다", () => {
    const night = schedule("night", "2026-12-02", "2026-12-03", "23:00");
    const lanes = layoutWeek(week, [night]);
    expect(lanes.get("2026-12-02")?.[0]).toMatchObject({ index: 0, length: 2, joinsPrev: false, joinsNext: true });
    expect(lanes.get("2026-12-03")?.[0]).toMatchObject({ index: 1, joinsPrev: true, joinsNext: false });
  });

  it("하루짜리 일정은 막대로 놓지 않는다", () => {
    const lanes = layoutWeek(week, [schedule("one", "2026-12-02", "2026-12-02")]);
    expect(lanes.size).toBe(0);
  });

  it("앞 달에서 이어지는 일정은 이 주의 첫 날짜부터 그린다", () => {
    const lanes = layoutWeek(week, [schedule("trip", "2026-11-28", "2026-12-02")]);
    expect(lanes.get("2026-12-01")?.[0]).toMatchObject({ index: 0, length: 2 });
  });

  it("겹치는 일정은 다른 줄에 놓고, 겹치지 않으면 위 줄을 다시 쓴다", () => {
    const long = schedule("long", "2026-12-01", "2026-12-04");
    const overlap = schedule("overlap", "2026-12-03", "2026-12-05");
    const after = schedule("after", "2026-12-05", "2026-12-06");
    const lanes = layoutWeek(week, [overlap, after, long]);
    expect(lanes.get("2026-12-03")?.map(slot => slot?.schedule.id)).toEqual(["long", "overlap"]);
    expect(lanes.get("2026-12-05")?.map(slot => slot?.schedule.id)).toEqual(["after", "overlap"]);
  });
});

describe("addPhoneSpans", () => {
  const phone = (id: string, startsOn: string, endsOn: string) => ({ id, title: id, startsOn, endsOn }) as IPhoneEvent;
  const place = (ours: ISchedule[], events: IPhoneEvent[], labels: Record<string, number> = {}) =>
    addPhoneSpans(week, layoutWeek(week, ours), events, day => labels[day] ?? 0, 2);
  const at = (lanes: ReturnType<typeof place>, day: string) =>
    Array.from(lanes.get(day) ?? [], slot => (!slot ? null : "event" in slot ? `${slot.event.id} ${slot.index + 1}/${slot.length}` : slot.schedule.id));

  it("여러 날 폰 일정을 한 막대로 잇고, 하루짜리는 놓지 않는다", () => {
    const lanes = place([], [phone("trip", "2026-12-02", "2026-12-04"), phone("one", "2026-12-02", "2026-12-02")]);
    expect(["2026-12-02", "2026-12-03", "2026-12-04"].map(day => at(lanes, day))).toEqual([["trip 1/3"], ["trip 2/3"], ["trip 3/3"]]);
  });

  it("먼저 시작한 폰 일정이 있어도 우리 막대가 윗줄을 지킨다", () => {
    const lanes = place([schedule("ours", "2026-12-03", "2026-12-04")], [phone("trip", "2026-12-01", "2026-12-04")]);
    expect(at(lanes, "2026-12-01")).toEqual([null, "trip 1/4"]);
    expect(at(lanes, "2026-12-03")).toEqual(["ours", "trip 3/4"]);
  });

  it("하루짜리 우리 일정이 있는 날에 맞춰 막대 전체를 아랫줄로 내린다", () => {
    const lanes = place([], [phone("trip", "2026-12-01", "2026-12-03")], { "2026-12-02": 1 });
    expect(["2026-12-01", "2026-12-02", "2026-12-03"].map(day => at(lanes, day)[1])).toEqual(["trip 1/3", "trip 2/3", "trip 3/3"]);
  });

  it("우리 일정으로 꽉 찬 날만 +n으로 보내고 앞뒤는 따로 잇는다", () => {
    const lanes = place([], [phone("trip", "2026-12-01", "2026-12-05")], { "2026-12-03": 2 });
    expect(at(lanes, "2026-12-02")).toEqual(["trip 2/2"]);
    expect(at(lanes, "2026-12-03")).toEqual([null, null, "trip 1/1"]);
    expect(at(lanes, "2026-12-04")).toEqual(["trip 1/2"]);
    const labels: { key: string; optional?: boolean }[] = [{ key: "dinner" }, { key: "lunch" }];
    const full = fillCell(lanes.get("2026-12-03") ?? [], labels, 2);
    expect(full).toEqual({ visible: labels, hiddenCount: 1 });
  });
});

describe("byCellPriority", () => {
  const day = "2026-12-02";
  const repeat = { unit: "week" as const, weekdays: [3], until: null, startsOn: day, endsOn: day };

  it("한 번뿐인 일정을 반복하는 일정보다, 함께하는 일정을 혼자 일정보다 앞에 둔다", () => {
    const list = [
      { ...schedule("pilates", day, day, "07:00"), repeat },
      { ...schedule("date-night", day, day, "09:00"), repeat, together: true },
      schedule("dentist", day, day, "10:00"),
      { ...schedule("dinner", day, day, "19:00"), together: true },
    ];
    expect(list.sort(byCellPriority).map(s => s.id)).toEqual(["dinner", "dentist", "date-night", "pilates"]);
  });

  it("중요한 정도가 같으면 받은 시간순을 지킨다", () => {
    const list = [schedule("morning", day, day, "09:00"), schedule("noon", day, day, "12:00"), schedule("night", day, day, "21:00")];
    expect(list.sort(byCellPriority).map(s => s.id)).toEqual(["morning", "noon", "night"]);
  });
});

describe("dayTitlesOf", () => {
  it("기념일, 함께하는 일정, 혼자 일정, 반복하는 일정 순서로 그날 걸친 것만 준다", () => {
    const schedules = [
      { ...schedule("pilates", "2026-12-02", "2026-12-02"), repeat: { unit: "week" as const, weekdays: [3], until: null, startsOn: "2026-11-04", endsOn: "2026-11-04" } },
      schedule("business-trip", "2026-12-01", "2026-12-03"),
      { ...schedule("dinner", "2026-12-02", "2026-12-02"), together: true },
      schedule("dentist", "2026-12-04", "2026-12-04"),
    ];
    const anniversaries = [
      { key: "days-100", day: "2026-12-02", title: "100일" },
      { key: "year-1", day: "2026-12-05", title: "1주년" },
    ] as IAnniversary[];
    expect(dayTitlesOf({ schedules, anniversaries }, "2026-12-02")).toEqual(["100일", "dinner", "business-trip", "pilates"]);
    expect(dayTitlesOf({ schedules, anniversaries }, "2026-12-06")).toEqual([]);
  });
});

describe("fillCell", () => {
  const bar = (id: string): ISpanSlot => ({ schedule: schedule(id, "2026-12-01", "2026-12-03"), index: 0, length: 3, joinsPrev: false, joinsNext: true });
  const label = (key: string, optional = false) => ({ key, optional });

  it("크리스마스에 여행 막대가 걸쳐도 저녁 약속을 공휴일보다 먼저 넣고, 밀려난 공휴일은 +n에 세지 않는다", () => {
    const trip = bar("trip");
    const { visible, hiddenCount } = fillCell([trip], [label("dinner"), label("christmas", true)], 2);
    expect(visible).toEqual([trip, label("dinner")]);
    expect(hiddenCount).toBe(0);
  });

  it("막대가 없는 줄은 이름표로 채우고, 채울 것이 없으면 줄만 비워 둔다", () => {
    const lower = bar("lower");
    expect(fillCell([undefined, lower], [label("dinner")], 2).visible).toEqual([label("dinner"), lower]);
    expect(fillCell([undefined, lower], [], 2).visible).toEqual([null, lower]);
  });

  it("넘친 막대와 일정만 +n으로 센다", () => {
    const { visible, hiddenCount } = fillCell([bar("a"), bar("b")], [label("dinner"), label("lunch"), label("parents-day", true)], 1);
    expect(visible).toHaveLength(1);
    expect(hiddenCount).toBe(3);
  });
});
