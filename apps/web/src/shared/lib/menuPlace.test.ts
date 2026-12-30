import { describe, expect, it } from "vitest";
import { placeMenu } from "./menuPlace";

const screen = { width: 390, height: 844 };
const menu = { width: 160, height: 48 };
const rect = { top: 400, bottom: 456 };

describe("placeMenu", () => {
  it("손가락으로 열면 누른 요소 아래에 가운데를 맞춰 놓는다", () => {
    expect(placeMenu({ x: 200, y: 428, rect, isTouch: true }, menu, screen)).toEqual({ left: 120, top: 462, isAbove: false });
  });

  it("손가락으로 연 메뉴는 화면 옆을 넘지 않게 당기고, 아래에 자리가 없으면 요소 위에 놓는다", () => {
    expect(placeMenu({ x: 20, y: 428, rect, isTouch: true }, menu, screen).left).toBe(8);
    expect(placeMenu({ x: 380, y: 428, rect, isTouch: true }, menu, screen).left).toBe(222);
    const low = { top: 760, bottom: 816 };
    expect(placeMenu({ x: 200, y: 788, rect: low, isTouch: true }, menu, screen)).toEqual({ left: 120, top: 706, isAbove: true });
  });

  it("마우스로 열면 누른 자리에서 펼치고, 화면을 넘으면 안쪽으로 당기거나 위로 올린다", () => {
    expect(placeMenu({ x: 100, y: 300, rect, isTouch: false }, menu, screen)).toEqual({ left: 100, top: 300, isAbove: false });
    expect(placeMenu({ x: 380, y: 830, rect, isTouch: false }, menu, screen)).toEqual({ left: 222, top: 782, isAbove: true });
  });
});
