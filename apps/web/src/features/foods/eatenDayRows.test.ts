import { describe, expect, it } from "vitest";
import { addEatenDayRow, eatenDayRowsOf, eatenTimesOf } from "./eatenDayRows";

const today = "2026-12-23";
const mark = (day: string) => ({ day, by: "a", at: `${day}T12:00:00Z` });
const twice = { eatenOn: "2026-12-14", eatenDays: [mark("2026-12-14"), mark("2026-10-29")] };
const daysOf = (rows: { day: string }[]) => rows.map(row => row.day);

describe("eatenDayRowsOf", () => {
  it("새 음식과 먹을 음식은 오늘 한 줄로 연다", () => {
    expect(eatenDayRowsOf(null, today)).toEqual([{ key: 0, day: today, time: "" }]);
    expect(daysOf(eatenDayRowsOf({ eatenOn: null, eatenDays: [] }, today))).toEqual([today]);
  });

  it("먹은 날을 최근 것부터 적은 사람과 함께 놓는다", () => {
    expect(eatenDayRowsOf(twice, today)).toEqual([
      { key: 0, day: "2026-12-14", time: "", mark: mark("2026-12-14") },
      { key: 1, day: "2026-10-29", time: "", mark: mark("2026-10-29") },
    ]);
    expect(daysOf(eatenDayRowsOf({ eatenOn: "2026-12-14" }, today))).toEqual(["2026-12-14"]);
  });

  it("더할 날을 주면 맨 위에 놓고, 이미 있는 날이면 그대로 둔다", () => {
    const rows = eatenDayRowsOf(twice, today, { day: "2026-12-20", time: "19:00" });
    expect(daysOf(rows)).toEqual(["2026-12-20", "2026-12-14", "2026-10-29"]);
    expect(new Set(rows.map(row => row.key)).size).toBe(3);
    expect(daysOf(eatenDayRowsOf(twice, today, { day: "2026-10-29", time: "" }))).toEqual(["2026-12-14", "2026-10-29"]);
  });
});

describe("eatenTimesOf", () => {
  it("시각을 적은 날만 보내고, 같은 날이 두 줄이면 위쪽을 따른다", () => {
    const saved = eatenDayRowsOf({ eatenOn: "2026-12-14", eatenDays: [{ ...mark("2026-12-14"), time: "19:30" }, mark("2026-10-29")] }, today);
    expect(eatenTimesOf(saved)).toEqual({ "2026-12-14": "19:30" });
    expect(eatenTimesOf([{ day: "2026-12-14", time: "12:00" }, ...saved])).toEqual({ "2026-12-14": "12:00" });
  });
});

describe("addEatenDayRow", () => {
  it("오늘을 맨 위에 더하고, 오늘이 이미 있으면 비워 둔다", () => {
    const once = addEatenDayRow(eatenDayRowsOf(twice, today), today);
    expect(daysOf(once)).toEqual([today, "2026-12-14", "2026-10-29"]);
    const again = addEatenDayRow(once, today);
    expect(daysOf(again)).toEqual(["", today, "2026-12-14", "2026-10-29"]);
    expect(new Set(again.map(row => row.key)).size).toBe(4);
  });
});
