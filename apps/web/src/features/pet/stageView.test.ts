import { describe, expect, it } from "vitest";
import { ART_HEIGHT, fullShot, glideAt, mixShot, panReachOf, restShot } from "./stageView";

const seenOf = (height: number, { zoom, top }: { zoom: number; top: number }) => ({ above: top / zoom, below: (height - top) / zoom - ART_HEIGHT });

describe("restShot", () => {
  it("그림을 방 아래에 붙인다", () => {
    expect(restShot(353, 1)).toEqual({ zoom: 1, top: 23 });
    expect(seenOf(260, restShot(260, 0.7)).below).toBeCloseTo(0);
  });
});

describe("fullShot", () => {
  it.each([
    ["아이폰", 390, 755],
    ["작은 폰", 375, 612],
    ["긴 폰", 360, 790],
    ["접는 폰 바깥 화면", 344, 830],
    ["태블릿", 768, 1000],
  ])("%s에서 평소보다 당기고, 천장 끈과 바닥이 끝나는 데까지는 보이지 않는다", (_, width, height) => {
    const shot = fullShot(width, height, 1);
    const { above, below } = seenOf(height, shot);
    expect(shot.zoom).toBeGreaterThan(1);
    expect(above).toBeGreaterThan(0);
    expect(above).toBeLessThanOrEqual(128);
    expect(below).toBeGreaterThan(40);
    expect(below).toBeLessThanOrEqual(100);
  });

  it("낮은 화면에서는 평소보다 작게 그리지 않는다", () => {
    expect(fullShot(768, 300, 0.8).zoom).toBe(0.8);
  });
});

describe("panReachOf", () => {
  it("방이 다 보이면 밀지 않고, 좁게 보이면 가려진 만큼 민다", () => {
    expect(panReachOf(390, 1)).toBe(0);
    expect(panReachOf(390, 1.5)).toBeCloseTo(65);
    expect(panReachOf(768, 1.9)).toBe(0);
  });
});

describe("glideAt", () => {
  it("0에서 1까지 되돌아가지 않고 간다", () => {
    const steps = Array.from({ length: 41 }, (_, i) => glideAt(i / 40));
    expect(steps[0]).toBe(0);
    expect(steps[40]).toBe(1);
    steps.slice(1).forEach((step, i) => expect(step).toBeGreaterThanOrEqual(steps[i]!));
    expect(glideAt(0.5)).toBeGreaterThan(0.8);
  });
});

describe("mixShot", () => {
  it("화면에 보이는 자리가 곧게 움직이게 zoom과 top을 같은 비율로 섞는다", () => {
    expect(mixShot({ zoom: 1, top: 20 }, { zoom: 1.5, top: 140 }, 0.5)).toEqual({ zoom: 1.25, top: 80 });
  });
});
