import { describe, expect, it } from "vitest";
import { hitsAround } from "./searchHits";

const hits = [{ seq: 90 }, { seq: 50 }, { seq: 10 }];

describe("hitsAround", () => {
  it("바로 앞뒤의 결과를 찾는다", () => {
    expect(hitsAround(hits, 50)).toEqual({ older: { seq: 10 }, newer: { seq: 90 }, position: 2 });
  });
  it("양 끝에서는 더 갈 곳이 없다", () => {
    expect(hitsAround(hits, 90)).toEqual({ older: { seq: 50 }, newer: undefined, position: 1 });
    expect(hitsAround(hits, 10)).toEqual({ older: undefined, newer: { seq: 50 }, position: 3 });
  });
  it("보던 메시지가 결과에서 빠져도 그 자리에서 이어 간다", () => {
    expect(hitsAround(hits, 40)).toMatchObject({ older: { seq: 10 }, newer: { seq: 50 } });
  });
});
