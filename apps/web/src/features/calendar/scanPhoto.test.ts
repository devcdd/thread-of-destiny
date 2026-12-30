import { describe, expect, it } from "vitest";
import { scanSize } from "./scanPhoto";

describe("scanSize", () => {
  it("작은 사진은 긴 변을 1600까지 키운다", () => {
    expect(scanSize(739, 650)).toEqual([1600, 1407]);
    expect(scanSize(900, 1200)).toEqual([1200, 1600]);
  });

  it("아주 작은 사진은 세 배까지만 키운다", () => {
    expect(scanSize(400, 300)).toEqual([1200, 900]);
  });

  it("알맞은 크기의 사진은 그대로 둔다", () => {
    expect(scanSize(1800, 1200)).toEqual([1800, 1200]);
    expect(scanSize(2048, 1536)).toEqual([2048, 1536]);
  });

  it("큰 사진은 긴 변을 2048로 줄인다", () => {
    expect(scanSize(4032, 3024)).toEqual([2048, 1536]);
    expect(scanSize(3024, 4032)).toEqual([1536, 2048]);
  });

  it("아주 긴 사진도 짧은 변이 0이 되지 않는다", () => {
    expect(scanSize(100_000, 10)).toEqual([2048, 1]);
  });
});
