import { describe, expect, it } from "vitest";
import { cellAspectOf, shotChoicesOf } from "./camera";

describe("shotChoicesOf", () => {
  it("찍고 나면 컷 수가 딱 차는 장수만 고르게 한다", () => {
    expect(shotChoicesOf(0)).toEqual([4, 6, 9]);
    expect(shotChoicesOf(2)).toEqual([2, 4, 7]);
    expect(shotChoicesOf(6)).toEqual([3]);
    expect(shotChoicesOf(9)).toEqual([]);
  });
});

describe("cellAspectOf", () => {
  it("배열마다 칸의 가로세로 비를 잰다", () => {
    for (const layout of ["s4", "q4", "g6", "g9"] as const) expect(cellAspectOf(layout)).toBeGreaterThan(0);
  });
});
