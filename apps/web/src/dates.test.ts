import { describe, expect, it } from "vitest";
import { addDays, addMonths, formatDayLabel, monthGrid } from "./dates";

describe("dates", () => {
  it("달과 날짜를 넘긴다", () => {
    expect(addMonths("2026-11", 1)).toBe("2026-12");
    expect(addMonths("2026-01", -1)).toBe("2025-12");
    expect(addDays("2026-11-30", 1)).toBe("2026-12-01");
  });

  it("요일을 붙여 보여 준다", () => {
    expect(formatDayLabel("2026-11-30")).toBe("11월 30일 (월)");
  });

  it("일요일부터 시작하는 달력 칸을 만든다", () => {
    const weeks = monthGrid("2026-11");
    // 2026년 11월 1일은 일요일이고 30일까지라서 다섯 주다.
    expect(weeks).toHaveLength(5);
    expect(weeks[0]![0]).toBe("2026-11-01");
    expect(weeks[4]!.filter(Boolean)).toEqual(["2026-11-29", "2026-11-30"]);
    expect(monthGrid("2026-12")[0]!.slice(0, 2)).toEqual([null, null]);
  });
});
