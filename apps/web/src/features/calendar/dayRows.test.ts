import { describe, expect, it } from "vitest";
import type { ISchedule } from "./api";
import { dayRowsOf } from "./dayRows";
import type { IFoodRecord } from "./foodRecords";

const schedule = (title: string, patch: Partial<ISchedule> = {}): ISchedule => ({
  id: title,
  authorId: "me",
  title,
  startsOn: "2026-12-24",
  endsOn: "2026-12-24",
  startTime: null,
  endTime: null,
  location: "",
  places: [],
  memo: "",
  together: true,
  remindMinutes: null,
  createdAt: "",
  updatedAt: "",
  ...patch,
});

const food = (name: string, time = ""): IFoodRecord => ({ id: name, day: "2026-12-24", time, name, place: "" });

describe("dayRowsOf", () => {
  it("종일과 여러 날 일정, 시각순으로 섞은 일정과 음식, 시각을 안 적은 기록 순으로 놓는다", () => {
    const rows = dayRowsOf(
      [
        schedule("부산 여행", { endsOn: "2026-12-26", startTime: "18:00" }),
        schedule("휴가"),
        schedule("시각을 안 적은 영화", { fromSeen: true }),
        schedule("점심에 본 전시", { fromSeen: true, startTime: "14:00" }),
        schedule("저녁 약속", { startTime: "19:00" }),
      ],
      [food("붕어빵"), food("평양냉면", "12:30"), food("마라탕", "18:20")],
    );
    expect(rows.map(row => (row.kind === "food" ? row.food.name : row.schedule.title))).toEqual([
      "부산 여행",
      "휴가",
      "평양냉면",
      "점심에 본 전시",
      "마라탕",
      "저녁 약속",
      "시각을 안 적은 영화",
      "붕어빵",
    ]);
  });
});
