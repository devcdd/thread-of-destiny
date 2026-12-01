import { describe, expect, it } from "vitest";
import { keepInView, NO_ZOOM, ZOOM_MAX, zoomBetween } from "./zoom";

const center = { x: 200, y: 400 };

describe("zoomBetween", () => {
  it("손가락 아래 점을 고정한 채 확대한다", () => {
    const anchor = { x: 300, y: 500 };
    const zoom = zoomBetween(NO_ZOOM, anchor, anchor, 2, center);
    expect(zoom).toEqual({ scale: 2, x: -100, y: -100 });
    // 확대한 뒤에도 같은 점이 손가락 아래에 있다.
    expect(center.x + zoom.x + zoom.scale * (anchor.x - center.x)).toBe(anchor.x);
  });

  it("두 손가락 가운데가 움직이면 사진도 따라간다", () => {
    const zoom = zoomBetween({ scale: 2, x: 0, y: 0 }, center, { x: 230, y: 380 }, 2, center);
    expect(zoom).toEqual({ scale: 2, x: 30, y: -20 });
  });

  it("배율은 1과 최대 사이로 묶는다", () => {
    expect(zoomBetween(NO_ZOOM, center, center, 0.3, center).scale).toBe(1);
    expect(zoomBetween(NO_ZOOM, center, center, 10, center).scale).toBe(ZOOM_MAX);
  });
});

describe("keepInView", () => {
  const photo = { width: 400, height: 300 };
  const view = { width: 400, height: 800 };

  it("확대하지 않았으면 제자리로 돌린다", () => {
    expect(keepInView({ scale: 1, x: 50, y: -30 }, photo, view)).toEqual(NO_ZOOM);
  });

  it("사진이 화면보다 큰 만큼만 옮길 수 있다", () => {
    // 2배면 가로 800px로 화면보다 400px 넓어서 좌우로 200px씩 움직인다. 세로 600px은 화면보다 작아 가운데에 둔다.
    expect(keepInView({ scale: 2, x: 500, y: 90 }, photo, view)).toEqual({ scale: 2, x: 200, y: 0 });
  });
});
