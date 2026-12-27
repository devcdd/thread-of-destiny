import { describe, expect, it } from "vitest";
import { countNoteOf, countOf, fillCells, firstLayoutOf, nextStopOf, otherLayoutsOf, reachOf } from "./layouts";

describe("컷 수", () => {
  it("담은 장수로 만들 수 있는 가장 큰 컷 수를 고른다", () => {
    expect([3, 4, 5, 6, 8, 9].map(reachOf)).toEqual([0, 4, 4, 6, 6, 9]);
  });

  it("다음 컷 수까지 몇 장이 남았는지 알려 준다", () => {
    expect([0, 4, 6, 8, 9].map(nextStopOf)).toEqual([4, 6, 9, 9, undefined]);
  });

  it("배열의 칸 수를 센다", () => {
    expect([countOf("s4"), countOf("q4"), countOf("g6"), countOf("g9")]).toEqual([4, 4, 6, 9]);
    expect(firstLayoutOf(6)).toBe("g6");
  });

  it("컷 수 아래 말은 남는 장수와 모자란 장수를 센다", () => {
    expect(countNoteOf(4, 4)).toBe("딱 맞아요");
    expect(countNoteOf(4, 7)).toBe("3장 남아요");
    expect(countNoteOf(9, 7)).toBe("2장 더 필요해요");
  });
});

describe("fillCells", () => {
  it("담은 순서대로 채우고 모자란 칸은 비운다", () => {
    expect(fillCells("g6", ["a", "b", "c", "d"])).toEqual(["a", "b", "c", "d", null, null]);
    expect(fillCells("s4", ["a", "b", "c", "d", "e"])).toEqual(["a", "b", "c", "d"]);
  });
});

describe("otherLayoutsOf", () => {
  it("지금 배열과 칸이 모자란 배열은 뺀다", () => {
    expect(otherLayoutsOf("s4", 6).map(choice => choice.id)).toEqual(["q4", "g6"]);
    expect(otherLayoutsOf("g9", 9).map(choice => choice.id)).toEqual(["s4", "q4", "g6"]);
  });
});
