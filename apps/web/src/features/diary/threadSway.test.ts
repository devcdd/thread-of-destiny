import { describe, expect, it } from "vitest";
import { REST_POINTS, SWAY_AMPLITUDE, SWAY_VALUES, swayOffsets, swayPath } from "./threadSway";

describe("threadSway", () => {
  it("쉬는 점은 원래 곡선의 양 끝과 가운데를 지난다", () => {
    expect(REST_POINTS[0]).toEqual({ x: 12, y: 20 });
    expect(REST_POINTS[16]).toEqual({ x: 80, y: 20 });
    expect(REST_POINTS.at(-1)).toEqual({ x: 148, y: 20 });
  });

  it("양 끝은 묶여 있고 가운데만 살짝 흔들린다", () => {
    for (const phase of [0, 1, 2, 3, 4, 5]) {
      const offsets = swayOffsets(phase);
      expect(offsets[0]).toBeCloseTo(0);
      expect(offsets.at(-1)).toBeCloseTo(0);
      expect(Math.max(...offsets.map(Math.abs))).toBeLessThanOrEqual(SWAY_AMPLITUDE);
    }
  });

  it("한 바퀴의 처음과 끝 곡선이 같아서 이어 돌려도 끊기지 않는다", () => {
    const frames = SWAY_VALUES.split(";");
    expect(frames[0]).toBe(frames.at(-1));
    expect(frames[0]!.startsWith("M12 20 C")).toBe(true);
    expect(swayPath(1).endsWith("148 20")).toBe(true);
  });

  it("프레임마다 명령 수가 같아서 브라우저가 사이를 이어 그릴 수 있다", () => {
    const counts = new Set(SWAY_VALUES.split(";").map(frame => frame.split("C").length));
    expect(counts.size).toBe(1);
  });
});
