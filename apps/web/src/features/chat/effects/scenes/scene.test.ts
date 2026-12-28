import { describe, expect, it } from "vitest";
import { keyed, type TRgb } from "./scene";

describe("keyed", () => {
  const [night, dawn, day]: TRgb[] = [
    [0, 0, 0],
    [1, 0.5, 0],
    [1, 1, 1],
  ];
  const keys = [
    [1, night!],
    [2, dawn!],
    [4, day!],
  ] as const;

  it.each([
    [0, night],
    [1, night],
    [2, dawn],
    [4, day],
    [9, day],
  ])("%d초에는 정해 둔 색을 그대로 쓴다", (time, color) => expect(keyed(time, keys)).toEqual(color));

  it("두 시각 사이에서는 두 색을 섞는다", () => expect(keyed(1.5, keys)).toEqual([0.5, 0.25, 0]));
});
