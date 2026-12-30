import { describe, expect, it } from "vitest";
import { cellHeightOf, linesIn, monthRowsOf } from "./monthRows";

const metrics = { rem: 16, line: 16 };

describe("monthRowsOf", () => {
  it("남은 높이를 주마다 똑같이 나눈다", () => {
    expect(monthRowsOf({ room: 644, weekCount: 6, metrics })).toBe(107);
    expect(monthRowsOf({ room: 644, weekCount: 5, metrics })).toBe(128);
  });

  it("화면이 낮아도 두 줄과 +n이 들어갈 높이는 남긴다", () => {
    expect(monthRowsOf({ room: 200, weekCount: 6, metrics })).toBe(cellHeightOf(3, metrics));
  });
});

describe("linesIn", () => {
  it("칸 높이에 다 들어가는 줄만 센다", () => {
    expect(linesIn(cellHeightOf(4, metrics), metrics)).toBe(4);
    expect(linesIn(cellHeightOf(5, metrics) - 1, metrics)).toBe(4);
  });
});
