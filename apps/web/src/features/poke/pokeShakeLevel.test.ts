import { describe, expect, it } from "vitest";
import { shakeOf } from "./pokeShakeLevel";

describe("shakeOf", () => {
  it.each([
    [1, 300, 4],
    [2, 500, 5],
    [5, 500, 5],
    [6, 800, 6],
    [19, 800, 6],
    [20, 1200, 7],
    [49, 1200, 7],
    [50, 1600, 8],
    [99, 1600, 8],
    [100, 2000, 9],
    [149, 2000, 9],
    [150, 2500, 10.5],
    [199, 2500, 10.5],
    [200, 3000, 12],
    [499, 3000, 12],
  ])("%i번 찌르면 %ims 동안 %ipx 흔든다", (pokes, ms, amp) => {
    expect(shakeOf(pokes)).toEqual({ ms, amp, maxVibration: false });
  });

  it.each([
    [500, 3500, 15],
    [999, 3500, 15],
    [1000, 5000, 22],
  ])("슈퍼 찌르기로 %i번 찌르면 %ims 동안 %ipx 흔들고 진동은 가장 세게 울린다", (pokes, ms, amp) => {
    expect(shakeOf(pokes)).toEqual({ ms, amp, maxVibration: true });
  });
});
