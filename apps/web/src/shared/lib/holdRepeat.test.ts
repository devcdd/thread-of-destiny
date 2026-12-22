import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { HOLD_MAX, holdInterval, startHoldRepeat } from "./holdRepeat";

describe("holdInterval", () => {
  it("누를수록 간격이 줄어든다", () => {
    for (let step = 1; step < 20; step += 1) expect(holdInterval(step)).toBeLessThan(holdInterval(step - 1));
  });

  it("가장 짧은 간격에서 멈춘다", () => {
    expect(holdInterval(40)).toBe(holdInterval(48));
    expect(holdInterval(48)).toBeGreaterThan(0);
  });
});

describe("startHoldRepeat", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it("끝까지 누르면 HOLD_MAX번 되풀이하고 한 번만 끝을 알린다", () => {
    const onStep = vi.fn();
    const onMax = vi.fn();
    startHoldRepeat(onStep, onMax);
    vi.runAllTimers();
    expect(onStep).toHaveBeenCalledTimes(HOLD_MAX);
    expect(onMax).toHaveBeenCalledTimes(1);
  });

  it("누르는 순간 이미 한 번 셌으면 그 한 번을 합쳐 HOLD_MAX번에서 멈춘다", () => {
    const onStep = vi.fn();
    startHoldRepeat(onStep, () => {}, 1);
    vi.runAllTimers();
    expect(onStep).toHaveBeenCalledTimes(HOLD_MAX - 1);
  });

  it("max를 주면 그 수에서 멈춘다", () => {
    const onStep = vi.fn();
    startHoldRepeat(onStep, () => {}, 1, 200);
    vi.runAllTimers();
    expect(onStep).toHaveBeenCalledTimes(199);
  });

  it("한 번에 여럿씩 올려도 모두 합쳐 max에서 멈춘다", () => {
    const amounts: number[] = [];
    const onMax = vi.fn();
    startHoldRepeat(amount => amounts.push(amount), onMax, 1, 10, step => (step < 3 ? 1 : 4));
    vi.runAllTimers();
    expect(amounts).toEqual([1, 1, 4, 3]);
    expect(onMax).toHaveBeenCalledTimes(1);
  });

  it("멈추면 더 되풀이하지 않는다", () => {
    const onStep = vi.fn();
    const stop = startHoldRepeat(onStep, () => {});
    vi.advanceTimersByTime(holdInterval(0));
    stop();
    vi.runAllTimers();
    expect(onStep).toHaveBeenCalledTimes(2);
  });
});
