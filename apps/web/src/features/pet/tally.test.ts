import { describe, expect, it } from "vitest";
import { tallyAt } from "./tally";

describe("tallyAt", () => {
  it("처음 수에서 시작해 마지막 수에서 정확히 멈춘다", () => {
    expect(tallyAt(190_731, 189_431, 0)).toBe(190_731);
    expect(tallyAt(190_731, 189_431, 1)).toBe(189_431);
    expect(tallyAt(190_731, 189_431, 1.4)).toBe(189_431);
  });

  it("받으면 올라가기만 하고 쓰면 내려가기만 한다", () => {
    const steps = Array.from({ length: 21 }, (_, i) => i / 20);
    const up = steps.map(step => tallyAt(100, 600, step));
    const down = steps.map(step => tallyAt(600, 100, step));
    expect(up).toEqual([...up].sort((a, b) => a - b));
    expect(down).toEqual([...down].sort((a, b) => b - a));
  });
});
