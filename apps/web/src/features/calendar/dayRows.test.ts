import { describe, expect, it } from "vitest";
import type { ISchedule } from "./api";
import { byCellOrder, dayRowsOf, type TDayRow } from "./dayRows";
import type { IFoodRecord } from "./foodRecords";
import type { IPhoneEvent } from "./phoneEvents";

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
  const titleOf = (row: TDayRow) => (row.kind === "food" ? row.food.name : row.kind === "phone" ? row.event.title : row.schedule.title);

  it("휴대폰 캘린더의 일정은 같은 때의 우리 일정 뒤에 놓는다", () => {
    const event = (title: string, startTime: string | null, endsOn = "2026-12-24"): IPhoneEvent => ({
      id: title, title, location: "", startsOn: "2026-12-24", endsOn, startTime, endTime: null, calendarTitle: "회사", color: "#3366ff",
      isEditable: true, isRepeating: false, lengthMs: 0,
    });
    const rows = dayRowsOf(
      [schedule("휴가"), schedule("저녁 약속", { startTime: "19:00" })],
      [food("붕어빵")],
      [event("회식", "19:00"), event("주간회의", "10:00"), event("출장", "09:00", "2026-12-25")],
    );
    expect(rows.map(titleOf)).toEqual(["휴가", "출장", "주간회의", "저녁 약속", "회식", "붕어빵"]);
  });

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
    expect(rows.map(titleOf)).toEqual([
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

describe("byCellOrder", () => {
  it("우선순위로 올린 일정을 앞에 두고, 그 안에서는 종일 일정부터 이른 시각순으로 놓는다", () => {
    const list = [
      schedule("저녁", { startTime: "19:00" }),
      schedule("병원", { startTime: "14:00", priority: true }),
      schedule("휴무"),
      schedule("면접", { startTime: "09:00", priority: true }),
    ];
    expect(list.sort(byCellOrder).map(s => s.title)).toEqual(["면접", "병원", "휴무", "저녁"]);
  });
});
