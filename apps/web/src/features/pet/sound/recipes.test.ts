import { describe, expect, it } from "vitest";
import { renderSound, SOUNDS } from "./recipes";

const RATE = 48_000;
const peakOf = (wave: Float32Array) => wave.reduce((max, value) => Math.max(max, Math.abs(value)), 0);

describe("renderSound", () => {
  it.each(SOUNDS)("%s는 짧고 작다", sound => {
    const wave = renderSound(sound, RATE);
    expect(wave.length / RATE).toBeLessThanOrEqual(1.2);
    expect(peakOf(wave)).toBeGreaterThan(0.05);
    expect(peakOf(wave)).toBeLessThanOrEqual(0.171);
    expect(wave.every(Number.isFinite)).toBe(true);
  });

  it.each(SOUNDS)("%s는 틱 소리가 나지 않게 0에서 시작해 0에서 끝난다", sound => {
    const wave = renderSound(sound, RATE);
    expect(Math.abs(wave[0]!)).toBeLessThan(0.002);
    expect(Math.abs(wave.at(-1)!)).toBeLessThan(0.002);
  });

  it.each(["tap", "pop", "speak", "clack", "flip"] as const)("자주 나는 %s는 더 짧고 더 작다", sound => {
    const wave = renderSound(sound, RATE);
    expect(wave.length / RATE).toBeLessThanOrEqual(0.12);
    expect(peakOf(wave)).toBeLessThanOrEqual(0.101);
  });

  it.each(["eat", "rustle"] as const)("잡음이 든 %s도 만들 때마다 같다", sound => {
    expect(renderSound(sound, RATE)).toEqual(renderSound(sound, RATE));
  });

  it("샘플레이트가 달라도 길이와 음량이 같다", () => {
    const [low, high] = [renderSound("levelUp", 44_100), renderSound("levelUp", RATE)];
    expect(low.length / 44_100).toBeCloseTo(high.length / RATE, 3);
    expect(peakOf(low)).toBeCloseTo(peakOf(high), 3);
  });
});
