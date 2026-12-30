import { describe, expect, it } from "vitest";
import { sheetRatioOf } from "./stillKiln";

describe("sheetRatioOf", () => {
  it("작은 그림은 화면 배율 그대로 굽는다", () => {
    expect(sheetRatioOf({ left: 0, top: 0, right: 200, bottom: 300 }, 2.6)).toBe(2.6);
  });

  it("넓은 그림은 한 장이 쓰는 화소를 넘지 않게 배율을 낮춘다", () => {
    const ratio = sheetRatioOf({ left: 0, top: 0, right: 1700, bottom: 200 }, 2.6);
    expect(1700 * 200 * ratio * ratio).toBeLessThanOrEqual(1_600_001);
    expect(1700 * ratio).toBeLessThanOrEqual(3600);
  });

  it("가늘고 긴 그림은 가로 화소의 상한에 맞춘다", () => {
    expect(sheetRatioOf({ left: 0, top: 0, right: 3600, bottom: 10 }, 2.6)).toBeCloseTo(1, 6);
  });

  it("넓이가 없는 그림도 배율을 준다", () => {
    expect(sheetRatioOf({ left: 5, top: 5, right: 5, bottom: 5 }, 2)).toBe(2);
  });
});
