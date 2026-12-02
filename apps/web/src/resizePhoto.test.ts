import { describe, expect, it } from "vitest";
import { fitSize, PHOTO_SIDE } from "./resizePhoto";

describe("fitSize", () => {
  it("작은 사진은 그대로 둔다", () => {
    expect(fitSize(1200, 900, PHOTO_SIDE)).toEqual([1200, 900]);
    expect(fitSize(1600, 1600, PHOTO_SIDE)).toEqual([1600, 1600]);
  });

  it("가로 사진은 폭을, 세로 사진은 높이를 긴 변에 맞춘다", () => {
    expect(fitSize(4032, 3024, PHOTO_SIDE)).toEqual([1600, 1200]);
    expect(fitSize(3024, 4032, PHOTO_SIDE)).toEqual([1200, 1600]);
  });

  it("아주 긴 사진도 짧은 변이 0이 되지 않는다", () => {
    expect(fitSize(100_000, 10, PHOTO_SIDE)).toEqual([1600, 1]);
  });
});
