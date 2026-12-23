import { describe, expect, it } from "vitest";
import type { IGift, IGiftItem, TGiftKind } from "./api";
import { kindCountsOf, receivedTotalOf } from "./giftBox";

const catalog: IGiftItem[] = (["candy", "cookie", "ring"] as const).map(kind => ({ kind, name: kind, price: 300 }));
const gift = (kind: TGiftKind) => ({ id: kind, kind }) as IGift;
const summary = (received: Parameters<typeof kindCountsOf>[1]) => kindCountsOf(catalog, received).map(({ item, left, received }) => [item.kind, left, received]);

describe("kindCountsOf", () => {
  it("다 쓴 종류도 받은 적이 있는 종류로 둔다", () => {
    expect(summary({ gifts: [gift("candy")], receivedCounts: { candy: 2, ring: 1 } })).toEqual([
      ["candy", 1, 2],
      ["cookie", 0, 0],
      ["ring", 0, 1],
    ]);
  });

  it("예전 서버라 받은 수가 없으면 남은 것만 받은 것으로 본다", () => {
    expect(summary({ gifts: [gift("cookie")] })).toEqual([
      ["candy", 0, 0],
      ["cookie", 1, 1],
      ["ring", 0, 0],
    ]);
  });
});

describe("receivedTotalOf", () => {
  it("쓴 것까지 센다", () => {
    expect(receivedTotalOf({ gifts: [gift("candy")], receivedCounts: { candy: 2, ring: 1 } })).toBe(3);
    expect(receivedTotalOf({ gifts: [gift("candy")] })).toBe(1);
  });
});
