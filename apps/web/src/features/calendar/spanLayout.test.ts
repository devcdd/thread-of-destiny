import { describe, expect, it } from "vitest";
import type { ISchedule } from "./api";
import { layoutWeek } from "./spanLayout";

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
    const { lanes } = layoutWeek(week, [night], new Set());
    expect(lanes.get("2026-12-02")?.[0]).toMatchObject({ isHead: true, length: 2, joinsPrev: false, joinsNext: true });
    expect(lanes.get("2026-12-03")?.[0]).toMatchObject({ isHead: false, joinsPrev: true, joinsNext: false });
  });

  it("하루짜리 일정은 막대로 놓지 않는다", () => {
    const { lanes } = layoutWeek(week, [schedule("one", "2026-12-02", "2026-12-02")], new Set());
    expect(lanes.size).toBe(0);
  });

  it("앞 달에서 이어지는 일정은 이 주의 첫 날짜부터 그린다", () => {
    const { lanes } = layoutWeek(week, [schedule("trip", "2026-11-28", "2026-12-02")], new Set());
    expect(lanes.get("2026-12-01")?.[0]).toMatchObject({ isHead: true, length: 2 });
  });

  it("겹치는 일정은 다른 줄에 놓고, 겹치지 않으면 위 줄을 다시 쓴다", () => {
    const long = schedule("long", "2026-12-01", "2026-12-04");
    const overlap = schedule("overlap", "2026-12-03", "2026-12-05");
    const after = schedule("after", "2026-12-05", "2026-12-06");
    const { lanes } = layoutWeek(week, [overlap, after, long], new Set());
    expect(lanes.get("2026-12-03")?.map(slot => slot?.schedule.id)).toEqual(["long", "overlap"]);
    expect(lanes.get("2026-12-05")?.map(slot => slot?.schedule.id)).toEqual(["after", "overlap"]);
  });

  it("막대가 지나는 칸은 선물 줄 자리를 함께 두고, 이어진 막대를 따라 번진다", () => {
    const first = schedule("first", "2026-12-01", "2026-12-02");
    const second = schedule("second", "2026-12-02", "2026-12-04");
    const { giftRowDays } = layoutWeek(week, [first, second], new Set(["2026-12-01"]));
    expect([...giftRowDays].sort()).toEqual(["2026-12-01", "2026-12-02", "2026-12-03", "2026-12-04"]);
  });
});
