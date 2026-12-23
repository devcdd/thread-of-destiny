import { describe, expect, it } from "vitest";
import type { IFoodItem } from "@/features/foods/api";
import { foodRecordsOf } from "./foodRecords";

const food = (name: string, days: string[], place: IFoodItem["place"] = null): IFoodItem => ({
  id: name,
  authorId: "a",
  name,
  memo: "",
  createdAt: "2026-12-01T00:00:00Z",
  eatenOn: days[0] ?? null,
  eatenDays: days.map(day => ({ day, by: null, at: null })),
  photo: null,
  categories: [],
  place,
});

describe("foodRecordsOf", () => {
  it("먹은 날마다 장소와 함께 나오고, 먹을 음식은 나오지 않는다", () => {
    const records = foodRecordsOf([food("마라탕", ["2026-12-20", "2026-12-03"], { label: "라화방", address: "", lat: 37.5, lng: 127.1 }), food("초밥", [])]);
    expect(records.map(({ name, day, place }) => [name, day, place])).toEqual([
      ["마라탕", "2026-12-20", "라화방"],
      ["마라탕", "2026-12-03", "라화방"],
    ]);
  });

  it("시각을 안 적은 음식을 앞에 두고 이른 시각부터 놓는다", () => {
    const at = (name: string, time: string | null) => ({ ...food(name, []), eatenDays: [{ day: "2026-12-20", time, by: null, at: null }] });
    expect(foodRecordsOf([at("초밥", "19:30"), at("마라탕", null), at("붕어빵", "15:00")]).map(({ name, time }) => [name, time])).toEqual([
      ["마라탕", ""],
      ["붕어빵", "15:00"],
      ["초밥", "19:30"],
    ]);
  });
});
