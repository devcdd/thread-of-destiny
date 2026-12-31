import { describe, expect, it } from "vitest";
import { ease, easeBack, easeIn, easeOut, pulse, track } from "./timing";

describe("timing", () => {
  it("완급은 0에서 0이고 1에서 1이다", () => {
    for (const easing of [ease, easeIn, easeOut, easeBack]) {
      expect(easing(0)).toBeCloseTo(0);
      expect(easing(1)).toBeCloseTo(1);
    }
  });

  it("easeIn은 늦게 떠나고 easeOut은 일찍 닿고 easeBack은 지나쳤다 돌아온다", () => {
    expect(easeIn(0.5)).toBeLessThan(0.2);
    expect(easeOut(0.5)).toBeGreaterThan(0.8);
    expect(Math.max(...[0.6, 0.7, 0.8, 0.9].map(easeBack))).toBeGreaterThan(1.04);
  });

  it("track은 적은 때에 적은 값을 지나고, 처음 전과 마지막 뒤에는 끝의 값에 머문다", () => {
    const keys = [[0.2, 0], [0.5, 1, easeOut], [1, 1], [1.4, -2]] as const;
    expect(track(0, keys)).toBe(0);
    expect(track(0.2, keys)).toBe(0);
    expect(track(0.5, keys)).toBeCloseTo(1);
    expect(track(0.8, keys)).toBe(1);
    expect(track(1.4, keys)).toBe(-2);
    expect(track(9, keys)).toBe(-2);
  });

  it("track은 구간마다 그 구간의 완급으로 간다", () => {
    const keys = [[0, 0], [1, 10, easeOut], [2, 0, easeIn]] as const;
    expect(track(0.5, keys)).toBeCloseTo(10 * easeOut(0.5));
    expect(track(1.5, keys)).toBeCloseTo(10 - 10 * easeIn(0.5));
    expect(track(0.5, [[0, 0], [1, 10]])).toBeCloseTo(5);
  });

  it("pulse는 한 번 올라왔다 내려가고 밖에서는 0이다", () => {
    expect(pulse(0.9, 1, 0.6)).toBe(0);
    expect(pulse(1.3, 1, 0.6)).toBeCloseTo(1);
    expect(pulse(1.15, 1, 0.6)).toBeCloseTo(0.5);
    expect(pulse(1.7, 1, 0.6)).toBeCloseTo(0);
  });
});
