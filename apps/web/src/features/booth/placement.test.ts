import { describe, expect, it } from "vitest";
import { coverRect, DEFAULT_PLACEMENT, panBy, upscaleOf, zoomTo } from "./placement";

const slot = { x: 100, y: 200, w: 400, h: 300 };

describe("coverRect", () => {
  it("칸을 빈틈없이 덮고 가운데에 둔다", () => {
    const rect = coverRect(slot, { w: 1600, h: 1600 }, DEFAULT_PLACEMENT);
    expect(rect).toEqual({ x: 100, y: 150, w: 400, h: 400 });
  });

  it("x가 1이면 사진 왼쪽 끝이 칸 왼쪽에, -1이면 오른쪽 끝이 칸 오른쪽에 붙는다", () => {
    const wide = { w: 1600, h: 800 };
    expect(coverRect(slot, wide, { ...DEFAULT_PLACEMENT, x: 1 }).x).toBe(100);
    const right = coverRect(slot, wide, { ...DEFAULT_PLACEMENT, x: -1 });
    expect(right.x + right.w).toBe(500);
  });

  it("키우면 가운데를 지킨 채 커진다", () => {
    const rect = coverRect(slot, { w: 800, h: 600 }, { ...DEFAULT_PLACEMENT, zoom: 2 });
    expect(rect.w).toBe(800);
    expect(rect.x + rect.w / 2).toBe(300);
    expect(rect.y + rect.h / 2).toBe(350);
  });
});

describe("panBy", () => {
  it("넘친 만큼만 움직이고 끝에서 멈춘다", () => {
    const wide = { w: 1600, h: 800 };
    const moved = panBy(slot, wide, DEFAULT_PLACEMENT, 1000, 0);
    expect(moved.x).toBe(1);
    expect(coverRect(slot, wide, moved).x).toBe(100);
  });

  it("넘친 것이 없는 쪽으로는 움직이지 않는다", () => {
    const moved = panBy(slot, { w: 1600, h: 800 }, DEFAULT_PLACEMENT, 0, 50);
    expect(moved.y).toBe(0);
  });

  it("끈 거리만큼 사진이 따라온다", () => {
    const photo = { w: 800, h: 600 };
    const start = { ...DEFAULT_PLACEMENT, zoom: 2 };
    const moved = panBy(slot, photo, start, 40, -30);
    const before = coverRect(slot, photo, start);
    const after = coverRect(slot, photo, moved);
    expect(after.x - before.x).toBeCloseTo(40);
    expect(after.y - before.y).toBeCloseTo(-30);
  });
});

describe("zoomTo", () => {
  it("1~2.6 사이로 자른다", () => {
    expect(zoomTo(DEFAULT_PLACEMENT, 5).zoom).toBe(2.6);
    expect(zoomTo(DEFAULT_PLACEMENT, 0.4).zoom).toBe(1);
  });
});

describe("upscaleOf", () => {
  it("칸을 덮는 데 필요한 화소를 사진 화소로 나눈다", () => {
    // 칸 폭 400을 저장본에서 2배로 그리고, 정사각 사진이 칸 폭만큼 덮으니 800화소가 필요하다.
    expect(upscaleOf(slot, { w: 1600, h: 1600 }, DEFAULT_PLACEMENT, 2)).toBe(0.5);
    expect(upscaleOf(slot, { w: 400, h: 400 }, zoomTo(DEFAULT_PLACEMENT, 2), 2)).toBe(4);
  });
});
