import { describe, expect, it } from "vitest";
import { holdInterval } from "./holdRepeat";

describe("holdInterval", () => {
  it("누를수록 간격이 줄어든다", () => {
    for (let step = 1; step < 20; step += 1) expect(holdInterval(step)).toBeLessThan(holdInterval(step - 1));
  });

  it("가장 짧은 간격에서 멈춘다", () => {
    expect(holdInterval(40)).toBe(holdInterval(48));
    expect(holdInterval(48)).toBeGreaterThan(0);
  });
});
