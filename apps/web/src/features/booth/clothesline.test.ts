import { describe, expect, it } from "vitest";
import { moveItem, nearestPeg, PEGS, PEG_WIDTH, pegTopOf } from "./clothesline";

describe("moveItem", () => {
  it("뺀 자리를 당겨 채우고 새 자리에 끼운다", () => {
    expect(moveItem(["a", "b", "c", "d"], 0, 2)).toEqual(["b", "c", "a", "d"]);
    expect(moveItem(["a", "b", "c", "d"], 3, 1)).toEqual(["a", "d", "b", "c"]);
  });

  it("같은 자리나 범위 밖이면 그대로 둔다", () => {
    const list = ["a", "b"];
    expect(moveItem(list, 1, 1)).toEqual(list);
    expect(moveItem(list, 0, 5)).toEqual(list);
    expect(moveItem(list, -1, 0)).toEqual(list);
  });
});

describe("nearestPeg", () => {
  it("가운데가 가장 가까운 집게를 고른다", () => {
    expect(nearestPeg(PEGS[2]! + PEG_WIDTH / 2, 9)).toBe(2);
    expect(nearestPeg(PEGS[5]! + 1, 9)).toBe(5);
  });

  it("사진이 걸린 집게 밖으로는 가지 않는다", () => {
    expect(nearestPeg(95, 4)).toBe(3);
    expect(nearestPeg(-10, 4)).toBe(0);
  });
});

describe("pegTopOf", () => {
  it("줄 가운데 집게가 양 끝보다 아래에 걸린다", () => {
    expect(pegTopOf(4)).toBeGreaterThan(pegTopOf(0));
    expect(pegTopOf(4)).toBeGreaterThan(pegTopOf(8));
  });
});
