import { describe, expect, it } from "vitest";
import { dropIndexOf, moveItem, shiftOf, sortByKeys } from "./reorder";

describe("moveItem", () => {
  it("앞뒤로 옮긴다", () => {
    expect(moveItem(["a", "b", "c", "d"], 0, 2)).toEqual(["b", "c", "a", "d"]);
    expect(moveItem(["a", "b", "c", "d"], 3, 1)).toEqual(["a", "d", "b", "c"]);
  });
});

describe("sortByKeys", () => {
  it("차례에 없는 것은 원래 차례대로 뒤에 둔다", () => {
    const items = ["a", "b", "c", "d"].map(key => ({ key }));
    expect(sortByKeys(items, ["c", "gone", "a"]).map(({ key }) => key)).toEqual(["c", "a", "b", "d"]);
    expect(sortByKeys(items, [])).toEqual(items);
  });
});

describe("dropIndexOf", () => {
  it("반 칸을 넘기면 다음 자리로 가고 양 끝을 넘지 않는다", () => {
    expect(dropIndexOf(1, 30, 72, 4)).toBe(1);
    expect(dropIndexOf(1, 40, 72, 4)).toBe(2);
    expect(dropIndexOf(1, -500, 72, 4)).toBe(0);
    expect(dropIndexOf(1, 500, 72, 4)).toBe(3);
  });
});

it("사이에 낀 칸만 비켜 선다", () => {
  expect([0, 1, 2, 3].map(index => shiftOf(index, 0, 2))).toEqual([0, -1, -1, 0]);
  expect([0, 1, 2, 3].map(index => shiftOf(index, 3, 1))).toEqual([0, 1, 1, 0]);
});
