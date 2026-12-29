import { describe, expect, it } from "vitest";
import { restingTop, springAt, stretchProgress, stretchTarget } from "./weekStretch";

describe("weekStretch", () => {
  it("주의 높이가 손가락을 벌린 배율을 그대로 따라간다", () => {
    expect(stretchProgress({ from: 0, ratio: 1, base: 70, open: 350 })).toBe(0);
    expect(stretchProgress({ from: 0, ratio: 3, base: 70, open: 350 })).toBeCloseTo(0.5);
    expect(stretchProgress({ from: 1, ratio: 0.6, base: 70, open: 350 })).toBeCloseTo(0.5);
  });

  it("닫힌 높이보다 줄지 않고, 다 열린 뒤에는 조금만 더 늘어난다", () => {
    expect(stretchProgress({ from: 0, ratio: 0.5, base: 70, open: 350 })).toBe(0);
    const over = stretchProgress({ from: 1, ratio: 1.5, base: 70, open: 350 });
    expect(over).toBeGreaterThan(1);
    expect(over).toBeLessThan(1.2);
  });

  it("조금만 벌려도 열리고, 조금만 오므려도 닫히고, 되돌리던 손짓은 되돌린다", () => {
    expect(stretchTarget(0, 0.3, 0)).toBe(1);
    expect(stretchTarget(0, 0.1, 0)).toBe(0);
    expect(stretchTarget(0, 0.1, 0.002)).toBe(1);
    expect(stretchTarget(0, 0.3, -0.002)).toBe(0);
    expect(stretchTarget(1, 0.7, 0)).toBe(0);
    expect(stretchTarget(1, 0.95, 0)).toBe(1);
  });

  it("스프링은 놓은 자리에서 시작해 목표에 멈춘다", () => {
    expect(springAt(0.3, 1, 0.001, 0)).toBeCloseTo(0.3);
    expect(springAt(0.3, 1, 0, 800)).toBeCloseTo(1, 3);
  });

  it("열린 주를 화면 안에 두고, 화면보다 길면 위를 맞춘다", () => {
    const view = { top: 70, bottom: 750 };
    expect(restingTop(300, 200, view)).toBe(300);
    expect(restingTop(600, 400, view)).toBe(350);
    expect(restingTop(-50, 400, view)).toBe(70);
    expect(restingTop(300, 900, view)).toBe(70);
  });
});
