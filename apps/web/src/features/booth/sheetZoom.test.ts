import { describe, expect, it } from "vitest";
import { clampZoom, NO_SHEET_ZOOM, panZoom, SHEET_ZOOM_MAX, sheetPointOf, viewOf, zoomAround, zoomToBox } from "./sheetZoom";

// 폭 100, 높이 300인 세로 한 줄이 400x300 자리 가운데에 놓였다.
const FIT = { w: 100, h: 300, areaW: 400, areaH: 300 };

describe("sheetZoom", () => {
  it("자리보다 작은 쪽은 가운데에 두고, 큰 쪽은 한 장 바깥이 보이지 않게 민다", () => {
    expect(clampZoom({ scale: 2, x: 0.1, y: 0 }, FIT)).toEqual({ scale: 2, x: 0.5, y: 0.25 });
    expect(clampZoom({ scale: 8, x: 0, y: 1 }, FIT)).toEqual({ scale: SHEET_ZOOM_MAX, x: 400 / 600 / 2, y: 1 - 1 / 12 });
    expect(clampZoom({ scale: 0.5, x: 0.9, y: 0.1 }, FIT)).toEqual(NO_SHEET_ZOOM);
  });

  it("손가락 아래 자리를 그대로 두고 키운다", () => {
    const at = { x: 5, y: -90 };
    const zoomed = zoomAround(NO_SHEET_ZOOM, FIT, at, at, 5);
    const point = sheetPointOf(zoomed, FIT, at);
    expect(point.x).toBeCloseTo(0.55);
    expect(point.y).toBeCloseTo(0.2);
  });

  it("자리보다 좁은 동안에는 손가락이 옆에 있어도 가운데에서 키운다", () => {
    expect(zoomAround(NO_SHEET_ZOOM, FIT, { x: 40, y: 0 }, { x: 40, y: 0 }, 2).x).toBe(0.5);
  });

  it("끈 만큼 따라 옮기고, 키우지 않았으면 움직이지 않는다", () => {
    expect(panZoom({ scale: 2, x: 0.5, y: 0.5 }, FIT, 0, 60)).toEqual({ scale: 2, x: 0.5, y: 0.4 });
    expect(panZoom(NO_SHEET_ZOOM, FIT, 30, 30)).toEqual(NO_SHEET_ZOOM);
  });

  it("상자가 자리를 꽉 채우게 키운다", () => {
    const zoom = zoomToBox({ x: 0, y: 0.8, w: 1, h: 0.1 }, FIT);
    expect(zoom.scale).toBe(4);
    expect(zoom.x).toBe(0.5);
    expect(zoom.y).toBeCloseTo(0.85);
  });

  it("한 장이 자리보다 커지면 자리만큼만 그리고 그 몫만 viewBox로 보여 준다", () => {
    expect(viewOf({ scale: 2, x: 0.5, y: 0.25 }, FIT, { w: 400, h: 1200 })).toEqual({ view: { x: 0, y: 0, w: 400, h: 600 }, size: { w: 200, h: 300 } });
    const full = viewOf({ scale: 6, x: 0.5, y: 0.5 }, FIT, { w: 600, h: 1800 }).size;
    expect(full.w).toBeCloseTo(400);
    expect(full.h).toBeCloseTo(300);
    expect(viewOf(NO_SHEET_ZOOM, FIT, { w: 400, h: 1200 })).toEqual({ view: { x: 0, y: 0, w: 400, h: 1200 }, size: { w: 100, h: 300 } });
  });
});
