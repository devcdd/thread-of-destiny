import { describe, expect, it } from "vitest";
import { Pen } from "./pen";

const at = (pen: Pen, x: number, y: number) => {
  const out = { x: 0, y: 0 };
  pen.warp(x, y, out);
  return [Number(out.x.toFixed(6)), Number(out.y.toFixed(6))];
};

describe("Pen", () => {
  it("canvas처럼 나중에 부른 것부터 적용한다", () => {
    const pen = new Pen();
    pen.translate(10, 20);
    pen.rotate(Math.PI / 2);
    pen.scale(2, 3);
    // (1, 1)을 늘리면 (2, 3), 90도 돌리면 (-3, 2), 옮기면 (7, 22)다.
    expect(at(pen, 1, 1)).toEqual([7, 22]);
  });

  it("within 안에서 바꾼 것은 끝나면 되돌린다", () => {
    const pen = new Pen();
    pen.translate(5, 0);
    pen.within(() => {
      pen.scale(4, 4);
      pen.globalAlpha = 0.2;
      expect(at(pen, 1, 1)).toEqual([9, 4]);
    });
    expect(at(pen, 1, 1)).toEqual([6, 1]);
    expect(pen.globalAlpha).toBe(1);
  });
});
