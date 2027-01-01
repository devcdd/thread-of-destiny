import { expect, it } from "vitest";
import { frameGapOf } from "./framePace";

/** 60Hz 화면에서 1초에 그리는 수 */
const drawsPerSecond = (state: Parameters<typeof frameGapOf>[0]) => {
  let last = 0;
  let draws = 0;
  for (let i = 1; i <= 60; i++) {
    const now = (i * 1000) / 60;
    if (now - last < frameGapOf(state)) continue;
    last = now;
    draws += 1;
  }
  return draws;
};

it("창이 덮은 동안에는 덜 그리고, 걷히면 바로 원래대로 그린다", () => {
  expect(drawsPerSecond({ isQuick: false, isBehind: false, isBaking: false })).toBe(30);
  expect(drawsPerSecond({ isQuick: false, isBehind: true, isBaking: false })).toBe(12);
  expect(drawsPerSecond({ isQuick: true, isBehind: false, isBaking: false })).toBe(60);
  expect(drawsPerSecond({ isQuick: true, isBehind: true, isBaking: false })).toBe(30);
});

it("굽는 것이 남아 있으면 창이 떠 있어도 늦추지 않는다", () => {
  expect(drawsPerSecond({ isQuick: true, isBehind: true, isBaking: true })).toBe(60);
});
